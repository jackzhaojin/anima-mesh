import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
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
    vi.stubEnv("ANTHROPIC_BASE_URL", "https://elsewhere.example");
    vi.stubEnv("ANTHROPIC_CUSTOM_HEADERS", "x-api-key: another");
    queryMock.mockImplementation(() => streamOf(resultMessage()));
    const bare = createClaudeAgentSdkProvider({ env: ENV, tools: "none" });
    await bare.run({ prompt: "p", cwd: "/", webSearchMaxUses: 3, effort: "medium" });
    const { options } = queryMock.mock.calls[0]![0];
    expect(options.tools).toEqual([]);
    expect(options.allowedTools).toEqual([]);
    expect(options.persistSession).toBe(false);
    expect(options.env.CLAUDE_CODE_DISABLE_AUTO_MEMORY).toBe("1");
    expect(options.env.DISABLE_PROMPT_CACHING).toBe("1"); // one call a session: nothing would ever read the cache
    // An empty config folder: the usual one gives the model the signed-in user's e-mail address.
    expect(readdirSync(options.env.CLAUDE_CONFIG_DIR)).toEqual([]);
    // One model call and no more: with no title the CLI may ask a second model for one, with the whole prompt.
    expect(options.title).toBeTruthy();
    // Nothing of a Claude Code session this run may have been started from, and nothing that sends the credential elsewhere.
    expect(Object.keys(options.env).filter((k) => /^(CLAUDE|ANTHROPIC)/.test(k)).sort()).toEqual([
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
    expect(before.env.ANTHROPIC_BASE_URL).toBe("https://elsewhere.example");
    for (const k of ["tools", "persistSession", "effort", "title"]) expect(before, k).not.toHaveProperty(k);
    expect(before.env.CLAUDE_CONFIG_DIR).toBe(process.env.CLAUDE_CONFIG_DIR);
    expect(before.env.DISABLE_PROMPT_CACHING).toBe(process.env.DISABLE_PROMPT_CACHING);
    expect(plain.capabilities).toEqual({ fileReads: true, webSearch: true });
  });

  it("the multiplayer harness goes through it with no tools, and its own calendar has the last word", async () => {
    const { modelProvider } = await import("../test-harness/src/provider.js");
    const both = { CLAUDE_CODE_OAUTH_TOKEN: "the-token", ANTHROPIC_API_KEY: "the-key" };
    for (const [harness, source, credential] of [["claude-agent-sdk", "none", "CLAUDE_CODE_OAUTH_TOKEN"], ["claude-agent-sdk-api-key", "ANTHROPIC_API_KEY", "ANTHROPIC_API_KEY"]] as const) {
      queryMock.mockReset().mockImplementation(() => streamOf({ type: "system", subtype: "init", apiKeySource: source }, resultMessage()));
      await modelProvider(harness, both, () => "2026-10-22").run({ prompt: "the ask", cwd: "/" });
      const { prompt, options } = queryMock.mock.calls[0]![0];
      expect(options.tools).toEqual([]);
      expect(prompt).toMatch(/^the ask\n\nToday is 2026-10-22\. Any other date/);
      // Each on its own credential, and without the other.
      expect(Object.keys(both).filter((k) => options.env[k])).toEqual([credential]);
      expect(options.env[credential]).toBe(both[credential]);
    }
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

  it("the subscription mode refuses a run the SDK reports as on the API key, and not one that only has a stored login beside it", async () => {
    const provider = createClaudeAgentSdkProvider({ env: ENV });
    queryMock.mockReturnValue(streamOf(init("ANTHROPIC_API_KEY"), resultMessage()));
    await expect(provider.run({ prompt: "p", cwd: "/" })).rejects.toThrow("authenticated with 'ANTHROPIC_API_KEY', not the subscription token");
    // "none" is what a real token's run reports; the other is a Console login kept on the machine, while the token still pays.
    for (const source of ["none", "/login managed key"]) {
      queryMock.mockReturnValue(streamOf(init(source), resultMessage()));
      expect((await provider.run({ prompt: "p", cwd: "/" })).text, source).toBe("the brief");
    }
  });

  it("the harness stops when the plan goes on to paid extra usage; a brain on the same provider goes on", async () => {
    const limits = (isUsingOverage: boolean) => ({ type: "rate_limit_event", rate_limit_info: { status: "allowed", isUsingOverage } });
    const { modelProvider } = await import("../test-harness/src/provider.js");
    const harness = modelProvider("claude-agent-sdk", ENV);
    queryMock.mockReturnValue(streamOf(init("none"), limits(true), resultMessage()));
    await expect(harness.run({ prompt: "p", cwd: "/" })).rejects.toThrow(/paid extra usage: stopped/);
    queryMock.mockReturnValue(streamOf(init("none"), limits(false), resultMessage()));
    expect((await harness.run({ prompt: "p", cwd: "/" })).text).toBe("the brief");
    queryMock.mockReturnValue(streamOf(init("none"), limits(true), resultMessage()));
    expect((await createClaudeAgentSdkProvider({ env: ENV }).run({ prompt: "p", cwd: "/" })).text).toBe("the brief");
  });

  it("a credential no header can carry is refused before it is used, and no message holds it", async () => {
    const { chooseHarness } = await import("../test-harness/src/provider.js");
    for (const bad of ["sk-ant-oat01-first-half\nsecond-half", "\u201csk-ant-oat01-quoted\u201d"]) {
      const env = { CLAUDE_CODE_OAUTH_TOKEN: bad, ANTHROPIC_API_KEY: bad };
      const refuse = [
        () => createClaudeAgentSdkProvider({ env }).assertConfigured(),
        () => createClaudeAgentSdkApiKeyProvider({ env }).assertConfigured(),
        () => chooseHarness(env),
        () => chooseHarness(env, "anthropic-api-key"),
      ];
      for (const f of refuse) expect(f).toThrow(/^(?![\s\S]*sk-ant)[\s\S]*holds a line break or a character no credential has/);
      await expect(createClaudeAgentSdkProvider({ env }).run({ prompt: "p", cwd: "/" })).rejects.toThrow(/holds a line break/);
    }
    expect(queryMock).not.toHaveBeenCalled();
    // One at the end is how a file or a pipe leaves it, and harms nobody.
    expect(() => createClaudeAgentSdkProvider({ env: { CLAUDE_CODE_OAUTH_TOKEN: "sk-ant-oat01-fine\n" } }).assertConfigured()).not.toThrow();
    // And whatever an API error says back, the credential is not in the message.
    queryMock.mockReturnValue(streamOf(resultMessage({ is_error: true, result: "bad header: Bearer test-oauth-token-not-real" })));
    await expect(createClaudeAgentSdkProvider({ env: ENV }).run({ prompt: "p", cwd: "/" })).rejects.toThrow("bad header: Bearer [the credential]");
  });

  it("a plan limit reached in the middle of a multiplayer run ends it, and nobody is taken to have decided anything", async () => {
    const { Run } = await import("../test-harness/src/run.js");
    let calls = 0;
    const answer = '{"action": "ask_agent", "text": "Draft my claims file.", "why": "It is due."}';
    queryMock.mockImplementation(() => streamOf(init("none"), ++calls === 1 ? resultMessage({ result: answer }) : resultMessage({ is_error: true, result: "You've hit your weekly limit" })));
    const run = new Run({
      mode: "ai", label: "limit", runDir: mkdtempSync(path.join(tmpdir(), "mesh-limit-")), capUsd: 1, edges: true, maxRounds: 3,
      model: "claude-sonnet-5-6", effort: "medium", harness: "claude-agent-sdk", env: ENV,
    });
    const record = await run.play();
    expect(record.aborted).toMatch(/claude-agent-sdk → You've hit your weekly limit/);
    expect(record.contributions).toEqual([]);
    expect(record.transcript.filter((e) => e.kind === "decision")).toHaveLength(1);
    expect(calls).toBeLessThanOrEqual(3);

    // With all the people scripted only agents call a model, and theirs is a failure the run could walk past.
    calls = 1;
    const agentsOnly = new Run({
      mode: "ai", label: "limit2", runDir: mkdtempSync(path.join(tmpdir(), "mesh-limit2-")), capUsd: 1, edges: true, maxRounds: 3,
      model: "claude-sonnet-5-6", effort: "medium", harness: "claude-agent-sdk", env: ENV, scriptedPeople: ["priya", "tomas", "nora"],
    });
    expect((await agentsOnly.play()).aborted).toMatch(/You've hit your weekly limit/);
    expect(calls).toBeLessThanOrEqual(4);
  }, 60_000);

  it("the command line: which login a run and the page are on, said at the start and kept in what they save", async () => {
    const { main } = await import("../test-harness/src/cli.js");
    const said = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const both = { CLAUDE_CODE_OAUTH_TOKEN: "the-token", ANTHROPIC_API_KEY: "the-key" };
    const saved = (runsDir: string) => {
      const dir = path.join(runsDir, readdirSync(runsDir)[0]!);
      const start = JSON.parse(readFileSync(path.join(dir, "events.jsonl"), "utf8").split("\n")[0]!) as { data: { harness: string; paidFrom: string; capUsd: number } };
      expect(start.data.capUsd).toBe(10); // enough for a run whose people ask for more rewrites; one stopped at 6 has spent it all the same
      return { report: (JSON.parse(readFileSync(path.join(dir, "report.json"), "utf8")) as { harness: string }).harness, start: [start.data.harness, start.data.paidFrom] };
    };
    const limit = (source: string) => queryMock.mockReset().mockImplementation(() => streamOf(init(source), resultMessage({ is_error: true, result: "limit" })));
    try {
      for (const [args, harness, source, credential, pays, words] of [
        [[], "claude-agent-sdk", "none", "CLAUDE_CODE_OAUTH_TOKEN", "plan", "the plan's usage limits"],
        [["--harness", "claude-agent-sdk-api-key"], "claude-agent-sdk-api-key", "ANTHROPIC_API_KEY", "ANTHROPIC_API_KEY", "credits", "API credits"],
      ] as const) {
        limit(source);
        said.mockClear();
        const runsDir = mkdtempSync(path.join(tmpdir(), "mesh-cli-"));
        expect(await main(["run", "--mode", "ai", "--quiet", "--no-judge", ...args], { env: both, runsDir })).toBe(1);
        expect(said.mock.calls[0]![0]).toBe(`Real models: ${harness}, paid from ${words}`);
        expect(Object.keys(both).filter((k) => queryMock.mock.calls[0]![0].options.env[k])).toEqual([credential]);
        expect(saved(runsDir)).toEqual({ report: harness, start: [harness, pays] });
      }

      // The page's Go button, on the default.
      limit("none");
      said.mockClear();
      const runsDir = mkdtempSync(path.join(tmpdir(), "mesh-serve-"));
      let stop = (_: unknown): void => {};
      const served = main(["serve", "--port", "0"], { env: both, runsDir, until: new Promise((r) => (stop = r)) });
      await vi.waitFor(() => expect(said.mock.calls.join("\n")).toMatch(/Real models: claude-agent-sdk, paid from the plan's usage limits[\s\S]*localhost:\d+/));
      const port = /localhost:(\d+)/.exec(said.mock.calls.join("\n"))![1];
      expect((await fetch(`http://127.0.0.1:${port}/api/go?mode=ai`, { method: "POST" })).status).toBe(200);
      await vi.waitFor(() => expect(saved(runsDir)).toEqual({ report: "claude-agent-sdk", start: ["claude-agent-sdk", "plan"] }), { timeout: 20_000, interval: 200 });
      stop(undefined);
      expect(await served).toBe(0);

      // A choice nobody can read stops before there is a folder or a call.
      queryMock.mockReset();
      const none = path.join(tmpdir(), `mesh-none-${process.pid}`);
      await expect(main(["run", "--mode", "ai", "--harnes", "claude-agent-sdk-api-key"], { env: both, runsDir: none })).rejects.toThrow(/no option --harnes/);
      await expect(main(["run", "--mode", "ai", "--harness", "claude-agent-sdk"], { env: { ANTHROPIC_API_KEY: "k" }, runsDir: none })).rejects.toThrow(/needs CLAUDE_CODE_OAUTH_TOKEN/);
      expect(await main(["run", "--mode", "ai", "claude-agent-sdk-api-key"], { env: both, runsDir: none }).catch(() => "threw")).toBe(2);
      expect(existsSync(none)).toBe(false);
      expect(queryMock).not.toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
  }, 60_000);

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
