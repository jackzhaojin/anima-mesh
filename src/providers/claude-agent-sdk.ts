import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { getEnv, malformedCredential } from "../instance/env-core.js";
import type { AgentWorkerProvider, ProviderRunOptions, ProviderResult } from "./types.js";
import type { ApiProviderContext } from "./moonshot-api.js";

/**
 * Claude via @anthropic-ai/claude-agent-sdk — the richer sibling of the
 * `claude-code` CLI provider. Two harnesses, one implementation, differing
 * only in billing:
 *
 * - `claude-agent-sdk`         — CLAUDE_CODE_OAUTH_TOKEN (subscription, via
 *   `claude setup-token`).
 * - `claude-agent-sdk-api-key` — ANTHROPIC_API_KEY (metered API credits);
 *   the path references/poc/claude/claude-api-poc proved live.
 *
 * Billing is chosen by the HARNESS, never by whichever credential happens
 * to be in the shell: the bundled CLI prefers ANTHROPIC_API_KEY over an
 * OAuth token, so a stray exported key would silently move a subscription
 * run onto credits. Each mode therefore strips the OTHER credential from
 * the subprocess env, and refuses a run whose SDK init reports the other
 * bill: the api-key mode when the key's source is not ANTHROPIC_API_KEY (the
 * PoC's assertion), the subscription mode when it is.
 *
 * LAPTOP-TIER ONLY: the SDK spawns a bundled CLI subprocess, so this can
 * never run on Workers — it is deliberately absent from CLOUD_HARNESSES and
 * banned from the workers/ import graph. The SDK module itself is imported
 * lazily inside run() so loading the providers registry stays side-effect
 * free.
 */
const DEFAULT_TIMEOUT_MS = 15 * 60 * 1000;
const MAX_TURNS = 25;
// Read-only tools: the L1 contract — the harness, not the agent, writes artifacts.
const ALLOWED_TOOLS = ["Read", "Grep", "Glob"];
// Granted only when the agent concept budgets web searches (`web:`), so an
// agent that never asked for the web cannot wander onto it.
const WEB_TOOL = "WebSearch";

/** Every variable that can authenticate the bundled CLI. */
const AUTH_VARS = ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN"] as const;

interface SdkAuthMode {
  name: string;
  envVar: "CLAUDE_CODE_OAUTH_TOKEN" | "ANTHROPIC_API_KEY";
  setupHint: string;
  /** Whether the SDK init message's apiKeySource says the run is on the other bill. */
  otherBill: (source: string | undefined) => boolean;
  /** The same, in words, for the refusal. */
  wants: string;
}

const OAUTH: SdkAuthMode = {
  name: "claude-agent-sdk",
  envVar: "CLAUDE_CODE_OAUTH_TOKEN",
  setupHint: "run 'claude setup-token'; see references/poc/claude/chat-cli",
  // SDK 0.3.207 says "none" for a token. On a machine with a stored Console login it names that key
  // ("/login managed key") and still sends the token, so only the key this mode strips is the other bill.
  otherBill: (source) => source === "ANTHROPIC_API_KEY",
  wants: "the subscription token",
};
const API_KEY: SdkAuthMode = {
  name: "claude-agent-sdk-api-key",
  envVar: "ANTHROPIC_API_KEY",
  setupHint: "a Console API key; see references/poc/claude/claude-api-poc",
  otherBill: (source) => source !== "ANTHROPIC_API_KEY",
  wants: "ANTHROPIC_API_KEY",
};

/** The subprocess env: the shell's, minus every auth var, plus this mode's one credential. */
export function sdkChildEnv(
  envVar: SdkAuthMode["envVar"],
  credential: string | undefined,
  base: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {},
): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = { ...base };
  for (const v of AUTH_VARS) delete out[v];
  if (credential) out[envVar] = credential;
  return out;
}

export interface SdkProviderContext extends ApiProviderContext {
  /**
   * "none": the model gets the prompt and nothing of this machine. No file,
   * no search, no saved session, no memory, an empty config folder, and none
   * of the shell's CLAUDE* and ANTHROPIC* variables. Those a Claude Code
   * session leaves told the model the signed-in user's e-mail address, and
   * labelled the call as that session's, which API credits do not cover (a
   * 400, "Credit balance is too low"; both seen 2026-12-28); a base URL or
   * custom headers could send the credential elsewhere, or another one.
   * What is left is the date: the SDK tells the model the real one.
   *
   * It is also one model call and no more. The prompt is not cached: every
   * call is a session of its own, so what was written was never read, at
   * 1.25 to 2 times the price of plain input (a full multiplayer run came to
   * $7.37 where its tokens were worth $5.07). And the session has a title
   * already, or the CLI may send the whole prompt to a second model to make
   * one up, which `usage` does not count.
   * Default: the read-only tools.
   */
  tools?: "read-only" | "none";
  /** "refuse": stop when the plan's limit is reached and the account goes on as paid extra usage. Default: go on. */
  extraUsage?: "refuse";
}

/** One empty CLI config folder for the life of the process. */
let emptyConfig: string | undefined;
const emptyConfigDir = (): string => (emptyConfig ??= mkdtempSync(path.join(tmpdir(), "animamesh-sdk-")));

