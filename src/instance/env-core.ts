/**
 * Env resolution with no filesystem dependency — safe to import from Workers
 * code (the fs-backed loader lives in env.ts, which is Node-only).
 */

/** Injected env first, process env as fallback (guarded: Workers have no `process`). */
export function getEnv(env: Record<string, string | undefined>, key: string): string | undefined {
  return env[key] ?? (typeof process !== "undefined" ? process.env[key] : undefined);
}

/**
 * Whether a credential holds what no header can carry (a line break from a
 * wrapped terminal line, a curly quote). Refused before it is used: a client
 * that tries to send it puts the whole value in its error message.
 */
export function malformedCredential(value: string): boolean {
  return /[^\x20-\x7e]/.test(value.trim());
}
