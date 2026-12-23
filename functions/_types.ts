import type { AppEnv } from "../src/server/types";

export interface PagesFunctionContext {
  request: Request;
  env: AppEnv;
  params: Record<string, string>;
  waitUntil(promise: Promise<unknown>): void;
}
