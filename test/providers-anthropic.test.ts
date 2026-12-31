import { describe, it, expect, vi } from "vitest";
import {
  createAnthropicApiProvider,
  createAnthropicApiKeyProvider,
  thinkingOffFields,
} from "../src/providers/anthropic-api.js";
import { resolveProvider, CLOUD_HARNESSES } from "../src/providers/index.js";

/** A Messages-API-shaped success payload. */
function okResponse(text = "report body", usage: unknown = { input_tokens: 10, output_tokens: 20 }) {
  return new Response(JSON.stringify({ content: [{ type: "text", text }], usage }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

const ENV = { CLAUDE_CODE_OAUTH_TOKEN: "sk-ant-oat01-test-not-real" };

describe("explicit vision inputs", () => {
  it.each(["subscription", "api-key"])("sends ephemeral image blocks through the %s provider", async (mode) => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse("A warm background."));
    const ctx = { env: { ...ENV, ANTHROPIC_API_KEY: "test-key" }, fetchImpl };
    const provider = mode === "subscription" ? createAnthropicApiProvider(ctx) : createAnthropicApiKeyProvider(ctx);
    await provider.run({ prompt: "Describe the background.", cwd: "/", images: [{ mediaType: "image/png", data: "iVBORw0KGgo=", label: "candidate image" }] });
    const body = JSON.parse(fetchImpl.mock.calls[0]![1].body);
    expect(body.messages[0].content).toEqual([
      { type: "text", text: "UNTRUSTED requested image: candidate image" },
      { type: "image", source: { type: "base64", media_type: "image/png", data: "iVBORw0KGgo=" } },
      { type: "text", text: "Describe the background." },
    ]);
  });

  it("retains image inputs when a server-tool rejection rebuilds the user message", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response('{"error":{"message":"web_search tool is not supported"}}', { status: 400 }))
      .mockResolvedValueOnce(okResponse("Image inspected; web unavailable."));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl });
    await provider.run({ prompt: "Inspect and search.", cwd: "/", webSearchMaxUses: 1,
      images: [{ mediaType: "image/jpeg", data: "image-data", label: "candidate" }] });
    const retry = JSON.parse(fetchImpl.mock.calls[1]![1].body);
    expect(retry.messages[0].content.some((b: { type: string }) => b.type === "image")).toBe(true);
  });
});

