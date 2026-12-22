import {
  bytesToHex,
  generateSecureToken,
  hexToBytes,
  randomId,
  sha256Hex,
  timingSafeEqual,
} from "./crypto";
import { sanitizeEmail, sanitizeShortText } from "./account";
import { recordAdminAudit } from "./manual-credits";
import { enqueueNotification } from "./outbox";
import type { AppEnv, DbLike } from "./types";

export const ADMIN_SESSION_COOKIE_NAME = "gj_admin_session";
const INVITE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 chars, no O/0/I/1
const INVITE_CODE_LENGTH = 24; // 24 * 5 = 120 bits of cryptographic entropy
const INVITATION_TTL_HOURS = 72;
const ADMIN_SESSION_TTL_DAYS = 7;
const EMAIL_VERIFY_TTL_HOURS = 24;
const PBKDF2_ITERATIONS = 100_000;

export function generateReadableInviteCode(): string {
  const bytes = new Uint8Array(INVITE_CODE_LENGTH);
  crypto.getRandomValues(bytes);
  let raw = "";
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    raw += INVITE_CODE_ALPHABET[bytes[i] & 31];
  }
  return raw.match(/.{1,4}/g)!.join("-");
}

export function normalizeInviteSecret(input: string | null | undefined): string {
  if (!input || typeof input !== "string") return "";
  return input.trim().replace(/[\s-]+/g, "").toUpperCase();
}

export interface GoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export type GoogleVerifier = (
  idToken: string,
  env: Partial<AppEnv>,
  fetchImpl?: typeof fetch
) => Promise<{ ok: true; identity: GoogleIdentity } | { ok: false; error: string }>;

export interface AdminSessionRecord {
  adminId: string;
  email: string;
  displayName: string;
  role: "owner" | "admin";
  authMethod: "google" | "password" | "owner_bootstrap";
}

export async function hashAdminPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
    keyMaterial,
    256
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}

export async function verifyAdminPassword(password: string, storedHash: string | null): Promise<boolean> {
  if (!storedHash || !password) return false;
  const parts = storedHash.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number.parseInt(parts[1], 10);
  const salt = hexToBytes(parts[2]);
  const expectedHex = parts[3];
  if (!Number.isFinite(iterations) || iterations < 10_000 || !salt || !expectedHex) return false;

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: salt as unknown as BufferSource,
      iterations,
    },
    keyMaterial,
    256
  );
  return timingSafeEqual(bytesToHex(new Uint8Array(bits)), expectedHex);
}

export function buildAdminSessionCookie(rawToken: string, requestUrl: string): string {
  const isHttps = requestUrl.startsWith("https://");
  const maxAge = ADMIN_SESSION_TTL_DAYS * 86400;
  return `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps ? "; Secure" : ""}`;
}

export function clearAdminSessionCookie(requestUrl: string): string {
  const isHttps = requestUrl.startsWith("https://");
  return `${ADMIN_SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isHttps ? "; Secure" : ""}`;
}

