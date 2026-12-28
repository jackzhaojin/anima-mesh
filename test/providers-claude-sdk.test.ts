import { readdirSync } from "node:fs";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  createClaudeAgentSdkProvider,
  createClaudeAgentSdkApiKeyProvider,
  sdkChildEnv,
} from "../src/providers/claude-agent-sdk.js";

/**
 * The SDK is mocked at the module boundary — these tests must never spawn
 * the bundled CLI. run() imports it lazily, which vi.mock intercepts.
 */
const { queryMock } = vi.hoisted(() => ({ queryMock: vi.fn() }));
vi.mock("@anthropic-ai/claude-agent-sdk", () => ({ query: queryMock }));

function resultMessage(overrides: Record<string, unknown> = {}) {
  return {
    type: "result",
    subtype: "success",
    result: "  the brief  ",
    usage: { input_tokens: 100, output_tokens: 50 },
    total_cost_usd: 0.0123,
    ...overrides,
  };
}

/** query() returns an async iterable; the provider consumes it. */
function streamOf(...messages: unknown[]) {
  return (async function* () {
    for (const m of messages) yield m;
  })();
}

const ENV = { CLAUDE_CODE_OAUTH_TOKEN: "test-oauth-token-not-real" };

beforeEach(() => {
  queryMock.mockReset();
  // Hermetic: a real token in the shell env must not mask the negative tests.
  vi.stubEnv("CLAUDE_CODE_OAUTH_TOKEN", "");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("claude-agent-sdk provider", () => {
  it("calls query() with model, cwd, no settings bleed, and read-only tools", async () => {
    queryMock.mockReturnValue(streamOf({ type: "assistant" }, resultMessage()));
    const provider = createClaudeAgentSdkProvider({ env: ENV });

    await provider.run({ prompt: "the prompt", cwd: "/bundle/root", model: "sonnet" });

    expect(queryMock).toHaveBeenCalledTimes(1);
    const { prompt, options } = queryMock.mock.calls[0]![0];
    expect(prompt).toBe("the prompt");
    expect(options.model).toBe("sonnet");
    expect(options.cwd).toBe("/bundle/root");
    expect(options.settingSources).toEqual([]);
    expect(options.allowedTools).toEqual(["Read", "Grep", "Glob"]);
    expect(options.maxTurns).toBe(25);
  });

  it("never returns an API error as the report: the SDK calls it a success", async () => {
    queryMock.mockImplementation(() => streamOf(resultMessage({ is_error: true, result: "Credit balance is too low" })));
    const provider = createClaudeAgentSdkProvider({ env: ENV });
    await expect(provider.run({ prompt: "p", cwd: "/" })).rejects.toThrow(/claude-agent-sdk → Credit balance is too low/);
  });

  it("tools: none leaves the model the prompt and nothing else, even when a run budgets web searches", async () => {
    vi.stubEnv("CLAUDE_CODE_USER_EMAIL", "someone@example.com");
    vi.stubEnv("CLAUDE_CODE_ENTRYPOINT", "claude-desktop");
    queryMock.mockImplementation(() => streamOf(resultMessage()));
    const bare = createClaudeAgentSdkProvider({ env: ENV, tools: "none" });
    await bare.run({ prompt: "p", cwd: "/", webSearchMaxUses: 3, effort: "medium" });
    const { options } = queryMock.mock.calls[0]![0];
    expect(options.tools).toEqual([]);
    expect(options.allowedTools).toEqual([]);
    expect(options.persistSession).toBe(false);
    expect(options.env.CLAUDE_CODE_DISABLE_AUTO_MEMORY).toBe("1");
    // An empty config folder: the usual one gives the model the signed-in user's e-mail address.
    expect(readdirSync(options.env.CLAUDE_CONFIG_DIR)).toEqual([]);
    // Nothing of a Claude Code session this run may have been started from.
    expect(Object.keys(options.env).filter((k) => k.startsWith("CLAUDE")).sort()).toEqual([
      "CLAUDE_CODE_DISABLE_AUTO_MEMORY", "CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_CONFIG_DIR",
    ]);
    expect(options.env.PATH).toBe(process.env.PATH);
    expect(options.effort).toBe("medium");
    expect(bare.capabilities).toEqual({ fileReads: false, webSearch: false });
    // The default is as it was: read-only tools, the session saved, no effort sent unless asked for.
    const plain = createClaudeAgentSdkProvider({ env: ENV });
    await plain.run({ prompt: "p", cwd: "/" });
    const before = queryMock.mock.calls[1]![0].options;
    expect(before.allowedTools).toEqual(["Read", "Grep", "Glob"]);
    for (const k of ["tools", "persistSession", "effort"]) expect(before, k).not.toHaveProperty(k);
    expect(before.env.CLAUDE_CONFIG_DIR).toBe(process.env.CLAUDE_CONFIG_DIR);
    expect(plain.capabilities).toEqual({ fileReads: true, webSearch: true });
  });

  it("the multiplayer harness goes through it with no tools, and its own calendar has the last word", async () => {
    queryMock.mockImplementation(() => streamOf(resultMessage()));
    const { modelProvider } = await import("../test-harness/src/provider.js");
    await modelProvider("claude-agent-sdk", ENV, () => "2026-10-22").run({ prompt: "the ask", cwd: "/" });
    const { prompt, options } = queryMock.mock.calls[0]![0];
    expect(options.tools).toEqual([]);
    expect(prompt).toMatch(/^the ask\n\nToday is 2026-10-22\. Any other date/);
  });

  it("pins the ctx token into the subprocess env (SDK env replaces, not merges)", async () => {
    queryMock.mockReturnValue(streamOf(resultMessage()));
    const provider = createClaudeAgentSdkProvider({ env: ENV });

    await provider.run({ prompt: "p", cwd: "/" });

    const { options } = queryMock.mock.calls[0]![0];
    expect(options.env.CLAUDE_CODE_OAUTH_TOKEN).toBe("test-oauth-token-not-real");
    // process.env was spread in, not replaced wholesale (PATH survives).
    expect(options.env.PATH).toBe(process.env.PATH);
  });

  it("maps a success result to text/tokens/costUsd", async () => {
    queryMock.mockReturnValue(streamOf(resultMessage()));
    const provider = createClaudeAgentSdkProvider({ env: ENV });

    const result = await provider.run({ prompt: "p", cwd: "/" });

    expect(result.text).toBe("the brief");
    expect(result.tokens).toEqual({ input_tokens: 100, output_tokens: 50 });
    expect(result.costUsd).toBe(0.0123);
  });

  it("throws naming the subtype on an error result", async () => {
    queryMock.mockReturnValue(
      streamOf(resultMessage({ subtype: "error_max_turns", result: undefined })),
    );
    const provider = createClaudeAgentSdkProvider({ env: ENV });

    await expect(provider.run({ prompt: "p", cwd: "/" })).rejects.toThrow(/error_max_turns/);
  });

  it("throws if the stream ends without a result message", async () => {
    queryMock.mockReturnValue(streamOf({ type: "assistant" }));
    const provider = createClaudeAgentSdkProvider({ env: ENV });

    await expect(provider.run({ prompt: "p", cwd: "/" })).rejects.toThrow(/without a result/);
  });

  it("assertConfigured throws without CLAUDE_CODE_OAUTH_TOKEN", () => {
    const provider = createClaudeAgentSdkProvider({ env: {} });
    expect(() => provider.assertConfigured()).toThrow(/CLAUDE_CODE_OAUTH_TOKEN.*setup-token/);
  });

  it("assertConfigured passes with the token in the injected env", () => {
    const provider = createClaudeAgentSdkProvider({ env: ENV });
    expect(() => provider.assertConfigured()).not.toThrow();
  });

  it("times out when no result arrives in time", async () => {
    queryMock.mockReturnValue(
      (async function* () {
        await new Promise(() => {}); // never settles — the race must win
        yield resultMessage();
      })(),
    );
    const provider = createClaudeAgentSdkProvider({ env: ENV });

    await expect(provider.run({ prompt: "p", cwd: "/", timeoutMs: 30 })).rejects.toThrow(
      /timed out after 30ms/,
    );
  });
});

/**
 * Billing is the harness's choice, never the shell's: the bundled CLI
 * prefers ANTHROPIC_API_KEY over an OAuth token, so each mode strips the
 * other's credential, and the api-key mode verifies the SDK's own report.
 */
describe("claude-agent-sdk billing modes", () => {
  const KEY_ENV = { ANTHROPIC_API_KEY: "sk-ant-api03-test-not-real" };
  const init = (apiKeySource: string) => ({ type: "system", subtype: "init", apiKeySource, model: "claude-haiku-4-5" });

  it("the subscription mode strips a stray exported API key from the subprocess", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-api03-stray-shell-key");
    queryMock.mockReturnValue(streamOf(resultMessage()));
    await createClaudeAgentSdkProvider({ env: ENV }).run({ prompt: "p", cwd: "/" });
    const { options } = queryMock.mock.calls[0]![0];
    expect(options.env.CLAUDE_CODE_OAUTH_TOKEN).toBe("test-oauth-token-not-real");
    expect(options.env.ANTHROPIC_API_KEY).toBeUndefined();
  });

  it("the api-key mode passes only the key — an OAuth token in the shell never rides along", async () => {
    vi.stubEnv("CLAUDE_CODE_OAUTH_TOKEN", "shell-oauth-token");
    queryMock.mockReturnValue(streamOf(init("ANTHROPIC_API_KEY"), resultMessage()));
    const provider = createClaudeAgentSdkApiKeyProvider({ env: KEY_ENV });
    const result = await provider.run({ prompt: "p", cwd: "/" });
    const { options } = queryMock.mock.calls[0]![0];
    expect(options.env.ANTHROPIC_API_KEY).toBe("sk-ant-api03-test-not-real");
    expect(options.env.CLAUDE_CODE_OAUTH_TOKEN).toBeUndefined();
    expect(options.allowedTools).toEqual(["Read", "Grep", "Glob"]);
    expect(result.costUsd).toBe(0.0123);
    expect(provider.name).toBe("claude-agent-sdk-api-key");
  });

  it("refuses a run the SDK reports as billed to anything but the API key (the PoC's assertion)", async () => {
    queryMock.mockReturnValue(streamOf(init("none"), resultMessage()));
    const provider = createClaudeAgentSdkApiKeyProvider({ env: KEY_ENV });
    await expect(provider.run({ prompt: "p", cwd: "/" })).rejects.toThrow(/authenticated with 'none', not ANTHROPIC_API_KEY/);
  });

  it("assertConfigured names ANTHROPIC_API_KEY and the PoC", () => {
    expect(() => createClaudeAgentSdkApiKeyProvider({ env: {} }).assertConfigured()).toThrow(
      /ANTHROPIC_API_KEY.*claude-api-poc/,
    );
  });

  it("sdkChildEnv drops every competing credential and keeps the rest", () => {
    const env = sdkChildEnv("ANTHROPIC_API_KEY", "k", {
      PATH: "/bin",
      ANTHROPIC_AUTH_TOKEN: "bearer",
      CLAUDE_CODE_OAUTH_TOKEN: "oauth",
      ANTHROPIC_API_KEY: "old",
    });
    expect(env).toEqual({ PATH: "/bin", ANTHROPIC_API_KEY: "k" });
  });
});