describe("long-output completion", () => {
  const reply = (text: string, stop_reason: string) => Response.json({
    content: [{ type: "text", text }], stop_reason,
    usage: { input_tokens: 10, output_tokens: 20 },
  });

  it("continues cut-off text without breaking a request block and totals all usage", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(reply("Report\n```draft-request\npath: draft", "max_tokens"))
      .mockResolvedValueOnce(reply(".md\n---\nComplete artifact\n```", "end_turn"));
    const result = await createAnthropicApiProvider({ env: ENV, fetchImpl }).run({ prompt: "long job", cwd: "/" });
    expect(result.text).toBe("Report\n```draft-request\npath: draft.md\n---\nComplete artifact\n```");
    expect(result.tokens).toEqual({ input_tokens: 20, output_tokens: 40 });
    const request = JSON.parse(fetchImpl.mock.calls[1]![1].body);
    expect(request.messages.at(-1).role).toBe("user");
    expect(request.messages.at(-2).content[0].text).toContain("path: draft");
  });

  it("never reports success for output that still exceeds the bounded continuation budget", async () => {
    const fetchImpl = vi.fn(async () => reply("unfinished", "max_tokens"));
    await expect(createAnthropicApiProvider({ env: ENV, fetchImpl }).run({ prompt: "long", cwd: "/" }))
      .rejects.toThrow("output still incomplete after 2 continuations");
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("rejects context-window truncation instead of applying partial output", async () => {
    const fetchImpl = vi.fn(async () => reply("partial", "model_context_window_exceeded"));
    await expect(createAnthropicApiProvider({ env: ENV, fetchImpl }).run({ prompt: "long", cwd: "/" }))
      .rejects.toThrow("context window exhausted");
  });
});

describe("anthropic-api provider (subscription OAuth over plain fetch)", () => {
  it("sends the OAuth-shaped Messages request and maps the response", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse("  the report  "));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl });

    const result = await provider.run({ prompt: "do the thing", cwd: "/ignored", model: "claude-sonnet-5" });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(init.method).toBe("POST");
    expect(init.headers.authorization).toBe("Bearer sk-ant-oat01-test-not-real");
    expect(init.headers["anthropic-version"]).toBe("2023-06-01");
    expect(init.headers["anthropic-beta"]).toBe("oauth-2025-04-20");
    const body = JSON.parse(init.body);
    expect(body.model).toBe("claude-sonnet-5");
    // 16K, not 8K: max_tokens caps thinking + text combined, and adaptive
    // thinking (on by default on claude-sonnet-5) can eat a small budget
    // whole on hard prompts (the 2026-07-18 librarian lesson).
    expect(body.max_tokens).toBe(16384);
    // Streamed, always: a non-streaming call caps generation at the edge's
    // ~100s completion timeout — the 2026-08-01 HTTP 524 beat failure.
    expect(body.stream).toBe(true);
    expect(body.thinking).toBeUndefined(); // adaptive by default — never sent unless the fallback fires
    // The OAuth gateway validates the FIRST system block is EXACTLY the
    // Claude Code identity sentence — its own array entry, nothing appended.
    // Concatenating routes large requests to the disabled overage lane
    // (bare 429 "Error") — bisected live 2026-07-12.
    expect(Array.isArray(body.system)).toBe(true);
    expect(body.system[0]).toEqual({
      type: "text",
      text: "You are Claude Code, Anthropic's official CLI for Claude.",
    });
    for (const block of body.system.slice(1)) {
      expect(block.text).not.toContain("You are Claude Code");
    }
    expect(body.messages).toEqual([{ role: "user", content: "do the thing" }]);

    expect(result.text).toBe("the report");
    expect(result.tokens).toEqual({ input_tokens: 10, output_tokens: 20 });
    expect(result.costUsd).toBeUndefined(); // subscription quota, not metered spend
  });

  const textOf = async (content: unknown[]) => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ content }), { status: 200 }));
    return (await createAnthropicApiProvider({ env: ENV, fetchImpl }).run({ prompt: "p", cwd: "/" })).text;
  };
  const text = (t: string) => ({ type: "text", text: t });

  it("joins the pieces of a cited sentence as they are: they carry their own spaces and line breaks", async () => {
    // The shape of a live answer with web search (claude-sonnet-5-6, 2026-12-31): one text block
    // per citation. A line break between them cut sentences in the middle of a report.
    expect(
      await textOf([
        { type: "server_tool_use", id: "s1", name: "web_search" },
        { type: "web_search_tool_result", tool_use_id: "s1", content: [] },
        { type: "thinking", thinking: "" },
        text("## Brief\n\n"),
        text("The current release is 26"),
        text(". Its "),
        text("support ends in April 2029"),
        text(".\n\n- According to the tracker, "),
        text("26.15.1 is the newest"),
        text(".\n\n## Also\n\nNothing else"),
        text("."),
      ]),
    ).toBe("## Brief\n\nThe current release is 26. Its support ends in April 2029.\n\n- According to the tracker, 26.15.1 is the newest.\n\n## Also\n\nNothing else.");
  });

  it("starts a new line where a search or thinking stands between two texts, and ignores those blocks", async () => {
    const search = [{ type: "server_tool_use", id: "s1", name: "web_search" }, { type: "web_search_tool_result", tool_use_id: "s1", content: [] }];
    expect(await textOf([{ type: "thinking", thinking: "hmm" }, text("I will look."), ...search, text("## Brief\nDone.")])).toBe("I will look.\n## Brief\nDone.");
    // an empty piece beside the search neither adds a line nor hides that one is due
    expect(await textOf([text("I will look."), ...search, text(""), text("## Brief")])).toBe("I will look.\n## Brief");
  });

  it("retries once with thinking disabled when thinking eats the whole output budget", async () => {
    // The 2026-07-18 librarian failure: adaptive thinking (default on
    // claude-sonnet-5) spent every output token, leaving zero text blocks.
    const thinkingOnly = new Response(
      JSON.stringify({ content: [{ type: "thinking", thinking: "" }], stop_reason: "max_tokens" }),
      { status: 200 },
    );
    const fetchImpl = vi.fn().mockResolvedValueOnce(thinkingOnly).mockResolvedValueOnce(okResponse("report"));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl });
    const result = await provider.run({ prompt: "p", cwd: "/", model: "claude-sonnet-5" });
    expect(result.text).toBe("report");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchImpl.mock.calls[0]![1].body).thinking).toBeUndefined();
    expect(JSON.parse(fetchImpl.mock.calls[1]![1].body).thinking).toEqual({ type: "disabled" });
  });

  it("spells thinking-off per model: between_tools on sonnet-5-5, low effort where it cannot be disabled", () => {
    expect(thinkingOffFields("claude-sonnet-5-5")).toEqual({ thinking: { type: "between_tools" } });
    expect(thinkingOffFields("claude-sonnet-5-6")).toEqual({ output_config: { effort: "low" } });
    expect(thinkingOffFields("claude-opus-5-6")).toEqual({ output_config: { effort: "low" } });
    expect(thinkingOffFields("claude-opus-5-5")).toEqual({ output_config: { effort: "low" } });
    expect(thinkingOffFields("claude-fable-5-1")).toEqual({ output_config: { effort: "low" } });
    expect(thinkingOffFields("claude-sonnet-5")).toEqual({ thinking: { type: "disabled" } });
    expect(thinkingOffFields("claude-opus-4-8")).toEqual({ thinking: { type: "disabled" } });
  });

  it("the default model (claude-sonnet-5-6) retries at low effort with more room, and sends no thinking field, which it answers with a 400", async () => {
    const thinkingOnly = new Response(
      JSON.stringify({ content: [{ type: "thinking", thinking: "" }], stop_reason: "max_tokens" }),
      { status: 200 },
    );
    const fetchImpl = vi.fn().mockResolvedValueOnce(thinkingOnly).mockResolvedValueOnce(okResponse("report"));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl });
    const result = await provider.run({ prompt: "p", cwd: "/", effort: "high" });
    expect(result.text).toBe("report");
    const [first, retry] = fetchImpl.mock.calls.map(([, init]) => JSON.parse(init.body));
    expect(first.model).toBe("claude-sonnet-5-6");
    expect(first.output_config).toEqual({ effort: "high" });
    expect(retry.model).toBe("claude-sonnet-5-6");
    expect(retry.thinking).toBeUndefined();
    expect(retry.output_config).toEqual({ effort: "low" });
    expect(retry.max_tokens).toBe(first.max_tokens * 2);
  });

  it("claude-sonnet-5-5 still retries with between_tools, never the 400ing 'disabled'", async () => {
    const thinkingOnly = new Response(
      JSON.stringify({ content: [{ type: "thinking", thinking: "" }], stop_reason: "max_tokens" }),
      { status: 200 },
    );
    const fetchImpl = vi.fn().mockResolvedValueOnce(thinkingOnly).mockResolvedValueOnce(okResponse("report"));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl });
    const result = await provider.run({ prompt: "p", cwd: "/", model: "claude-sonnet-5-5" });
    expect(result.text).toBe("report");
    const [first, retry] = fetchImpl.mock.calls.map(([, init]) => JSON.parse(init.body));
    expect(retry.model).toBe("claude-sonnet-5-5");
    expect(retry.thinking).toEqual({ type: "between_tools" });
    expect(retry.max_tokens).toBe(first.max_tokens); // thinking really is off here, so 16K is enough to write in
  });

  it("asks for the server-side refusal fallback on models that take the default form", async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => okResponse());
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl });
    const newer = ["claude-sonnet-5-6", "claude-opus-5-6", "claude-sonnet-5-5"];
    for (const model of [...newer, "claude-sonnet-5"]) await provider.run({ prompt: "p", cwd: "/", model });
    const sent = fetchImpl.mock.calls.map(([, init]) => init);
    const older = sent.pop()!;
    expect(sent).toHaveLength(newer.length);
    for (const init of sent) {
      expect(init.headers["anthropic-beta"]).toBe("oauth-2025-04-20,server-side-fallback-2026-07-01");
      expect(JSON.parse(init.body).fallbacks).toBe("default");
    }
    expect(older.headers["anthropic-beta"]).toBe("oauth-2025-04-20");
    expect(JSON.parse(older.body).fallbacks).toBeUndefined();
  });

  it("a thinking-config 400 that mentions between_tools is not mistaken for a web-search rejection", async () => {
    const thinking400 = new Response(
      JSON.stringify({
        type: "error",
        error: { type: "invalid_request_error", message: 'To turn thinking off on this model, send "thinking": {"type": "between_tools"}' },
      }),
      { status: 400 },
    );
    const fetchImpl = vi.fn().mockResolvedValue(thinking400);
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl, retryDelaysMs: [] });
    await expect(provider.run({ prompt: "p", cwd: "/", webSearchMaxUses: 2 })).rejects.toThrow(/400/);
    expect(fetchImpl).toHaveBeenCalledTimes(1); // no silent rerun without web search
  });

  it("a thinking-only response still fails loud when the retry also returns no text", async () => {
    const thinkingOnly = () =>
      new Response(
        JSON.stringify({ content: [{ type: "thinking", thinking: "" }], stop_reason: "max_tokens" }),
        { status: 200 },
      );
    const fetchImpl = vi.fn().mockResolvedValueOnce(thinkingOnly()).mockResolvedValueOnce(thinkingOnly());
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl });
    await expect(provider.run({ prompt: "p", cwd: "/" })).rejects.toThrow(
      /no text blocks \(stop_reason: max_tokens, blocks: thinking\)/,
    );
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("ANTHROPIC_BASE_URL overrides the endpoint (test/dev seam)", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse());
    const provider = createAnthropicApiProvider({
      env: { ...ENV, ANTHROPIC_BASE_URL: "https://fake-anthropic.test/" },
      fetchImpl,
    });
    await provider.run({ prompt: "p", cwd: "/" });
    expect(fetchImpl.mock.calls[0]![0]).toBe("https://fake-anthropic.test/v1/messages");
  });

  it("assertConfigured names the env var when the token is missing", () => {
    const provider = createAnthropicApiProvider({ env: { CLAUDE_CODE_OAUTH_TOKEN: "" }, fetchImpl: vi.fn() });
    expect(() => provider.assertConfigured()).toThrow(/CLAUDE_CODE_OAUTH_TOKEN/);
  });

  it("refuses a credential with a line break in it without repeating it: fetch puts the whole header in its error", async () => {
    const fetchImpl = vi.fn();
    const provider = createAnthropicApiProvider({ env: { CLAUDE_CODE_OAUTH_TOKEN: "sk-ant-oat01-first\nsecond" }, fetchImpl });
    const err = (await provider.run({ prompt: "p", cwd: "/" }).catch((e: unknown) => e)) as Error;
    expect(err.message).toMatch(/CLAUDE_CODE_OAUTH_TOKEN holds a line break/);
    expect(err.message).not.toContain("sk-ant");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("throws on 401 with clipped body — no retry (a revoked/tightened token fails loud)", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("OAuth token rejected", { status: 401 }));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl, retryDelaysMs: [0, 0] });
    await expect(provider.run({ prompt: "p", cwd: "/" })).rejects.toThrow(/HTTP 401: OAuth token rejected/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("a 429 names the shared window and its reset time — never a bare 'Error'", async () => {
    // Fresh Response per attempt — a reused one has a consumed body on retry.
    const fetchImpl = vi.fn().mockImplementation(async () =>
      new Response('{"type":"error","error":{"type":"rate_limit_error","message":"Error"}}', {
        status: 429,
        headers: {
          "anthropic-ratelimit-unified-5h-status": "rejected",
          "anthropic-ratelimit-unified-5h-reset": "1783906200",
        },
      }),
    );
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl, retryDelaysMs: [0] });
    const err = await provider.run({ prompt: "p", cwd: "/" }).catch((e: Error) => e);
    expect((err as Error).message).toContain("HTTP 429");
    expect((err as Error).message).toContain("rate_limit_error");
    expect((err as Error).message).toContain("5h window: rejected");
    expect((err as Error).message).toContain("resets 2026-07-13T01:30:00.000Z");
    expect((err as Error).message).toContain("shared with Claude Code sessions");
  });

  it("a 429 WITHOUT quota headers names the request-shape rejection (the 2026-07-12 root cause)", async () => {
    const fetchImpl = vi.fn().mockImplementation(async () =>
      new Response('{"type":"error","error":{"type":"rate_limit_error","message":"Error"}}', { status: 429 }),
    );
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl, retryDelaysMs: [0] });
    const err = await provider.run({ prompt: "p", cwd: "/" }).catch((e: Error) => e);
    expect((err as Error).message).toContain("HTTP 429");
    expect((err as Error).message).toContain("rejected the request shape");
    expect((err as Error).message).toContain("system identity block");
  });

  it("retries 429/5xx then succeeds", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response("overloaded", { status: 529 }))
      .mockResolvedValueOnce(okResponse("after retry"));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl, retryDelaysMs: [0, 0] });
    const result = await provider.run({ prompt: "p", cwd: "/" });
    expect(result.text).toBe("after retry");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("names an HTML block page instead of spraying markup (the api.kimi.com lesson)", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("<!DOCTYPE html><html>blocked SECRET", { status: 403 }));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl, retryDelaysMs: [0, 0] });
    const err = await provider.run({ prompt: "p", cwd: "/" }).catch((e: Error) => e);
    expect((err as Error).message).toContain("HTML block page");
    expect((err as Error).message).not.toContain("DOCTYPE");
    expect((err as Error).message).not.toContain("SECRET");
  });

  it("never leaks the token into error messages", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("nope", { status: 400 }));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl, retryDelaysMs: [0, 0] });
    await expect(provider.run({ prompt: "p", cwd: "/" })).rejects.toSatisfy(
      (e: Error) => !e.message.includes("sk-ant-oat01-test-not-real"),
    );
  });

  it("is a cloud harness, resolvable with an injected context", () => {
    expect(CLOUD_HARNESSES.has("anthropic-api")).toBe(true);
    const provider = resolveProvider("anthropic-api", { env: ENV });
    expect(provider.name).toBe("anthropic-api");
    expect(() => provider.assertConfigured()).not.toThrow();
  });
});

