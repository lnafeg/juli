import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { onRequestPost as validateCodePost } from "../../functions/api/admin-auth/validate-code";
import { onRequestPost as adminLoginPost } from "../../functions/api/admin-auth/login";
import { onRequestPost as accountLoginPost } from "../../functions/api/account/login";
import { onRequestPost as accountMagicLinkPost } from "../../functions/api/account/magic-link";
import type { PagesFunctionContext } from "../../functions/_types";
import { FAQ_ITEMS } from "../data/site";
import {
  ADMIN_SESSION_COOKIE_NAME,
  claimAdminInvitation,
  createAdminInvitation,
  inspectAdminInvitation,
  listAdminInvitationsAndAccounts,
  loginAdmin,
  revokeAdminTarget,
  verifyAdminEmailToken,
  type GoogleVerifier,
} from "../server/admin-auth";
import { claimOwnerBootstrap, validateAdminAccessCode } from "../server/admin-bootstrap";
import { verifyCloudflareAccessAdmin } from "../server/security";
import type { AppEnv } from "../server/types";
import { TestD1Database } from "./d1-test-harness";

function extractParam(urlStr: string, name: string): string {
  return new URL(urlStr).searchParams.get(name) || "";
}

describe("Invitación de administradora de un solo uso y sesiones revocables", () => {
  let db: TestD1Database;
  let env: AppEnv;

  const mockGoogle: GoogleVerifier = async (idToken) => {
    if (idToken === "valid-juli-google") {
      return {
        ok: true,
        identity: {
          sub: "google-sub-juli-123",
          email: "juli.real@gmail.com",
          emailVerified: true,
          name: "Juli",
        },
      };
    }
    if (idToken === "valid-attacker-google") {
      return {
        ok: true,
        identity: {
          sub: "google-sub-atk-999",
          email: "intruder@gmail.com",
          emailVerified: true,
          name: "Intruder",
        },
      };
    }
    return { ok: false, error: "Token inválido." };
  };

  beforeEach(() => {
    db = new TestD1Database();
    env = {
      DB: db,
      SITE_URL: "https://goddess-juli.pages.dev",
      ALLOW_DEV_ADMIN_BYPASS: "false",
    };
  });

  it("guarda el token solo como hash, rechaza reutilización y caducidad, y notifica al propietario", async () => {
    const now = "2026-12-20T18:00:00.000Z";
    const inv = await createAdminInvitation(db, env, {
      label: "Invitación Juli",
      createdByEmail: "antonio@owner.test",
      nowIso: now,
    });
    const rawToken = extractParam(inv.inviteUrl, "token");
    expect(rawToken.length).toBeGreaterThan(20);

    // Raw token must never be stored in DB
    const rawRow = await db
      .prepare("SELECT token_hash FROM admin_invitations WHERE id = ?")
      .bind(inv.invitationId)
      .first<{ token_hash: string }>();
    expect(rawRow?.token_hash).toBeTruthy();
    expect(rawRow?.token_hash).not.toBe(rawToken);

    // Valid before expiry
    const checkOk = await inspectAdminInvitation(db, rawToken, now);
    expect(checkOk.valid).toBe(true);

    // Expired after 72h
    const after73h = new Date(Date.parse(now) + 73 * 3600_000).toISOString();
    const checkExp = await inspectAdminInvitation(db, rawToken, after73h);
    expect(checkExp).toEqual({ valid: false, reason: "expired" });
    const claimExp = await claimAdminInvitation(db, env, {
      token: rawToken,
      mode: "google",
      idToken: "valid-juli-google",
      nowIso: after73h,
      googleVerifier: mockGoogle,
    });
    expect(claimExp.ok).toBe(false);
    if (!claimExp.ok) expect(claimExp.status).toBe(409);

    // Claim within window with Google succeeds
    const claimOk = await claimAdminInvitation(db, env, {
      token: rawToken,
      mode: "google",
      idToken: "valid-juli-google",
      nowIso: now,
      googleVerifier: mockGoogle,
    });
    expect(claimOk.ok).toBe(true);
    if (!claimOk.ok) return;
    expect(claimOk.emailVerified).toBe(true);
    expect(claimOk.sessionToken).toBeTruthy();

    // Reuse fails
    const reuse = await claimAdminInvitation(db, env, {
      token: rawToken,
      mode: "google",
      idToken: "valid-attacker-google",
      nowIso: now,
      googleVerifier: mockGoogle,
    });
    expect(reuse.ok).toBe(false);
    if (!reuse.ok) expect(reuse.status).toBe(409);

    // Audit & owner notification enqueued
    const audits = await db
      .prepare("SELECT action, admin_email FROM admin_audit_log ORDER BY rowid ASC")
      .all<{ action: string; admin_email: string }>();
    expect(audits.results.map((a) => a.action)).toEqual([
      "create_admin_invitation",
      "claim_admin_invitation",
    ]);

    const notif = await db
      .prepare("SELECT channel, payload_json FROM notification_outbox WHERE channel = 'telegram_admin'")
      .first<{ channel: string; payload_json: string }>();
    expect(notif?.payload_json).toContain("juli.real@gmail.com");
    expect(notif?.payload_json).toContain("admin_invitation_claimed");
  });

  it("en reclamación concurrente sobre la misma invitación solo gana una", async () => {
    const now = "2026-12-20T18:00:00.000Z";
    const inv = await createAdminInvitation(db, env, {
      createdByEmail: "antonio@owner.test",
      nowIso: now,
    });
    const rawToken = extractParam(inv.inviteUrl, "token");

    const [r1, r2] = await Promise.all([
      claimAdminInvitation(db, env, {
        token: rawToken,
        mode: "google",
        idToken: "valid-juli-google",
        nowIso: now,
        googleVerifier: mockGoogle,
      }),
      claimAdminInvitation(db, env, {
        token: rawToken,
        mode: "google",
        idToken: "valid-attacker-google",
        nowIso: now,
        googleVerifier: mockGoogle,
      }),
    ]);

    const winners = [r1, r2].filter((r) => r.ok);
    const losers = [r1, r2].filter((r) => !r.ok);
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);

    const accounts = await listAdminInvitationsAndAccounts(db);
    expect(accounts.accounts).toHaveLength(1);
  });

  it("registro con correo/contraseña exige verificación y revocación invalida sesiones activas", async () => {
    const now = "2026-12-20T18:00:00.000Z";
    const inv = await createAdminInvitation(db, env, {
      createdByEmail: "antonio@owner.test",
      nowIso: now,
    });
    const rawToken = extractParam(inv.inviteUrl, "token");

    const claim = await claimAdminInvitation(db, env, {
      token: rawToken,
      mode: "password",
      email: "juli@dominio.test",
      password: "SuperSecretPassword2026!",
      nowIso: now,
    });
    expect(claim.ok).toBe(true);
    if (!claim.ok || !claim.verificationUrl) return;
    expect(claim.emailVerified).toBe(false);
    expect(claim.sessionToken).toBeNull();

    // Cannot log in before verifying email
    const loginBefore = await loginAdmin(db, env, {
      mode: "password",
      email: "juli@dominio.test",
      password: "SuperSecretPassword2026!",
      nowIso: now,
    });
    expect(loginBefore.ok).toBe(false);
    if (!loginBefore.ok) expect(loginBefore.status).toBe(403);

    // Verify email and obtain session
    const verifyToken = extractParam(claim.verificationUrl, "verify_token");
    const verified = await verifyAdminEmailToken(db, verifyToken, now);
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;

    // Session authorizes /api/admin/* with role=admin (not owner)
    const adminReq = new Request("https://goddess-juli.pages.dev/api/admin/overview", {
      headers: { Cookie: `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(verified.sessionToken)}` },
    });
    const authOk = await verifyCloudflareAccessAdmin(
      adminReq,
      env,
      fetch,
      Math.floor(Date.parse(now) / 1000)
    );
    expect(authOk.authorized).toBe(true);
    expect(authOk.role).toBe("admin");
    expect(authOk.email).toBe("juli@dominio.test");

    // Normal user cookie NEVER authorizes /api/admin/*
    const normalUserReq = new Request("https://goddess-juli.pages.dev/api/admin/overview", {
      headers: { Cookie: "gj_session=normal_user_token_that_should_never_work" },
    });
    const authDenied = await verifyCloudflareAccessAdmin(
      normalUserReq,
      env,
      fetch,
      Math.floor(Date.parse(now) / 1000)
    );
    expect(authDenied.authorized).toBe(false);

    // Revoking admin invalidates active sessions immediately
    await revokeAdminTarget(db, {
      targetType: "account",
      targetId: claim.adminId,
      adminEmail: "antonio@owner.test",
      nowIso: now,
    });
    const authAfterRevoke = await verifyCloudflareAccessAdmin(
      adminReq,
      env,
      fetch,
      Math.floor(Date.parse(now) / 1000)
    );
    expect(authAfterRevoke.authorized).toBe(false);

    // Password login also blocked after revocation
    const loginRevoked = await loginAdmin(db, env, {
      mode: "password",
      email: "juli@dominio.test",
      password: "SuperSecretPassword2026!",
      nowIso: now,
    });
    expect(loginRevoked.ok).toBe(false);

    // Recovery works ONLY via a new owner-issued invitation
    const inv2 = await createAdminInvitation(db, env, {
      createdByEmail: "antonio@owner.test",
      nowIso: now,
    });
    const recover = await claimAdminInvitation(db, env, {
      token: extractParam(inv2.inviteUrl, "token"),
      mode: "google",
      idToken: "valid-juli-google",
      nowIso: now,
      googleVerifier: mockGoogle,
    });
    expect(recover.ok).toBe(true);
  });

  it("invitación híbrida: código pegable reclama, enlace y código no pueden reclamarse ambos, y código caducado/reutilizado falla", async () => {
    const now = "2026-12-20T18:00:00.000Z";
    const inv = await createAdminInvitation(db, env, {
      label: "Juli híbrida",
      createdByEmail: "antonio@owner.test",
      nowIso: now,
    });

    // Readable grouped code: 6 groups of 4 chars
    expect(inv.inviteCode).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){5}$/);
    const urlToken = extractParam(inv.inviteUrl, "token");
    expect(urlToken).toBe(inv.inviteCode);

    // Pasting with spaces and lowercase works
    const messyCode = `  ${inv.inviteCode.toLowerCase().replace(/-/g, " ")}  `;
    const checked = await validateAdminAccessCode(db, env, messyCode, now);
    expect(checked.valid).toBe(true);

    // Claiming via pasted code succeeds...
    const claimByCode = await claimAdminInvitation(db, env, {
      token: messyCode,
      mode: "google",
      idToken: "valid-juli-google",
      nowIso: now,
      googleVerifier: mockGoogle,
    });
    expect(claimByCode.ok).toBe(true);

    // ...and immediately kills the link (and vice versa)
    const claimByLinkAfter = await claimAdminInvitation(db, env, {
      token: urlToken,
      mode: "google",
      idToken: "valid-attacker-google",
      nowIso: now,
      googleVerifier: mockGoogle,
    });
    expect(claimByLinkAfter.ok).toBe(false);
    if (!claimByLinkAfter.ok) expect(claimByLinkAfter.status).toBe(409);

    // Reverse check: link first kills code
    const inv2 = await createAdminInvitation(db, env, {
      createdByEmail: "antonio@owner.test",
      nowIso: now,
    });
    const claimByLink = await claimAdminInvitation(db, env, {
      token: extractParam(inv2.inviteUrl, "token"),
      mode: "google",
      idToken: "valid-juli-google",
      nowIso: now,
      googleVerifier: mockGoogle,
    });
    expect(claimByLink.ok).toBe(true);

    const claimByCodeAfter = await claimAdminInvitation(db, env, {
      token: inv2.inviteCode,
      mode: "google",
      idToken: "valid-attacker-google",
      nowIso: now,
      googleVerifier: mockGoogle,
    });
    expect(claimByCodeAfter.ok).toBe(false);
    if (!claimByCodeAfter.ok) expect(claimByCodeAfter.status).toBe(409);

    // Expired code fails
    const inv3 = await createAdminInvitation(db, env, {
      createdByEmail: "antonio@owner.test",
      nowIso: now,
    });
    const expiredAt = new Date(Date.parse(now) + 73 * 3600_000).toISOString();
    const expiredRes = await claimAdminInvitation(db, env, {
      token: inv3.inviteCode,
      mode: "google",
      idToken: "valid-juli-google",
      nowIso: expiredAt,
      googleVerifier: mockGoogle,
    });
    expect(expiredRes.ok).toBe(false);
    if (!expiredRes.ok) expect(expiredRes.status).toBe(409);
  });

  it("validate-code exige Turnstile, limita intentos repetidos (429) y arranque de propietario solo funciona una vez en base vacía", async () => {
    const bootstrapSecret = "BOOT-9X4M-7K2P-8Q3R-5T6V-2W9Z";
    const envWithBootstrap: AppEnv = {
      ...env,
      OWNER_BOOTSTRAP_SECRET: bootstrapSecret,
      TURNSTILE_BYPASS_TOKEN: "test-turnstile-bypass-ok",
    };

    const makeCtx = (body: Record<string, unknown>, ip = "203.0.113.10"): PagesFunctionContext => ({
      request: new Request("https://goddess-juli.pages.dev/api/admin-auth/validate-code", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "CF-Connecting-IP": ip,
        },
        body: JSON.stringify(body),
      }),
      env: envWithBootstrap,
      params: {},
      waitUntil: () => {},
    });

    // Rejects without Turnstile token
    const noTs = await validateCodePost(makeCtx({ code: bootstrapSecret }));
    expect(noTs.status).toBe(400);

    // Accepts valid bootstrap secret with valid Turnstile
    const okRes = await validateCodePost(
      makeCtx({ code: bootstrapSecret, turnstileToken: "test-turnstile-bypass-ok" })
    );
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as { ok: boolean; kind: string };
    expect(okJson.ok).toBe(true);
    expect(okJson.kind).toBe("owner_bootstrap");

    // Bootstrap owner succeeds once in empty DB
    const now = "2026-12-20T18:00:00.000Z";
    const ownerClaim = await claimOwnerBootstrap(db, envWithBootstrap, {
      secret: bootstrapSecret,
      mode: "google",
      idToken: "valid-juli-google",
      nowIso: now,
      googleVerifier: mockGoogle,
    });
    expect(ownerClaim.ok).toBe(true);
    if (!ownerClaim.ok || !ownerClaim.sessionToken) return;

    // Owner session authorizes with role='owner'
    const ownerReq = new Request("https://goddess-juli.pages.dev/api/admin/invitations", {
      headers: { Cookie: `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(ownerClaim.sessionToken)}` },
    });
    const ownerAuth = await verifyCloudflareAccessAdmin(
      ownerReq,
      envWithBootstrap,
      fetch,
      Math.floor(Date.parse(now) / 1000)
    );
    expect(ownerAuth.authorized).toBe(true);
    expect(ownerAuth.role).toBe("owner");

    // Second bootstrap attempt fails permanently (409)
    const secondOwner = await claimOwnerBootstrap(db, envWithBootstrap, {
      secret: bootstrapSecret,
      mode: "google",
      idToken: "valid-attacker-google",
      nowIso: now,
      googleVerifier: mockGoogle,
    });
    expect(secondOwner.ok).toBe(false);
    if (!secondOwner.ok) expect(secondOwner.status).toBe(409);

    // Repeated invalid code attempts trigger 429 rate limit
    let lastStatus = 0;
    for (let i = 0; i < 12; i++) {
      const r = await validateCodePost(
        makeCtx(
          { code: "XXXX-XXXX-XXXX-XXXX-XXXX-XXXX", turnstileToken: "test-turnstile-bypass-ok" },
          "198.51.100.77"
        )
      );
      lastStatus = r.status;
    }
    expect(lastStatus).toBe(429);

    // UI copy guards: no "hash" jargon in AdminAccessPanel and back link present in AdminInviteClaim
    const accessPanelSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/AdminAccessPanel.tsx"),
      "utf8"
    );
    expect(accessPanelSrc.toLowerCase()).not.toContain("hash");
    const inviteClaimSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/AdminInviteClaim.tsx"),
      "utf8"
    );
    expect(inviteClaimSrc).toContain('href="/"');
  });

  it("exige Turnstile en login/magic-link de /mi-acceso/ y Entrar de /admin/ y actualiza la FAQ", async () => {
    const makePostCtx = (url: string, body: Record<string, unknown>): PagesFunctionContext => ({
      request: new Request(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.50" },
        body: JSON.stringify(body),
      }),
      env: { ...env, TURNSTILE_SECRET_KEY: "test-secret" },
      params: {},
      waitUntil: () => {},
    });

    const r1 = await accountLoginPost(
      makePostCtx("https://dev.goddess-juli.pages.dev/api/account/login", { email: "a@b.test" })
    );
    expect(r1.status).toBe(403);

    const r2 = await accountMagicLinkPost(
      makePostCtx("https://dev.goddess-juli.pages.dev/api/account/magic-link", {
        bookingId: "bk_1",
        statusToken: "tok",
        email: "a@b.test",
      })
    );
    expect(r2.status).toBe(403);

    const r3 = await adminLoginPost(
      makePostCtx("https://dev.goddess-juli.pages.dev/api/admin-auth/login", {
        mode: "password",
        email: "admin@b.test",
        password: "SomePassword1234!",
      })
    );
    expect(r3.status).toBe(403);

    // UI renders TurnstileWidget in all 3 tabs of /mi-acceso/ and both tabs of /admin/
    const authFormsSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/AccountAuthForms.tsx"),
      "utf8"
    );
    expect((authFormsSrc.match(/<TurnstileWidget/g) || []).length).toBe(3);

    const loginGateSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/AdminLoginGate.tsx"),
      "utf8"
    );
    expect((loginGateSrc.match(/<TurnstileWidget/g) || []).length).toBe(2);

    // FAQ reflects optional pre-booking account without privileges until payment
    const accountFaq = FAQ_ITEMS.find((f) => f.question.toLowerCase().includes("crear cuenta"));
    expect(accountFaq?.answer.toLowerCase()).toContain("sin cuenta");
    expect(accountFaq?.answer.toLowerCase()).toContain("si querés");
    expect(accountFaq?.answer.toLowerCase()).toContain("no te da acceso a mí ni prioridad");
  });
});
