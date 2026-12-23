import { base64UrlToBytes, sha256Hex, timingSafeEqual } from "./crypto";
import { ADMIN_SESSION_COOKIE_NAME, resolveAdminSession } from "./admin-auth";
import type { AppEnv, DbLike } from "./types";

export const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

/**
 * D1-backed sliding/fixed window rate limiter.
 * Stores only a hashed key (never raw IP).
 */
export async function checkRateLimit(
  db: DbLike,
  scope: string,
  rawIdentifier: string,
  maxRequests: number,
  windowSeconds: number,
  nowMs = Date.now()
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  const idHash = await sha256Hex(`${scope}:${rawIdentifier}`);
  const bucketKey = `${scope}:${idHash.slice(0, 32)}`;
  const resetTarget = nowMs + windowSeconds * 1000;

  const existing = await db
    .prepare("SELECT count, window_reset_at FROM rate_limits WHERE bucket_key = ?")
    .bind(bucketKey)
    .first<{ count: number; window_reset_at: number }>();

  if (!existing || existing.window_reset_at <= nowMs) {
    await db
      .prepare(
        `INSERT INTO rate_limits (bucket_key, count, window_reset_at)
         VALUES (?, 1, ?)
         ON CONFLICT(bucket_key) DO UPDATE SET count = 1, window_reset_at = excluded.window_reset_at`
      )
      .bind(bucketKey, resetTarget)
      .run();
    return { allowed: true, remaining: Math.max(0, maxRequests - 1), resetAt: resetTarget };
  }

  if (existing.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: existing.window_reset_at };
  }

  await db
    .prepare("UPDATE rate_limits SET count = count + 1 WHERE bucket_key = ?")
    .bind(bucketKey)
    .run();

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - (existing.count + 1)),
    resetAt: existing.window_reset_at,
  };
}

/**
 * Verifies a Cloudflare Turnstile token via official Siteverify API.
 */
export async function verifyTurnstileToken(
  token: string | undefined | null,
  ip: string,
  env: AppEnv,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; reason?: string }> {
  if (!token || typeof token !== "string" || token.trim().length < 4) {
    return { ok: false, reason: "turnstile_token_missing" };
  }

  // Explicit non-production bypass strictly controlled by env var
  if (
    env.TURNSTILE_BYPASS_TOKEN &&
    env.TURNSTILE_BYPASS_TOKEN.length >= 8 &&
    timingSafeEqual(token.trim(), env.TURNSTILE_BYPASS_TOKEN)
  ) {
    return { ok: true };
  }

  if (!env.TURNSTILE_SECRET_KEY) {
    return { ok: false, reason: "turnstile_not_configured" };
  }

  try {
    const formData = new URLSearchParams();
    formData.set("secret", env.TURNSTILE_SECRET_KEY);
    formData.set("response", token.trim());
    if (ip !== "unknown") {
      formData.set("remoteip", ip);
    }

    const res = await fetchImpl("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formData.toString(),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return { ok: false, reason: "turnstile_upstream_error" };
    }

    const body = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    if (!body.success) {
      return { ok: false, reason: body["error-codes"]?.[0] || "turnstile_rejected" };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: "turnstile_timeout_or_network_error" };
  }
}

interface JwkKey {
  kid?: string;
  kty: string;
  n?: string;
  e?: string;
  alg?: string;
}

export interface AdminAuthResult {
  authorized: boolean;
  email?: string;
  adminId?: string;
  role?: "owner" | "admin";
  authSource?: "dev_bypass" | "app_session" | "cloudflare_access";
  reason?: string;
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      out[key] = decodeURIComponent(val);
    }
  }
  return out;
}

export function getCookieValue(request: Request, name: string): string | null {
  const cookies = parseCookies(request.headers.get("Cookie"));
  return cookies[name] ?? null;
}

/**
 * Verifies Cloudflare Access JWT (`Cf-Access-Jwt-Assertion` header or `CF_Authorization` cookie)
 * using RS256 JWKS from `https://<CF_ACCESS_TEAM_DOMAIN>/cdn-cgi/access/certs`.
 */