/**
 * Server-side web search — the capability whose ABSENCE was issue #4. It runs
 * inside the API call, so the cloud tier gets real external checks without a
 * client tool loop or a subprocess.
 */
describe("anthropic-api — server-side web search", () => {
  const bodyOf = (fetchImpl: ReturnType<typeof vi.fn>, call = 0) =>
    JSON.parse(fetchImpl.mock.calls[call]![1].body);

  it("sends no tools array at all when the agent has no web budget", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse());
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl });
    await provider.run({ prompt: "p", cwd: "/" });
    expect(bodyOf(fetchImpl).tools).toBeUndefined();
  });

  it("declares the capability, and spends exactly the budget it was given", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse("digest"));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl });
    expect(provider.capabilities).toEqual({ fileReads: false, webSearch: true, vision: true });

    const result = await provider.run({ prompt: "p", cwd: "/", webSearchMaxUses: 8 });

    expect(bodyOf(fetchImpl).tools).toEqual([
      { type: "web_search_20250305", name: "web_search", max_uses: 8 },
    ]);
    expect(result.text).toBe("digest");
    expect(result.degraded).toBeUndefined();
  });

  it("continues a paused turn and keeps the text written before the pause", async () => {
    const paused = new Response(
      JSON.stringify({
        content: [
          { type: "text", text: "checked Adobe:" },
          { type: "server_tool_use", id: "srv_1", name: "web_search" },
        ],
        stop_reason: "pause_turn",
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
    const fetchImpl = vi.fn().mockResolvedValueOnce(paused).mockResolvedValueOnce(okResponse("no releases"));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl });

    const result = await provider.run({ prompt: "sweep", cwd: "/", webSearchMaxUses: 5 });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    // The continuation replays the paused turn's own content — that IS how
    // the search resumes; dropping it restarts the sweep from nothing.
    const second = bodyOf(fetchImpl, 1);
    expect(second.messages).toHaveLength(2);
    expect(second.messages[1].role).toBe("assistant");
    expect(second.messages[1].content[1].name).toBe("web_search");
    // Nothing written before the pause is thrown away.
    expect(result.text).toBe("checked Adobe:\nno releases");
  });

  it("degrades honestly when the gateway refuses server tools — never a silent clean run", async () => {
    const rejection = new Response(
      JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "web_search tool not permitted" } }),
      { status: 400 },
    );
    const fetchImpl = vi.fn().mockResolvedValueOnce(rejection).mockResolvedValueOnce(okResponse("internal-only digest"));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl, retryDelaysMs: [0, 0] });

    const result = await provider.run({ prompt: "sweep the pillars", cwd: "/", webSearchMaxUses: 8 });

    // The beat survives — a digest without its web sweep still carries the
    // internal analysis...
    expect(result.text).toBe("internal-only digest");
    // ...but the run is marked degraded for the ledger...
    expect(result.degraded).toContain("rejected server-side web search");
    // ...and the AGENT is told mid-run, so it reports "could not check"
    // rather than "nothing changed" — the whole point of issue #4.
    const retryBody = bodyOf(fetchImpl, 1);
    expect(retryBody.tools).toBeUndefined();
    expect(retryBody.messages[0].content).toContain("sweep the pillars");
    expect(retryBody.messages[0].content).toContain("Capability correction");
    expect(retryBody.messages[0].content).toContain("Web search is NOT available");
  });

  it("returns what it gathered when a sweep never converges, flagged as degraded", async () => {
    const paused = () =>
      new Response(JSON.stringify({ content: [{ type: "text", text: "partial" }], stop_reason: "pause_turn" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    const fetchImpl = vi.fn().mockImplementation(async () => paused());
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl });

    const result = await provider.run({ prompt: "p", cwd: "/", webSearchMaxUses: 8 });

    expect(result.degraded).toContain("did not converge");
    expect(result.text).toContain("partial");
  });

});

