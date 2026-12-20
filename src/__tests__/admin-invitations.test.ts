import { beforeEach, describe, expect, it } from "vitest";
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
});
