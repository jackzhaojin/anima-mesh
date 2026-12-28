import { createClaudeAgentSdkApiKeyProvider, createClaudeAgentSdkProvider } from "../../src/providers/claude-agent-sdk.js";
import { providerCapabilities, resolveProvider } from "../../src/providers/index.js";
import { malformedCredential } from "../../src/instance/env-core.js";
import type { AgentWorkerProvider } from "../../src/providers/types.js";

type Env = Record<string, string | undefined>;

/**
 * The ways a run can reach a model. As everywhere in the engine, the name
 * says who pays: a Claude plan's usage limits, or API credits. The first two
 * are one path, the Agent SDK, with one credential or the other.
 */
export const HARNESSES = {
  "claude-agent-sdk": { credential: "CLAUDE_CODE_OAUTH_TOKEN", paidFrom: "plan" },
  "claude-agent-sdk-api-key": { credential: "ANTHROPIC_API_KEY", paidFrom: "credits" },
  "anthropic-api": { credential: "CLAUDE_CODE_OAUTH_TOKEN", paidFrom: "plan" },
  "anthropic-api-key": { credential: "ANTHROPIC_API_KEY", paidFrom: "credits" },
} as const;

export const PAID_FROM = { plan: "the plan's usage limits", credits: "API credits" } as const;

const known = (harness: string): harness is keyof typeof HARNESSES => Object.hasOwn(HARNESSES, harness);

/** Who pays for a run on this harness; nothing for one that is not in the table (a scripted run, a test's fake). */
export const paidFrom = (harness: string | undefined): keyof typeof PAID_FROM | undefined =>
  harness !== undefined && known(harness) ? HARNESSES[harness].paidFrom : undefined;

/** The Agent SDK harnesses there is a credential for, the subscription first. */
export const readyHarnesses = (env: Env): string[] =>
  (["claude-agent-sdk", "claude-agent-sdk-api-key"] as const).filter((h) => env[HARNESSES[h].credential]);

/**
 * The harness of a run: the one asked for, if its credential is there, else
 * the first that is ready. A credential of the other kind never stands in:
 * that would move the run to the other bill.
 */
export function chooseHarness(env: Env, asked?: string | true): string {
  if (asked === undefined) {
    const [first] = readyHarnesses(env);
    if (first) return chooseHarness(env, first);
    throw new Error(
      `real models need a login, in the environment or in .env: CLAUDE_CODE_OAUTH_TOKEN (from \`claude setup-token\`, paid from ${PAID_FROM.plan}) or ANTHROPIC_API_KEY (paid from ${PAID_FROM.credits})`,
    );
  }
  if (asked === true || !known(asked)) throw new Error(`--harness is one of ${Object.keys(HARNESSES).join(", ")}, not ${String(asked)}`);
  const { credential } = HARNESSES[asked];
  if (malformedCredential(env[credential] ?? "")) throw new Error(`${credential} holds a line break or a character no credential has; copy it again, on one line`);
  if (!env[credential]) throw new Error(`--harness ${asked} needs ${credential}, in the environment or in .env (paid from ${PAID_FROM[HARNESSES[asked].paidFrom]})`);
  return asked;
}

const onCalendar = (p: AgentWorkerProvider, today?: () => string): AgentWorkerProvider =>
  today
    ? { ...p, run: (opts) => p.run({ ...opts, prompt: `${opts.prompt}\n\nToday is ${today()}. Any other date you were given as today's is wrong: do not use it or mention it.` }) }
    : p;

/**
 * The provider every person, agent and judge of a run goes through. Four
 * brains sit side by side in the run folder, each with a private record, so
 * nobody in a run may open a file: what they know is what they were shown.
 * `today` is the run's own calendar: the Agent SDK tells a model the real day,
 * and the last word on it has to be the run's.
 */
export function modelProvider(harness: string, env: Env, today?: () => string): AgentWorkerProvider {
  const sdk = { env, tools: "none", extraUsage: "refuse" } as const;
  const provider =
    harness === "claude-agent-sdk"
      ? onCalendar(createClaudeAgentSdkProvider(sdk), today)
      : harness === "claude-agent-sdk-api-key"
        ? onCalendar(createClaudeAgentSdkApiKeyProvider(sdk), today)
        : resolveProvider(harness, { env });
  if (providerCapabilities(provider).fileReads) {
    throw new Error(`${harness} lets a model open files, and could read another member's private record (use ${Object.keys(HARNESSES).join(", ")})`);
  }
  return provider;
}