export async function createAdminSession(
  db: DbLike,
  adminId: string,
  nowIso = new Date().toISOString()
): Promise<{ sessionId: string; rawToken: string; expiresAt: string }> {
  const rawToken = generateSecureToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const sessionId = randomId("ases");
  const expiresAt = new Date(Date.parse(nowIso) + ADMIN_SESSION_TTL_DAYS * 86400_000).toISOString();

  await db
    .prepare(
      `INSERT INTO admin_sessions (id, token_hash, admin_id, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .bind(sessionId, tokenHash, adminId, expiresAt, nowIso)
    .run();

  return { sessionId, rawToken, expiresAt };
}

export async function resolveAdminSession(
  db: DbLike,
  rawToken: string | null | undefined,
  nowIso = new Date().toISOString()
): Promise<AdminSessionRecord | null> {
  if (!rawToken || rawToken.trim().length < 16) return null;
  const tokenHash = await sha256Hex(rawToken.trim());
  const row = await db
    .prepare(
      `SELECT a.id, a.email, a.display_name, a.role, a.auth_method, a.email_verified_at,
              a.revoked_at AS admin_revoked_at, s.revoked_at AS session_revoked_at, s.expires_at
       FROM admin_sessions s
       JOIN admin_accounts a ON a.id = s.admin_id
       WHERE s.token_hash = ?`
    )
    .bind(tokenHash)
    .first<{
      id: string;
      email: string;
      display_name: string;
      role: "owner" | "admin";
      auth_method: "google" | "password" | "owner_bootstrap";
      email_verified_at: string | null;
      admin_revoked_at: string | null;
      session_revoked_at: string | null;
      expires_at: string;
    }>();

  if (!row) return null;
  if (row.session_revoked_at || row.admin_revoked_at) return null;
  if (row.expires_at <= nowIso) return null;
  if (!row.email_verified_at) return null;

  return {
    adminId: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    authMethod: row.auth_method,
  };
}

export async function revokeAdminSessionByToken(
  db: DbLike,
  rawToken: string | null | undefined,
  nowIso = new Date().toISOString()
): Promise<void> {
  if (!rawToken) return;
  const tokenHash = await sha256Hex(rawToken.trim());
  await db
    .prepare("UPDATE admin_sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE token_hash = ?")
    .bind(nowIso, tokenHash)
    .run();
}

export async function verifyGoogleIdToken(
  idToken: string,
  env: Partial<AppEnv>,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: true; identity: GoogleIdentity } | { ok: false; error: string }> {
  if (!env.GOOGLE_OAUTH_CLIENT_ID) {
    return { ok: false, error: "Inicio de sesión con Google no está configurado todavía." };
  }
  if (!idToken || idToken.trim().length < 20) {
    return { ok: false, error: "Token de Google inválido." };
  }

  try {
    const res = await fetchImpl(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken.trim())}`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) return { ok: false, error: "No se pudo validar tu cuenta de Google." };
    const data = (await res.json()) as {
      aud?: string;
      iss?: string;
      sub?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
      exp?: string;
    };
    const issuerOk =
      data.iss === "https://accounts.google.com" || data.iss === "accounts.google.com";
    const verified = data.email_verified === true || data.email_verified === "true";
    const exp = Number.parseInt(data.exp || "0", 10);
    if (!issuerOk || data.aud !== env.GOOGLE_OAUTH_CLIENT_ID || !data.sub || !data.email) {
      return { ok: false, error: "Credencial de Google inválida para este sitio." };
    }
    if (!verified) {
      return { ok: false, error: "Tu correo de Google debe estar verificado." };
    }
    if (Number.isFinite(exp) && exp > 0 && exp <= Math.floor(Date.now() / 1000)) {
      return { ok: false, error: "La credencial de Google expiró." };
    }
    return {
      ok: true,
      identity: {
        sub: data.sub,
        email: data.email.trim().toLowerCase(),
        emailVerified: true,
        name: sanitizeShortText(data.name, 80),
      },
    };
  } catch {
    return { ok: false, error: "Error al verificar con Google. Intentá nuevamente." };
  }
}

export async function createAdminInvitation(
  db: DbLike,
  env: Partial<AppEnv>,
  input: {
    label?: string;
    createdByEmail: string;
    ttlHours?: number;
    nowIso?: string;
  }
): Promise<{
  ok: true;
  invitationId: string;
  inviteUrl: string;
  inviteCode: string;
  expiresAt: string;
}> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const ttlHours = input.ttlHours ?? INVITATION_TTL_HOURS;
  const inviteCode = generateReadableInviteCode();
  const tokenHash = await sha256Hex(normalizeInviteSecret(inviteCode));
  const invitationId = randomId("ainv");
  const expiresAt = new Date(Date.parse(nowIso) + ttlHours * 3600_000).toISOString();
  const label = sanitizeShortText(input.label, 80) || "Invitación administradora";

  await db
    .prepare(
      `INSERT INTO admin_invitations (id, token_hash, label, role, expires_at, created_by_email, created_at)
       VALUES (?, ?, ?, 'admin', ?, ?, ?)`
    )
    .bind(invitationId, tokenHash, label, expiresAt, input.createdByEmail, nowIso)
    .run();

  await recordAdminAudit(db, {
    adminEmail: input.createdByEmail,
    action: "create_admin_invitation",
    targetType: "admin_invitation",
    targetId: invitationId,
    details: { label, expiresAt },
    nowIso,
  });

  const baseUrl = (env.SITE_URL || "https://goddess-juli.pages.dev").replace(/\/$/, "");
  return {
    ok: true,
    invitationId,
    inviteUrl: `${baseUrl}/admin/invitacion/?token=${encodeURIComponent(inviteCode)}`,
    inviteCode,
    expiresAt,
  };
}