const withoutClaudeVars = (env: Record<string, string | undefined>): Record<string, string | undefined> =>
  Object.fromEntries(Object.entries(env).filter(([name]) => !/^(CLAUDE|ANTHROPIC)/.test(name)));

function createSdkProvider(mode: SdkAuthMode, ctx: SdkProviderContext): AgentWorkerProvider {
  const env = ctx.env ?? {};
  const noTools = ctx.tools === "none";
  const assertConfigured = (): string => {
    const credential = getEnv(env, mode.envVar);
    if (!credential) throw new Error(`${mode.name}: set ${mode.envVar} (${mode.setupHint})`);
    if (malformedCredential(credential)) throw new Error(`${mode.name}: ${mode.envVar} holds a line break or a character no credential has; copy it again, on one line`);
    return credential;
  };

  return {
    name: mode.name,
    // Tools are whitelisted by this provider itself (below), so unlike the
    // CLI harnesses both answers here are facts, not guesses.
    capabilities: { fileReads: !noTools, webSearch: !noTools },

    assertConfigured(): void {
      assertConfigured();
    },

    async run(opts: ProviderRunOptions): Promise<ProviderResult> {
      const token = assertConfigured();
      const progress = opts.onProgress ?? (() => {});
      const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

      const { query } = await import("@anthropic-ai/claude-agent-sdk");
      progress(`${mode.name}: starting run${opts.model ? ` (${opts.model})` : ""}`);

      const stream = query({
        prompt: opts.prompt,
        options: {
          model: opts.model, // SDK resolves aliases ("sonnet", "opus") natively
          cwd: opts.cwd, // bundle root: relative reads keep working, same as claude-code
          maxTurns: MAX_TURNS,
          settingSources: [], // no user/project settings bleed into agent runs
          // `allowedTools` only waives the permission question; `tools: []` is what takes them away.
          ...(noTools
            ? { tools: [], allowedTools: [], persistSession: false, title: mode.name }
            : { allowedTools: (opts.webSearchMaxUses ?? 0) > 0 ? [...ALLOWED_TOOLS, WEB_TOOL] : ALLOWED_TOOLS }),
          ...(opts.effort ? { effort: opts.effort } : {}),
          // SDK option REPLACES the subprocess env (not merged) — spread
          // process.env ourselves, minus every competing credential, and pin
          // this mode's one credential on top.
          env: {
            ...sdkChildEnv(mode.envVar, token, noTools ? withoutClaudeVars(process.env) : process.env),
            ...(noTools ? { CLAUDE_CONFIG_DIR: emptyConfigDir(), CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", DISABLE_PROMPT_CACHING: "1" } : {}),
          },
        },
      });

      // Best-effort stop; the subprocess dies with the interrupt or the run's end.
      const stop = (): void => void (stream as { interrupt?: () => Promise<void> }).interrupt?.()?.catch(() => {});

      const consume = async (): Promise<ProviderResult> => {
        for await (const message of stream) {
          if (message.type === "system" && message.subtype === "init") {
            const source = (message as { apiKeySource?: string }).apiKeySource;
            if (mode.otherBill(source)) {
              stop();
              throw new Error(
                `${mode.name} → the SDK authenticated with '${source ?? "unknown"}', not ${mode.wants} — refusing a run billed somewhere other than the harness says`,
              );
            }
          }
          if (ctx.extraUsage === "refuse" && message.type === "rate_limit_event" && message.rate_limit_info.isUsingOverage) {
            stop();
            throw new Error(`${mode.name} → the plan's limit is reached and the account has gone on to paid extra usage: stopped (this one call may be charged to it)`);
          }
          if (message.type === "result") {
            // A refused request (no credit, a bad key) arrives as a "success" whose text is the error.
            if (message.is_error) throw new Error(`${mode.name} → ${"result" in message ? message.result.replaceAll(token, "[the credential]").slice(0, 300) : message.subtype}`);
            if (message.subtype === "success") {
              progress(`${mode.name}: done`);
              return {
                text: message.result.trim(),
                raw: message,
                tokens: message.usage,
                costUsd: message.total_cost_usd,
              };
            }
            throw new Error(`${mode.name} → result: ${message.subtype}`);
          }
        }
        throw new Error(`${mode.name} → stream ended without a result message`);
      };

      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          stop();
          reject(new Error(`${mode.name} run timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      });
      try {
        return await Promise.race([consume(), timeout]);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export function createClaudeAgentSdkProvider(ctx: SdkProviderContext = {}): AgentWorkerProvider {
  return createSdkProvider(OAUTH, ctx);
}

export function createClaudeAgentSdkApiKeyProvider(ctx: SdkProviderContext = {}): AgentWorkerProvider {
  return createSdkProvider(API_KEY, ctx);
}

/** Default instances: env falls back to process.env (laptop CLI convenience). */
export const claudeAgentSdkProvider = createClaudeAgentSdkProvider();
export const claudeAgentSdkApiKeyProvider = createClaudeAgentSdkApiKeyProvider();
