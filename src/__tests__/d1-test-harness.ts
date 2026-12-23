import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { bytesToBase64Url, bytesToHex } from "../server/crypto";
import type { DbLike, DbPreparedStatement } from "../server/types";

type SqlParam = string | number | null | Uint8Array;

function normalizeParams(values: unknown[]): SqlParam[] {
  return values.map((v) => {
    if (v === undefined || v === null) return null;
    if (typeof v === "boolean") return v ? 1 : 0;
    if (typeof v === "number" || typeof v === "string" || v instanceof Uint8Array) {
      return v;
    }
    return String(v);
  });
}

class SqlitePreparedStatement implements DbPreparedStatement {
  private params: SqlParam[] = [];
  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string
  ) {}

  bind(...values: unknown[]): DbPreparedStatement {
    this.params = normalizeParams(values);
    return this;
  }

  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    const stmt = this.db.prepare(this.sql);
    const row = stmt.get(...this.params) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (colName) return (row[colName] as T) ?? null;
    return row as T;
  }

  async all<T = Record<string, unknown>>(): Promise<{ results: T[] }> {
    const stmt = this.db.prepare(this.sql);
    const rows = stmt.all(...this.params) as T[];
    return { results: rows };
  }

  async run(): Promise<{ success: boolean; meta: { changes: number } }> {
    const stmt = this.db.prepare(this.sql);
    const info = stmt.run(...this.params);
    return { success: true, meta: { changes: Number(info.changes ?? 0) } };
  }

  executeSync(): { success: boolean; meta: { changes: number } } {
    const stmt = this.db.prepare(this.sql);
    const info = stmt.run(...this.params);
    return { success: true, meta: { changes: Number(info.changes ?? 0) } };
  }
}

export class TestD1Database implements DbLike {
  public readonly sqlite: DatabaseSync;

  constructor() {
    this.sqlite = new DatabaseSync(":memory:");
    const m1 = fs.readFileSync(path.resolve(process.cwd(), "migrations/0001_init.sql"), "utf8");
    const m2 = fs.readFileSync(
      path.resolve(process.cwd(), "migrations/0002_seed_defaults.sql"),
      "utf8"
    );
    const m3 = fs.readFileSync(
      path.resolve(process.cwd(), "migrations/0003_host_settings_and_guards.sql"),
      "utf8"
    );
    const m4 = fs.readFileSync(
      path.resolve(process.cwd(), "migrations/0004_manual_clients_and_auth.sql"),
      "utf8"
    );
    const m5 = fs.readFileSync(
      path.resolve(process.cwd(), "migrations/0005_payment_source_and_credit_guard.sql"),
      "utf8"
    );
    const m6 = fs.readFileSync(
      path.resolve(process.cwd(), "migrations/0006_admin_invitations_and_auth.sql"),
      "utf8"
    );
    const m7 = fs.readFileSync(
      path.resolve(process.cwd(), "migrations/0007_owner_bootstrap_guard.sql"),
      "utf8"
    );
    const m8 = fs.readFileSync(
      path.resolve(process.cwd(), "migrations/0008_open_date_zones.sql"),
      "utf8"
    );
    const m9 = fs.readFileSync(
      path.resolve(process.cwd(), "migrations/0009_admin_ux_and_guards.sql"),
      "utf8"
    );
    const m10 = fs.readFileSync(
      path.resolve(process.cwd(), "migrations/0010_automation_checks.sql"),
      "utf8"
    );
    const m11 = fs.readFileSync(
      path.resolve(process.cwd(), "migrations/0011_initial_paid_flag.sql"),
      "utf8"
    );
    this.sqlite.exec(m1);
    this.sqlite.exec(m2);
    this.sqlite.exec(m3);
    this.sqlite.exec(m4);
    this.sqlite.exec(m5);
    this.sqlite.exec(m6);
    this.sqlite.exec(m7);
    this.sqlite.exec(m8);
    this.sqlite.exec(m9);
    this.sqlite.exec(m10);
    this.sqlite.exec(m11);
  }

  prepare(query: string): DbPreparedStatement {
    return new SqlitePreparedStatement(this.sqlite, query);
  }

  async batch<T = unknown>(
    statements: DbPreparedStatement[]
  ): Promise<Array<{ success: boolean; results?: T[]; meta?: { changes: number } }>> {
    this.sqlite.exec("BEGIN IMMEDIATE");
    try {
      const out: Array<{ success: boolean; results?: T[]; meta?: { changes: number } }> = [];
      for (const stmt of statements) {
        const res = (stmt as SqlitePreparedStatement).executeSync();
        out.push(res);
      }
      this.sqlite.exec("COMMIT");
      return out;
    } catch (err) {
      this.sqlite.exec("ROLLBACK");
      throw err;
    }
  }

  close() {
    this.sqlite.close();
  }
}

export async function generateThroneEd25519KeyPair() {
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;

  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey));
  // Last 32 bytes of Ed25519 SPKI DER are the raw 32-byte public key
  const rawPub = spki.slice(spki.length - 32);
  const publicKeyHex = bytesToHex(rawPub);

  const sign = async (timestamp: string, rawBody: string, separator = ".") => {
    const payload = new TextEncoder().encode(`${timestamp}${separator}${rawBody}`);
    const sig = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, pair.privateKey, payload));
    return bytesToHex(sig);
  };

  return { publicKeyHex, sign };
}

export async function generateAccessJwtHelper(teamDomain: string, aud: string) {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"]
  );

  const pubJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  const jwks = {
    keys: [{ ...pubJwk, kid: "test-key-1", alg: "RS256", use: "sig" }],
  };

  const signJwt = async (email: string, expOffsetSeconds = 3600) => {
    const header = bytesToBase64Url(
      new TextEncoder().encode(JSON.stringify({ alg: "RS256", kid: "test-key-1", typ: "JWT" }))
    );
    const now = Math.floor(Date.now() / 1000);
    const payload = bytesToBase64Url(
      new TextEncoder().encode(
        JSON.stringify({
          aud: [aud],
          iss: `https://${teamDomain}`,
          email,
          iat: now - 10,
          exp: now + expOffsetSeconds,
        })
      )
    );
    const signingInput = new TextEncoder().encode(`${header}.${payload}`);
    const sig = new Uint8Array(
      await crypto.subtle.sign({ name: "RSASSA-PKCS1-v1_5" }, pair.privateKey, signingInput)
    );
    return `${header}.${payload}.${bytesToBase64Url(sig)}`;
  };

  return { jwks, signJwt };
}