export async function verifyCloudflareAccessAdmin(
  request: Request,
  env: AppEnv,
  fetchImpl: typeof fetch = fetch,
  nowSeconds = Math.floor(Date.now() / 1000)
): Promise<AdminAuthResult> {
  if (env.ALLOW_DEV_ADMIN_BYPASS === "true") {
    const reqHost = new URL(request.url).hostname;
    const isLocalHost = reqHost === "127.0.0.1" || reqHost === "localhost";
    const devEmail =
      request.headers.get("X-Dev-Admin-Email") ||
      getCookieValue(request, "DEV_ADMIN_EMAIL") ||
      (isLocalHost ? env.DEV_LOCAL_ADMIN_EMAIL || null : null);
    if (isLocalHost && devEmail && devEmail.includes("@")) {
      return {
        authorized: true,
        email: devEmail.trim().toLowerCase(),
        role: "owner",
        authSource: "dev_bypass",
      };
    }
  }

  // App-level revocable admin session (primary auth for invited admins)
  const adminCookie = getCookieValue(request, ADMIN_SESSION_COOKIE_NAME);
  if (adminCookie && env.DB) {
    const session = await resolveAdminSession(
      env.DB,
      adminCookie,
      new Date(nowSeconds * 1000).toISOString()
    );
    if (session) {
      return {
        authorized: true,
        email: session.email,
        adminId: session.adminId,
        role: session.role,
        authSource: "app_session",
      };
    }
  }

  const jwt =
    request.headers.get("Cf-Access-Jwt-Assertion") ||
    getCookieValue(request, "CF_Authorization");

  if (!jwt) {
    return { authorized: false, reason: "missing_access_jwt" };
  }
  if (!env.CF_ACCESS_TEAM_DOMAIN || !env.CF_ACCESS_AUD) {
    return { authorized: false, reason: "access_not_configured" };
  }

  const parts = jwt.split(".");
  if (parts.length !== 3) {
    return { authorized: false, reason: "malformed_jwt" };
  }

  const headerBytes = base64UrlToBytes(parts[0]);
  const payloadBytes = base64UrlToBytes(parts[1]);
  const sigBytes = base64UrlToBytes(parts[2]);
  if (!headerBytes || !payloadBytes || !sigBytes) {
    return { authorized: false, reason: "invalid_jwt_encoding" };
  }

  let header: { alg?: string; kid?: string };
  let payload: { aud?: string | string[]; iss?: string; exp?: number; nbf?: number; email?: string };
  try {
    header = JSON.parse(new TextDecoder().decode(headerBytes));
    payload = JSON.parse(new TextDecoder().decode(payloadBytes));
  } catch {
    return { authorized: false, reason: "invalid_jwt_json" };
  }

  if (header.alg !== "RS256") {
    return { authorized: false, reason: "unsupported_jwt_alg" };
  }

  const expectedIssuer = `https://${env.CF_ACCESS_TEAM_DOMAIN.replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
  if (payload.iss !== expectedIssuer) {
    return { authorized: false, reason: "invalid_issuer" };
  }

  const audiences = Array.isArray(payload.aud) ? payload.aud : payload.aud ? [payload.aud] : [];
  if (!audiences.includes(env.CF_ACCESS_AUD)) {
    return { authorized: false, reason: "invalid_audience" };
  }

  if (typeof payload.exp !== "number" || payload.exp <= nowSeconds) {
    return { authorized: false, reason: "jwt_expired" };
  }
  if (typeof payload.nbf === "number" && payload.nbf > nowSeconds + 60) {
    return { authorized: false, reason: "jwt_not_yet_valid" };
  }

  try {
    const certsUrl = `${expectedIssuer}/cdn-cgi/access/certs`;
    const certsRes = await fetchImpl(certsUrl, { signal: AbortSignal.timeout(5000) });
    if (!certsRes.ok) {
      return { authorized: false, reason: "jwks_fetch_failed" };
    }
    const jwks = (await certsRes.json()) as { keys?: JwkKey[] };
    const keyJwk = jwks.keys?.find((k) => (!header.kid || k.kid === header.kid) && k.kty === "RSA");
    if (!keyJwk) {
      return { authorized: false, reason: "jwks_key_not_found" };
    }

    const cryptoKey = await crypto.subtle.importKey(
      "jwk",
      keyJwk as JsonWebKey,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const signingInput = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const validSig = await crypto.subtle.verify(
      { name: "RSASSA-PKCS1-v1_5" },
      cryptoKey,
      sigBytes as unknown as BufferSource,
      signingInput
    );

    if (!validSig) {
      return { authorized: false, reason: "invalid_jwt_signature" };
    }

    const email = (payload.email || "").trim().toLowerCase();
    if (env.ADMIN_ALLOWED_EMAILS) {
      const allowed = env.ADMIN_ALLOWED_EMAILS.split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
      if (allowed.length > 0 && !allowed.includes(email)) {
        return { authorized: false, reason: "email_not_allowed" };
      }
    }

    const ownerEmail = (env.OWNER_ADMIN_EMAIL || "").trim().toLowerCase();
    const isOwner = !ownerEmail || email === ownerEmail;
    return {
      authorized: true,
      email,
      role: isOwner ? "owner" : "admin",
      authSource: "cloudflare_access",
    };
  } catch {
    return { authorized: false, reason: "jwt_verification_failed" };
  }
}