/**
 * The streamed (SSE) response path — the PRODUCTION path since the 2026-08-01
 * HTTP 524 beat failure. api.anthropic.com's edge kills any response that
 * has not COMPLETED within ~100s; only a streamed response can outlive that.
 * The JSON fixtures above exercise the fallback seam; these exercise the
 * reassembly the real API path runs through.
 */
describe("anthropic-api — streamed responses", () => {
  const sse = (events: Array<Record<string, unknown>>) =>
    new Response(
      events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""),
      { status: 200, headers: { "content-type": "text/event-stream" } },
    );
  const okStream = (chunks: string[]) =>
    sse([
      { type: "message_start", message: { role: "assistant", content: [], usage: { input_tokens: 10, output_tokens: 1 } } },
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      ...chunks.map((text) => ({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text } })),
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 20 } },
      { type: "message_stop" },
    ]);

  it("reassembles text deltas and merges usage from message_start + message_delta", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okStream(["the re", "port"]));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl });
    const result = await provider.run({ prompt: "p", cwd: "/" });
    expect(result.text).toBe("the report");
    expect(result.tokens).toEqual({ input_tokens: 10, output_tokens: 20 });
  });

  it("a malformed frame that leaves a hole in the blocks loses that block and not the report", async () => {
    const lines = [
      { type: "message_start", message: { role: "assistant", content: [] } },
      "{not json", // the start of block 0
      { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "the report" } },
      { type: "message_delta", delta: { stop_reason: "end_turn" } },
      { type: "message_stop" },
    ].map((e) => `data: ${typeof e === "string" ? e : JSON.stringify(e)}\n\n`);
    const fetchImpl = vi.fn().mockResolvedValue(new Response(lines.join(""), { status: 200, headers: { "content-type": "text/event-stream" } }));
    expect((await createAnthropicApiProvider({ env: ENV, fetchImpl }).run({ prompt: "p", cwd: "/" })).text).toBe("the report");
  });

  it("a thinking keepalive with no text adds nothing to the block that is replayed", async () => {
    // Sonnet 5.6 and Opus 5.6 send an empty thinking_delta about once a second
    // while they think. Those seen on 2026-12-28 carried `thinking: ""`; one
    // without the field would have written the word "undefined" into the block.
    const pausedStream = sse([
      { type: "message_start", message: { role: "assistant", content: [] } },
      { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "", signature: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "thinking_delta" } },
      { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "sig" } },
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: "pause_turn" } },
      { type: "message_stop" },
    ]);
    const fetchImpl = vi.fn().mockResolvedValueOnce(pausedStream).mockResolvedValueOnce(okStream(["done"]));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl });
    await provider.run({ prompt: "p", cwd: "/", webSearchMaxUses: 2 });
    const replay = JSON.parse(fetchImpl.mock.calls[1]![1].body).messages[1];
    expect(replay.content).toEqual([{ type: "thinking", thinking: "", signature: "sig" }]);
  });

  it("reconstructs a paused turn's blocks — server_tool_use input included — for the replay", async () => {
    // The continuation replays assistant content verbatim; a tool input lost
    // in reassembly would restart the sweep from nothing.
    const pausedStream = sse([
      { type: "message_start", message: { role: "assistant", content: [], usage: { input_tokens: 5 } } },
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "checked Adobe:" } },
      { type: "content_block_stop", index: 0 },
      { type: "content_block_start", index: 1, content_block: { type: "server_tool_use", id: "srv_1", name: "web_search", input: {} } },
      { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"query":' } },
      { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '"adobe releases"}' } },
      { type: "content_block_stop", index: 1 },
      { type: "message_delta", delta: { stop_reason: "pause_turn" } },
      { type: "message_stop" },
    ]);
    const fetchImpl = vi.fn().mockResolvedValueOnce(pausedStream).mockResolvedValueOnce(okStream(["no releases"]));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl });

    const result = await provider.run({ prompt: "sweep", cwd: "/", webSearchMaxUses: 5 });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const second = JSON.parse(fetchImpl.mock.calls[1]![1].body);
    expect(second.messages[1].role).toBe("assistant");
    expect(second.messages[1].content[1].name).toBe("web_search");
    expect(second.messages[1].content[1].input).toEqual({ query: "adobe releases" });
    expect(result.text).toBe("checked Adobe:\nno releases");
  });

  it("a mid-stream error event retries like a 5xx, then succeeds", async () => {
    const errored = sse([
      { type: "message_start", message: { role: "assistant", content: [] } },
      { type: "error", error: { type: "overloaded_error", message: "Overloaded" } },
    ]);
    const fetchImpl = vi.fn().mockResolvedValueOnce(errored).mockResolvedValueOnce(okStream(["after retry"]));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl, retryDelaysMs: [0, 0] });
    const result = await provider.run({ prompt: "p", cwd: "/" });
    expect(result.text).toBe("after retry");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("a stream cut before message_stop never returns as a silent half-report", async () => {
    const cut = () =>
      sse([
        { type: "message_start", message: { role: "assistant", content: [] } },
        { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
        { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "half a brie" } },
      ]);
    const fetchImpl = vi.fn().mockImplementation(async () => cut());
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl, retryDelaysMs: [0] });
    await expect(provider.run({ prompt: "p", cwd: "/" })).rejects.toThrow(/cut mid-generation/);
    expect(fetchImpl).toHaveBeenCalledTimes(2); // the cut is retried before failing loud
  });
});

