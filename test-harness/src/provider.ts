import { createClaudeAgentSdkApiKeyProvider, createClaudeAgentSdkProvider } from "../../src/providers/claude-agent-sdk.js";
import { providerCapabilities, resolveProvider } from "../../src/providers/index.js";
import type { AgentWorkerProvider } from "../../src/providers/types.js";

type Env = Record<string, string | undefined>;

/** The harnesses a run can use, and what each one is paid from. */
export const HARNESSES = ["claude-agent-sdk", "claude-agent-sdk-api-key", "anthropic-api", "anthropic-api-key"] as const;

/** With no --harness: a subscription token goes through the Agent SDK; a Console key goes straight to the API. */
export function defaultHarness(env: Env): string {
  if (env.CLAUDE_CODE_OAUTH_TOKEN) return "claude-agent-sdk";
  if (env.ANTHROPIC_API_KEY) return "anthropic-api-key";
  return "claude-agent-sdk";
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
  const sdk = { env, tools: "none" } as const;
  const provider =
    harness === "claude-agent-sdk"
      ? onCalendar(createClaudeAgentSdkProvider(sdk), today)
      : harness === "claude-agent-sdk-api-key"
        ? onCalendar(createClaudeAgentSdkApiKeyProvider(sdk), today)
        : resolveProvider(harness, { env });
  if (providerCapabilities(provider).fileReads) {
    throw new Error(`${harness} lets a model open files, and could read another member's private record (use ${HARNESSES.join(", ")})`);
  }
  return provider;
}