export async function inspectAdminInvitation(
  db: DbLike,
  rawToken: string | null | undefined,
  nowIso = new Date().toISOString()
): Promise<
  | { valid: true; label: string; expiresAt: string }
  | { valid: false; reason: "missing" | "invalid" | "expired" | "claimed" | "revoked" }
> {
  const normalized = normalizeInviteSecret(rawToken);
  if (normalized.length < 16) return { valid: false, reason: "missing" };
  const tokenHash = await sha256Hex(normalized);
  const row = await db
    .prepare(
      `SELECT label, expires_at, claimed_at, revoked_at
       FROM admin_invitations WHERE token_hash = ?`
    )
    .bind(tokenHash)
    .first<{
      label: string;
      expires_at: string;
      claimed_at: string | null;
      revoked_at: string | null;
    }>();

  if (!row) return { valid: false, reason: "invalid" };
  if (row.revoked_at) return { valid: false, reason: "revoked" };
  if (row.claimed_at) return { valid: false, reason: "claimed" };
  if (row.expires_at <= nowIso) return { valid: false, reason: "expired" };
  return { valid: true, label: row.label, expiresAt: row.expires_at };
}

export interface ClaimInvitationInput {
  token: string;
  mode: "google" | "password";
  idToken?: string;
  email?: string;
  password?: string;
  displayName?: string;
  nowIso?: string;
  googleVerifier?: GoogleVerifier;
}