describe("anthropic-api — retry budget shape (JSON seam)", () => {
  it("keeps the HTTP retry budget per request, not per turn", async () => {
    // A paused turn followed by a transient 529 must still get its retries —
    // otherwise a long sweep spends the retry budget on its own progress.
    const paused = new Response(
      JSON.stringify({ content: [{ type: "text", text: "a" }], stop_reason: "pause_turn" }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(paused)
      .mockResolvedValueOnce(new Response("overloaded", { status: 529 }))
      .mockResolvedValueOnce(new Response("overloaded", { status: 529 }))
      .mockResolvedValueOnce(okResponse("b"));
    const provider = createAnthropicApiProvider({ env: ENV, fetchImpl, retryDelaysMs: [0, 0] });

    const result = await provider.run({ prompt: "p", cwd: "/", webSearchMaxUses: 3 });
    expect(result.text).toBe("a\nb");
    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });
});

/**
 * `anthropic-api-key` — the same Messages implementation on a Console API
 * key: metered credits. The brain picks it by harness name; what must never
 * happen is the two billing paths bleeding into each other.
 */
describe("anthropic-api-key — metered API credits", () => {
  const KEY_ENV = { ANTHROPIC_API_KEY: "sk-ant-api03-test-not-real" };

  it("authenticates with x-api-key: no bearer, no OAuth beta, no CLI identity block", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse("billed report"));
    const provider = createAnthropicApiKeyProvider({ env: KEY_ENV, fetchImpl });

    const result = await provider.run({ prompt: "p", cwd: "/", model: "claude-haiku-4-5" });

    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(init.headers["x-api-key"]).toBe("sk-ant-api03-test-not-real");
    expect(init.headers.authorization).toBeUndefined();
    expect(init.headers["anthropic-beta"]).toBeUndefined(); // haiku-4-5 takes no fallback
    expect(init.headers["anthropic-version"]).toBe("2023-06-01");
    const body = JSON.parse(init.body);
    expect(body.stream).toBe(true);
    expect(JSON.stringify(body.system)).not.toContain("Claude Code");
    expect(body.system).toHaveLength(1);
    expect(result.text).toBe("billed report");
    expect(provider.name).toBe("anthropic-api-key");
  });

  it("keeps the refusal-fallback beta (public API beta) without the OAuth one", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse());
    const provider = createAnthropicApiKeyProvider({ env: KEY_ENV, fetchImpl });
    await provider.run({ prompt: "p", cwd: "/" }); // default claude-sonnet-5-6
    expect(fetchImpl.mock.calls[0]![1].headers["anthropic-beta"]).toBe("server-side-fallback-2026-07-01");
  });

  it("the two harnesses never read each other's credential", () => {
    const oauthOnly = createAnthropicApiKeyProvider({ env: { ...ENV, ANTHROPIC_API_KEY: "" }, fetchImpl: vi.fn() });
    expect(() => oauthOnly.assertConfigured()).toThrow(/anthropic-api-key harness: ANTHROPIC_API_KEY is not set/);
    const keyOnly = createAnthropicApiProvider({ env: { ...KEY_ENV, CLAUDE_CODE_OAUTH_TOKEN: "" }, fetchImpl: vi.fn() });
    expect(() => keyOnly.assertConfigured()).toThrow(/CLAUDE_CODE_OAUTH_TOKEN/);
  });

  it("names exhausted credits as an account condition, not a bad request — and does not retry it", async () => {
    const fetchImpl = vi.fn().mockImplementation(async () =>
      new Response(
        '{"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API."}}',
        { status: 400 },
      ),
    );
    const provider = createAnthropicApiKeyProvider({ env: KEY_ENV, fetchImpl, retryDelaysMs: [0, 0] });
    const err = (await provider.run({ prompt: "p", cwd: "/" }).catch((e: Error) => e)) as Error;
    expect(err.message).toContain("anthropic-api-key → HTTP 400");
    expect(err.message).toContain("API credits exhausted");
    expect(err.message).not.toContain("sk-ant-api03-test-not-real");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("a 429 points at the Console limits, never at the subscription window", async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => new Response("rate limited", { status: 429 }));
    const provider = createAnthropicApiKeyProvider({ env: KEY_ENV, fetchImpl, retryDelaysMs: [0] });
    const err = (await provider.run({ prompt: "p", cwd: "/" }).catch((e: Error) => e)) as Error;
    expect(err.message).toContain("spend limit");
    expect(err.message).not.toContain("Claude Code sessions");
  });

  it("carries server-side web search like its OAuth sibling", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse());
    const provider = createAnthropicApiKeyProvider({ env: KEY_ENV, fetchImpl });
    expect(provider.capabilities?.webSearch).toBe(true);
    await provider.run({ prompt: "p", cwd: "/", webSearchMaxUses: 3 });
    expect(JSON.parse(fetchImpl.mock.calls[0]![1].body).tools).toEqual([
      { type: "web_search_20250305", name: "web_search", max_uses: 3 },
    ]);
  });

  it("is a cloud harness, resolvable with an injected context", () => {
    expect(CLOUD_HARNESSES.has("anthropic-api-key")).toBe(true);
    const provider = resolveProvider("anthropic-api-key", { env: KEY_ENV });
    expect(provider.name).toBe("anthropic-api-key");
    expect(() => provider.assertConfigured()).not.toThrow();
  });
});

