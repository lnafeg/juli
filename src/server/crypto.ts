// Cryptographic utilities compatible with Cloudflare Workers and Node.js Web Crypto

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 chars, no O/0/I/1
const ED25519_SPKI_PREFIX = new Uint8Array([
  0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00,
]);

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function hexToBytes(hex: string): Uint8Array | null {
  const clean = hex.trim();
  if (clean.length === 0 || clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) {
    return null;
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlToBytes(input: string): Uint8Array | null {
  try {
    const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

export function randomId(prefix: string): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `${prefix}_${bytesToHex(bytes)}`;
}

/**
 * Generates a high-entropy single-use reservation code: GJ-XXXXXXXX
 * 8 chars * 5 bits = 40 bits of cryptographic entropy (> 1.09e12 combinations).
 */
export function generateBookingCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let suffix = "";
  for (let i = 0; i < bytes.length; i++) {
    suffix += CODE_ALPHABET[bytes[i] & 31];
  }
  return `GJ-${suffix}`;
}

export function generateSecureToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return bytesToHex(new Uint8Array(digest));
}

export function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

/**
 * Extracts a unique booking code from a Throne gift message.
 * Returns:
 * - { status: "found", code } when exactly one distinct GJ-XXXXXX code is present
 * - { status: "missing" } when absent or empty
 * - { status: "ambiguous" } when multiple different codes appear
 */
export function extractBookingCode(
  message: string | null | undefined
): { status: "found"; code: string } | { status: "missing" } | { status: "ambiguous" } {
  if (!message || typeof message !== "string") {
    return { status: "missing" };
  }
  const matches = message.toUpperCase().match(/\bGJ-[A-Z2-9]{6,10}\b/g);
  if (!matches || matches.length === 0) {
    return { status: "missing" };
  }
  const unique = Array.from(new Set(matches));
  if (unique.length > 1) {
    return { status: "ambiguous" };
  }
  return { status: "found", code: unique[0] };
}

export interface VerifyThroneSignatureInput {
  rawBody: string;
  signatureHex: string | null;
  timestampHeader: string | null;
  publicKeyHex: string | undefined;
  nowSeconds?: number;
  maxSkewSeconds?: number;
}

export interface VerifyThroneSignatureResult {
  valid: boolean;
  reason?: string;
  timestamp?: number;
}

/**
 * Verifies Throne webhook Ed25519 signature strictly over:
 *   `${timestamp}.${rawBody}`
 * Enforces timestamp format and anti-replay window.
 */
export async function verifyThroneEd25519(
  input: VerifyThroneSignatureInput
): Promise<VerifyThroneSignatureResult> {
  const {
    rawBody,
    signatureHex,
    timestampHeader,
    publicKeyHex,
    nowSeconds = Math.floor(Date.now() / 1000),
    maxSkewSeconds = 300,
  } = input;

  if (!publicKeyHex) {
    return { valid: false, reason: "missing_public_key" };
  }
  if (!signatureHex || !timestampHeader) {
    return { valid: false, reason: "missing_signature_headers" };
  }
  if (!/^\d{9,13}$/.test(timestampHeader.trim())) {
    return { valid: false, reason: "invalid_timestamp_format" };
  }

  const timestamp = Number.parseInt(timestampHeader.trim(), 10);
  if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > maxSkewSeconds) {
    return { valid: false, reason: "timestamp_outside_window" };
  }

  const sigBytes = hexToBytes(signatureHex);
  if (!sigBytes || sigBytes.length !== 64) {
    return { valid: false, reason: "invalid_signature_encoding" };
  }

  const pubRaw = hexToBytes(publicKeyHex);
  if (!pubRaw || pubRaw.length !== 32) {
    return { valid: false, reason: "invalid_public_key_encoding" };
  }

  try {
    const spki = new Uint8Array(ED25519_SPKI_PREFIX.length + pubRaw.length);
    spki.set(ED25519_SPKI_PREFIX, 0);
    spki.set(pubRaw, ED25519_SPKI_PREFIX.length);

    const key = await crypto.subtle.importKey(
      "spki",
      spki.buffer,
      { name: "Ed25519" },
      false,
      ["verify"]
    );

    const signedPayload = new TextEncoder().encode(`${timestampHeader.trim()}.${rawBody}`);
    const ok = await crypto.subtle.verify(
      { name: "Ed25519" },
      key,
      sigBytes as unknown as BufferSource,
      signedPayload
    );

    return ok ? { valid: true, timestamp } : { valid: false, reason: "invalid_signature" };
  } catch {
    return { valid: false, reason: "crypto_verification_error" };
  }
}