export async function claimAdminInvitation(
  db: DbLike,
  env: Partial<AppEnv>,
  input: ClaimInvitationInput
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
  const normalizedToken = normalizeInviteSecret(input.token);
  if (normalizedToken.length < 16) {
    return { ok: false, error: "Invitación inválida.", status: 400 };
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
  }

  const tokenHash = await sha256Hex(normalizedToken);
  const consumeRes = await db
    .prepare(
      `UPDATE admin_invitations
       SET claimed_at = ?, claimed_email = ?
       WHERE token_hash = ?
         AND claimed_at IS NULL
         AND revoked_at IS NULL
         AND expires_at > ?`
    )
    .bind(nowIso, email, tokenHash, nowIso)
    .run();

  if (consumeRes.meta.changes !== 1) {
    return {
      ok: false,
      error: "Esta invitación no es válida, caducó o ya fue utilizada.",
      status: 409,
    };
  }

  const inv = await db
    .prepare("SELECT id, created_by_email FROM admin_invitations WHERE token_hash = ?")
    .bind(tokenHash)
    .first<{ id: string; created_by_email: string }>();

  const existing = await db
    .prepare("SELECT id FROM admin_accounts WHERE email = ?")
    .bind(email)
    .first<{ id: string }>();

  const adminId = existing?.id || randomId("adm");
  if (!existing) {
    await db
      .prepare(
        `INSERT INTO admin_accounts
         (id, email, display_name, role, auth_method, password_hash, google_sub, email_verified_at, created_at, updated_at)
         VALUES (?, ?, ?, 'admin', ?, ?, ?, ?, ?, ?)`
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
  } else {
    // Recovery via new owner-issued invitation: re-enables account & updates credential
    await db
      .prepare(
        `UPDATE admin_accounts
         SET display_name = CASE WHEN ? != '' THEN ? ELSE display_name END,
             auth_method = ?,
             password_hash = COALESCE(?, password_hash),
             google_sub = COALESCE(?, google_sub),
             email_verified_at = ?,
             revoked_at = NULL,
             updated_at = ?
         WHERE id = ?`
      )
      .bind(
        displayName,
        displayName,
        input.mode,
        passwordHash,
        googleSub,
        emailVerifiedAt,
        nowIso,
        adminId
      )
      .run();
    // Invalidate old sessions when recovering account
    await db
      .prepare("UPDATE admin_sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE admin_id = ?")
      .bind(nowIso, adminId)
      .run();
  }

  if (inv) {
    await db
      .prepare("UPDATE admin_invitations SET claimed_by_admin_id = ? WHERE id = ?")
      .bind(adminId, inv.id)
      .run();
  }

  await recordAdminAudit(db, {
    adminEmail: email,
    action: "claim_admin_invitation",
    targetType: "admin_invitation",
    targetId: inv?.id || adminId,
    details: { adminId, method: input.mode, emailVerified: Boolean(emailVerifiedAt) },
    nowIso,
  });

  // Notify owner via outbox (never blocks claim)
  const datePart = nowIso.slice(0, 10);
  const timePart = nowIso.slice(11, 16) + " UTC";
  await enqueueNotification(db, {
    channel: "telegram_admin",
    eventKey: `admin_invite_claimed:${inv?.id || adminId}`,
    payload: {
      kind: "admin_invitation_claimed",
      bookingId: inv?.id || adminId,
      sessionTitle: email,
      slotDateAr: datePart,
      slotTimeAr: timePart,
      amountLabel: input.mode === "google" ? "Google OAuth" : "Correo + contraseña",
    },
    nowIso,
  });

  const baseUrl = (env.SITE_URL || "https://goddess-juli.pages.dev").replace(/\/$/, "");
  if (input.mode === "google") {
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

  // Password flow requires email verification before granting session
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

  const verificationUrl = `${baseUrl}/admin/invitacion/?verify_token=${encodeURIComponent(verifyToken)}`;
  await enqueueNotification(db, {
    channel: "email_magic_link",
    eventKey: `admin_verify_email:${adminId}:${nowIso}`,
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

export async function verifyAdminEmailToken(
  db: DbLike,
  rawToken: string,
  nowIso = new Date().toISOString()
): Promise<
  | { ok: true; adminId: string; email: string; sessionToken: string }
  | { ok: false; error: string }
> {
  if (!rawToken || rawToken.trim().length < 16) {
    return { ok: false, error: "Token de verificación inválido." };
  }
  const tokenHash = await sha256Hex(rawToken.trim());
  const row = await db
    .prepare(
      `SELECT id, admin_id, email, expires_at, used_at
       FROM admin_email_verifications WHERE token_hash = ?`
    )
    .bind(tokenHash)
    .first<{
      id: string;
      admin_id: string;
      email: string;
      expires_at: string;
      used_at: string | null;
    }>();
  if (!row || row.used_at || row.expires_at <= nowIso) {
    return { ok: false, error: "Enlace de verificación inválido o caducado." };
  }

  const updateRes = await db
    .prepare(
      "UPDATE admin_email_verifications SET used_at = ? WHERE id = ? AND used_at IS NULL AND expires_at > ?"
    )
    .bind(nowIso, row.id, nowIso)
    .run();
  if (updateRes.meta.changes !== 1) {
    return { ok: false, error: "Enlace de verificación ya utilizado." };
  }

  await db
    .prepare("UPDATE admin_accounts SET email_verified_at = ?, updated_at = ? WHERE id = ? AND revoked_at IS NULL")
    .bind(nowIso, nowIso, row.admin_id)
    .run();

  const acct = await db
    .prepare("SELECT revoked_at FROM admin_accounts WHERE id = ?")
    .bind(row.admin_id)
    .first<{ revoked_at: string | null }>();
  if (!acct || acct.revoked_at) {
    return { ok: false, error: "Cuenta de administradora revocada." };
  }

  const session = await createAdminSession(db, row.admin_id, nowIso);
  return { ok: true, adminId: row.admin_id, email: row.email, sessionToken: session.rawToken };
}

export async function loginAdmin(
  db: DbLike,
  env: Partial<AppEnv>,
  input: {
    mode: "password" | "google";
    email?: string;
    password?: string;
    idToken?: string;
    nowIso?: string;
    googleVerifier?: GoogleVerifier;
  }
): Promise<
  | { ok: true; adminId: string; email: string; sessionToken: string }
  | { ok: false; error: string; status: number }
> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  if (input.mode === "google") {
    const verifier = input.googleVerifier ?? verifyGoogleIdToken;
    const g = await verifier(input.idToken || "", env);
    if (!g.ok) return { ok: false, error: g.error, status: 401 };
    const acct = await db
      .prepare(
        "SELECT id, email, revoked_at, email_verified_at FROM admin_accounts WHERE google_sub = ? OR email = ?"
      )
      .bind(g.identity.sub, g.identity.email)
      .first<{
        id: string;
        email: string;
        revoked_at: string | null;
        email_verified_at: string | null;
      }>();
    if (!acct || acct.revoked_at || !acct.email_verified_at) {
      return { ok: false, error: "No tenés acceso de administradora activo.", status: 403 };
    }
    const session = await createAdminSession(db, acct.id, nowIso);
    return { ok: true, adminId: acct.id, email: acct.email, sessionToken: session.rawToken };
  }

  const email = sanitizeEmail(input.email);
  if (!email || !input.password) {
    return { ok: false, error: "Ingresá correo y contraseña.", status: 400 };
  }
  const acct = await db
    .prepare(
      "SELECT id, email, password_hash, revoked_at, email_verified_at FROM admin_accounts WHERE email = ?"
    )
    .bind(email)
    .first<{
      id: string;
      email: string;
      password_hash: string | null;
      revoked_at: string | null;
      email_verified_at: string | null;
    }>();
  if (!acct || acct.revoked_at) {
    return { ok: false, error: "Credenciales inválidas.", status: 401 };
  }
  const valid = await verifyAdminPassword(input.password, acct.password_hash);
  if (!valid) return { ok: false, error: "Credenciales inválidas.", status: 401 };
  if (!acct.email_verified_at) {
    return { ok: false, error: "Verificá tu correo electrónico antes de entrar.", status: 403 };
  }

  const session = await createAdminSession(db, acct.id, nowIso);
  return { ok: true, adminId: acct.id, email: acct.email, sessionToken: session.rawToken };
}

export async function listAdminInvitationsAndAccounts(db: DbLike) {
  const [invRes, acctRes] = await Promise.all([
    db
      .prepare(
        `SELECT id, label, role, expires_at, claimed_at, claimed_email, revoked_at, created_by_email, created_at
         FROM admin_invitations ORDER BY created_at DESC LIMIT 50`
      )
      .all<{
        id: string;
        label: string;
        role: string;
        expires_at: string;
        claimed_at: string | null;
        claimed_email: string | null;
        revoked_at: string | null;
        created_by_email: string;
        created_at: string;
      }>(),
    db
      .prepare(
        `SELECT a.id, a.email, a.display_name, a.role, a.auth_method, a.email_verified_at,
                a.revoked_at, a.created_at,
                (SELECT COUNT(*) FROM admin_sessions s WHERE s.admin_id = a.id AND s.revoked_at IS NULL) AS active_sessions
         FROM admin_accounts a ORDER BY a.created_at DESC LIMIT 50`
      )
      .all<{
        id: string;
        email: string;
        display_name: string;
        role: string;
        auth_method: string;
        email_verified_at: string | null;
        revoked_at: string | null;
        created_at: string;
        active_sessions: number;
      }>(),
  ]);

  return { invitations: invRes.results, accounts: acctRes.results };
}

export async function revokeAdminTarget(
  db: DbLike,
  input: {
    targetType: "invitation" | "account";
    targetId: string;
    adminEmail: string;
    nowIso?: string;
  }
): Promise<{ ok: true } | { ok: false; statusCode: 403 | 404; error: string }> {
  const nowIso = input.nowIso ?? new Date().toISOString();
  if (input.targetType === "invitation") {
    await db
      .prepare("UPDATE admin_invitations SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?")
      .bind(nowIso, input.targetId)
      .run();
    await recordAdminAudit(db, {
      adminEmail: input.adminEmail,
      action: "revoke_admin_invitation",
      targetType: "admin_invitation",
      targetId: input.targetId,
      nowIso,
    });
    return { ok: true };
  }

  const target = await db
    .prepare("SELECT id, email, role FROM admin_accounts WHERE id = ?")
    .bind(input.targetId)
    .first<{ id: string; email: string; role: string }>();

  if (!target) {
    return { ok: false, statusCode: 404, error: "Cuenta no encontrada." };
  }
  if (target.role === "owner") {
    return { ok: false, statusCode: 403, error: "No se puede revocar la cuenta propietaria." };
  }
  if (target.email.toLowerCase() === input.adminEmail.toLowerCase()) {
    return { ok: false, statusCode: 403, error: "No podés revocar tu propia cuenta desde este panel." };
  }

  await db
    .prepare("UPDATE admin_accounts SET revoked_at = COALESCE(revoked_at, ?), updated_at = ? WHERE id = ?")
    .bind(nowIso, nowIso, input.targetId)
    .run();
  await db
    .prepare("UPDATE admin_sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE admin_id = ?")
    .bind(nowIso, input.targetId)
    .run();
  await recordAdminAudit(db, {
    adminEmail: input.adminEmail,
    action: "revoke_admin_account",
    targetType: "admin_account",
    targetId: input.targetId,
    nowIso,
  });
  return { ok: true };
}
