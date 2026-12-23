import {
  generateSecureToken,
  randomId,
  sha256Hex,
  timingSafeEqual,
} from "./crypto";
import { sanitizeEmail, sanitizeShortText } from "./account";
import {
  createAdminSession,
  hashAdminPassword,
  inspectAdminInvitation,
  normalizeInviteSecret,
  verifyGoogleIdToken,
  type GoogleVerifier,
} from "./admin-auth";
import { recordAdminAudit } from "./manual-credits";
import { enqueueNotification } from "./outbox";
import type { AppEnv, DbLike } from "./types";

const EMAIL_VERIFY_TTL_HOURS = 24;

export async function hasActiveOwner(db: DbLike): Promise<boolean> {
  const row = await db
    .prepare("SELECT id FROM admin_accounts WHERE role = 'owner' AND revoked_at IS NULL LIMIT 1")
    .first<{ id: string }>();
  return Boolean(row);
}

export function isValidOwnerBootstrapSecret(
  rawCode: string | null | undefined,
  env: Partial<AppEnv>
): boolean {
  const configured = (env.OWNER_BOOTSTRAP_SECRET || "").trim();
  const provided = (rawCode || "").trim();
  if (configured.length < 16 || provided.length < 16) return false;
  if (timingSafeEqual(provided, configured)) return true;
  const normProvided = normalizeInviteSecret(provided);
  const normConfigured = normalizeInviteSecret(configured);
  return normConfigured.length >= 16 && timingSafeEqual(normProvided, normConfigured);
}

export async function validateAdminAccessCode(
  db: DbLike,
  env: Partial<AppEnv>,
  rawCode: string | null | undefined,
  nowIso = new Date().toISOString()
): Promise<
  | { valid: true; kind: "owner_bootstrap"; label: string }
  | { valid: true; kind: "invitation"; label: string; expiresAt: string }
  | { valid: false; reason: "missing" | "invalid" | "expired" | "claimed" | "revoked" }
> {
  if (!rawCode || rawCode.trim().length < 16) {
    return { valid: false, reason: "missing" };
  }

  if (isValidOwnerBootstrapSecret(rawCode, env)) {
    const ownerExists = await hasActiveOwner(db);
    if (!ownerExists) {
      return { valid: true, kind: "owner_bootstrap", label: "Alta inicial de propietario" };
    }
    return { valid: false, reason: "claimed" };
  }

  const inv = await inspectAdminInvitation(db, rawCode, nowIso);
  if (!inv.valid) return inv;
  return { valid: true, kind: "invitation", label: inv.label, expiresAt: inv.expiresAt };
}

export interface ClaimOwnerBootstrapInput {
  secret: string;
  mode: "google" | "password";
  idToken?: string;
  email?: string;
  password?: string;
  displayName?: string;
  nowIso?: string;
  googleVerifier?: GoogleVerifier;
}

export async function claimOwnerBootstrap(
  db: DbLike,
  env: Partial<AppEnv>,
  input: ClaimOwnerBootstrapInput
): Promise<
  | {
      ok: true;
      adminId: string;
      email: string;
      emailVerified: boolean;
      sessionToken: string | null;
      verificationUrl: string | null;
    }
  | { ok: false; error: string; status: number }
> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  if (!isValidOwnerBootstrapSecret(input.secret, env)) {
    return { ok: false, error: "Clave de arranque inválida.", status: 401 };
  }
  if (await hasActiveOwner(db)) {
    return {
      ok: false,
      error: "El propietario inicial ya fue registrado. Esta clave ya no es válida.",
      status: 409,
    };
  }

  let email: string;
  let displayName = sanitizeShortText(input.displayName, 80);
  let googleSub: string | null = null;
  let passwordHash: string | null = null;
  let emailVerifiedAt: string | null = null;

  if (input.mode === "google") {
    const verifier = input.googleVerifier ?? verifyGoogleIdToken;
    const g = await verifier(input.idToken || "", env);
    if (!g.ok) return { ok: false, error: g.error, status: 401 };
    email = g.identity.email;
    googleSub = g.identity.sub;
    displayName = displayName || g.identity.name || "";
    emailVerifiedAt = nowIso;
  } else {
    const cleanEmail = sanitizeEmail(input.email);
    if (!cleanEmail) return { ok: false, error: "Ingresá un correo válido.", status: 400 };
    if (!input.password || input.password.length < 10) {
      return {
        ok: false,
        error: "La contraseña debe tener al menos 10 caracteres.",
        status: 400,
      };
    }
    email = cleanEmail;
    passwordHash = await hashAdminPassword(input.password);
    // When Resend is not configured (e.g. preview) and the bootstrap email matches OWNER_ADMIN_EMAIL,
    // possession of the single-use provisioning secret verifies ownership immediately.
    const configuredOwner = (env.OWNER_ADMIN_EMAIL || "").trim().toLowerCase();
    if (!env.RESEND_API_KEY && configuredOwner && email === configuredOwner) {
      emailVerifiedAt = nowIso;
    }
  }

  const adminId = randomId("adm");
  try {
    await db
      .prepare(
        `INSERT INTO admin_accounts
         (id, email, display_name, role, auth_method, password_hash, google_sub, email_verified_at, created_at, updated_at)
         VALUES (?, ?, ?, 'owner', ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        adminId,
        email,
        displayName,
        input.mode,
        passwordHash,
        googleSub,
        emailVerifiedAt,
        nowIso,
        nowIso
      )
      .run();
  } catch {
    return {
      ok: false,
      error: "El propietario inicial ya fue registrado. Esta clave ya no es válida.",
      status: 409,
    };
  }

  await recordAdminAudit(db, {
    adminEmail: email,
    action: "bootstrap_owner_account",
    targetType: "admin_account",
    targetId: adminId,
    details: { method: input.mode, emailVerified: Boolean(emailVerifiedAt) },
    nowIso,
  });

  if (emailVerifiedAt) {
    const session = await createAdminSession(db, adminId, nowIso);
    return {
      ok: true,
      adminId,
      email,
      emailVerified: true,
      sessionToken: session.rawToken,
      verificationUrl: null,
    };
  }

  const verifyToken = generateSecureToken(32);
  const verifyHash = await sha256Hex(verifyToken);
  const verifyExpiresAt = new Date(Date.parse(nowIso) + EMAIL_VERIFY_TTL_HOURS * 3600_000).toISOString();
  await db
    .prepare(
      `INSERT INTO admin_email_verifications (id, token_hash, admin_id, email, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(randomId("aver"), verifyHash, adminId, email, verifyExpiresAt, nowIso)
    .run();

  const baseUrl = (env.SITE_URL || "https://goddess-juli.pages.dev").replace(/\/$/, "");
  const verificationUrl = `${baseUrl}/admin/invitacion/?verify_token=${encodeURIComponent(verifyToken)}`;
  await enqueueNotification(db, {
    channel: "email_magic_link",
    eventKey: `owner_verify_email:${adminId}:${nowIso}`,
    payload: { to: email, magicUrl: verificationUrl, expiresMinutes: EMAIL_VERIFY_TTL_HOURS * 60 },
    nowIso,
  });

  return {
    ok: true,
    adminId,
    email,
    emailVerified: false,
    sessionToken: null,
    verificationUrl,
  };
}