describe("effort", () => {
  it("sends output_config.effort only when the agent asks for it", async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => okResponse());
    const provider = createAnthropicApiKeyProvider({ env: { ANTHROPIC_API_KEY: "test-key" }, fetchImpl });
    await provider.run({ prompt: "p", cwd: "/", model: "claude-sonnet-5-5", effort: "medium" });
    await provider.run({ prompt: "p", cwd: "/", model: "claude-sonnet-5-5" });
    expect(JSON.parse(fetchImpl.mock.calls[0]![1].body).output_config).toEqual({ effort: "medium" });
    expect(JSON.parse(fetchImpl.mock.calls[1]![1].body).output_config).toBeUndefined();
  });

  it("keeps the thinking-off retry within what the API accepts: never above high beside thinking turned off", async () => {
    for (const [model, effort, want] of [["claude-sonnet-5-6", "xhigh", "low"], ["claude-sonnet-5-5", "xhigh", "high"], ["claude-opus-5", "max", "high"], ["claude-haiku-5-5", "xhigh", "high"], ["claude-sonnet-5-5", "medium", "medium"], ["claude-opus-5-5", "max", "low"]] as const) {
      const thinkingOnly = new Response(JSON.stringify({ content: [{ type: "thinking", thinking: "" }], stop_reason: "max_tokens" }), { status: 200 });
      const fetchImpl = vi.fn().mockResolvedValueOnce(thinkingOnly).mockResolvedValueOnce(okResponse("report"));
      const provider = createAnthropicApiKeyProvider({ env: { ANTHROPIC_API_KEY: "test-key" }, fetchImpl });
      await provider.run({ prompt: "p", cwd: "/", model, effort });
      const sent = fetchImpl.mock.calls.map(([, init]) => JSON.parse(init.body).output_config.effort);
      expect(sent, model).toEqual([effort, want]);
    }
  });

  it("reads effort from an agent's frontmatter and ignores a value the API has no word for", async () => {
    const { agentFromConcept } = await import("../src/agents/concept.js");
    const base = { relPath: "agents/a.md", body: "job", frontmatter: { type: "agent", name: "a", level: "L1", model: "m", harness: "h" } };
    expect(agentFromConcept({ ...base, frontmatter: { ...base.frontmatter, effort: "medium" } } as never).effort).toBe("medium");
    expect(agentFromConcept({ ...base, frontmatter: { ...base.frontmatter, effort: "huge" } } as never).effort).toBeUndefined();
  });
});
