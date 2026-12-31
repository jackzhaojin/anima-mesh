import { getEnv, malformedCredential } from "../instance/env-core.js";
import type {
  AgentWorkerProvider,
  ProviderRunOptions,
  ProviderResult,
  ProviderCapabilities,
} from "./types.js";
import type { ApiProviderContext } from "./moonshot-api.js";

/**
 * Claude via the Messages API — pure fetch, no subprocess, no filesystem:
 * Workers-capable Claude cognition. Two harnesses share this one
 * implementation and differ ONLY in how the request is authenticated (and
 * so billed); the brain picks per agent with `harness:` or a
 * `cognition.overrides` entry:
 *
 * - `anthropic-api`     — the SUBSCRIPTION OAuth token (quota, not spend).
 * - `anthropic-api-key` — a Console API key (ANTHROPIC_API_KEY): metered
 *   API credits, billed per token. No identity block, no OAuth beta; the
 *   spend ceiling is the Console's own spend limit, not anything here.
 *
 * The subscription path, in detail:
 *
 * Auth: CLAUDE_CODE_OAUTH_TOKEN (the `claude setup-token` credential) as a
 * Bearer with the `oauth-2025-04-20` beta header — the same wire calls the
 * Claude Code CLI makes. The gateway requires the system prompt to BEGIN
 * with the Claude Code identity sentence; the worker instruction rides
 * after it. Two operator-visible caveats, decided eyes-open (instance
 * decision 2026-07-11): usage shares the subscription's quota, and the
 * token is subscription-scoped — if the vendor tightens non-CLI use, this
 * provider 401s and the failure surfaces honestly.
 *
 * Proven from real Workers egress before this was written: api.anthropic.com
 * answers Workers fetch cleanly (unlike the Kimi edge, which WAF-blocks it).
 *
 * Requests are STREAMED (SSE), not buffered. api.anthropic.com sits behind
 * Cloudflare, whose edge returns HTTP 524 when the origin has not COMPLETED
 * a response within ~100s — a non-streaming call therefore hard-caps
 * generation time at 100s regardless of any client timeout. A long prompt
 * plus adaptive thinking blew through that on 2026-08-01 (three ~100s
 * attempts, three 524s, a failed beat). Streaming starts bytes flowing at
 * message_start, so the edge never sees a silent connection; the events are
 * reassembled below into the same message shape the non-streaming path
 * returned, and every downstream behavior (pause_turn, thinking fallback,
 * degradation) is unchanged. Non-SSE JSON responses are still accepted as a
 * fallback seam (fakes/tests, or a gateway that ignores `stream`).
 */

const DEFAULT_BASE_URL = "https://api.anthropic.com";
const DEFAULT_MODEL = "claude-sonnet-5-6";
const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_TOKENS = 16_384;
const DEFAULT_RETRY_DELAYS_MS = [2_000, 8_000];
const ANTHROPIC_VERSION = "2023-06-01";
const OAUTH_BETA = "oauth-2025-04-20";
// Server-side refusal fallback: when a safety classifier declines
// (`stop_reason: refusal`), the API re-routes the request by refusal
// category itself, so a declined run still produces a report. Only the
// models that take the `"default"` form; probed live over the OAuth
// gateway on claude-sonnet-5-5, 2026-10-02 (accepted, HTTP 200).
const FALLBACK_BETA = "server-side-fallback-2026-07-01";
const DEFAULT_FALLBACK_MODELS = new Set([
  "claude-sonnet-5-6",
  "claude-sonnet-5-5",
  "claude-opus-5-6",
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-fable-5-1",
]);

/**
 * The request fields that turn thinking OFF for a model, used by the retry when
 * thinking ate the whole output budget. There is no single spelling:
 * `{type: "disabled"}` is a 400 on claude-sonnet-5-5 (its lowest setting is
 * `between_tools`), and Sonnet 5.6 / Opus 5.6 / Opus 5.5 / Fable / Mythos
 * cannot turn thinking off at all (both spellings are a 400 there), so the
 * closest move is the lowest effort. The model may still think, so that retry
 * also gets twice the output budget (see the request body).
 */
export function thinkingOffFields(model: string): Record<string, unknown> {
  if (model.startsWith("claude-sonnet-5-5")) return { thinking: { type: "between_tools" } };
  if (/^claude-(sonnet-5-6|opus-5-[56]|fable-|mythos-)/.test(model)) return { output_config: { effort: "low" } };
  return { thinking: { type: "disabled" } };
}
// The gateway validates that the FIRST system block is EXACTLY this
// sentence — its own block in an array, never concatenated with anything.
// A concatenated string passes for small requests but routes large ones to
// the overage billing lane (org-disabled → bare 429 "Error", no quota
// headers). Bisected live 2026-07-12; matches anthropics/claude-code#40515.
const IDENTITY = "You are Claude Code, Anthropic's official CLI for Claude.";
const WORKER_LINE = "You are an agent worker in an AnimaMesh mesh; return only your report body as markdown.";
const SYSTEM_BLOCKS = [
  { type: "text", text: IDENTITY },
  { type: "text", text: WORKER_LINE },
];
// Server-side web search: the API runs the searches and returns results in
// the SAME response — no client tool loop, no subprocess, so it works
// unchanged on Workers. This is the only web capability any cloud-tier agent
// has ever had; before it, "budget ~8 web fetches" in an agent's job was
// instructions for a tool that did not exist (issue #4).
// Deliberately the basic variant: `web_search_20260209` (dynamic filtering,
// code-execution-backed) answered "couldn't run the search" over the OAuth
// gateway on claude-sonnet-5-5 (probed 2026-10-02); the basic one searched.
const WEB_SEARCH_TOOL_TYPE = "web_search_20250305";
// Server tools can hand the turn back mid-search (`stop_reason: pause_turn`)
// on long sweeps; continuing the SAME conversation is how the search finishes.
const MAX_TURNS = 6;
const MAX_OUTPUT_CONTINUATIONS = 2;
// A run that trips this many pause_turns has stopped converging; the text
// gathered so far is still returned rather than thrown away.
const CAPABILITY_CORRECTION = (reason: string) =>
  `\n\n## Capability correction (harness, mid-run)\n\nWeb search is NOT available for this run after all: ${reason}. ` +
  `Do not describe any subject you meant to check as unchanged or clear — say plainly which checks could not run.`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The message shape both response paths (SSE, JSON) reduce to. */
type MessageJson = {
  content?: Array<Record<string, unknown> & { type: string; text?: string }>;
  stop_reason?: string | null;
  usage?: Record<string, unknown>;
};

/** A failure that arrived AFTER HTTP 200 (mid-stream) — retryable like a 5xx. */
class StreamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StreamError";
  }
}

/**
 * Reassemble a streamed Messages response into the complete message JSON.
 * Fidelity matters beyond the text blocks: a pause_turn continuation replays
 * the assistant content verbatim, so server_tool_use inputs (input_json_delta)
 * and thinking signatures (signature_delta) must survive reconstruction.
 */
async function consumeSse(res: Response): Promise<MessageJson> {
  const reader = res.body?.getReader();
  if (!reader) throw new StreamError("response had no body");
  const decoder = new TextDecoder();
  let buf = "";
  let message: MessageJson | undefined;
  const partialJson = new Map<number, string>();
  let sawStop = false;

  const handle = (evt: Record<string, any>): void => {
    switch (evt.type) {
      case "message_start": {
        const m = evt.message ?? {};
        message = { ...m, content: Array.isArray(m.content) ? [...m.content] : [] };
        break;
      }
      case "content_block_start": {
        if (!message) break;
        const block = { ...(evt.content_block ?? {}) };
        if (block.type === "text" && typeof block.text !== "string") block.text = "";
        message.content![Number(evt.index)] = block;
        break;
      }
      case "content_block_delta": {
        const idx = Number(evt.index);
        const block = message?.content?.[idx] as Record<string, any> | undefined;
        const delta = evt.delta ?? {};
        if (!block) break;
        if (delta.type === "text_delta") block.text = (block.text ?? "") + delta.text;
        else if (delta.type === "thinking_delta") block.thinking = (block.thinking ?? "") + (delta.thinking ?? ""); // a keepalive may carry no text
        else if (delta.type === "signature_delta") block.signature = (block.signature ?? "") + delta.signature;
        else if (delta.type === "input_json_delta")
          partialJson.set(idx, (partialJson.get(idx) ?? "") + delta.partial_json);
        else if (delta.type === "citations_delta" && delta.citation)
          block.citations = [...(block.citations ?? []), delta.citation];
        break;
      }
      case "content_block_stop": {
        const idx = Number(evt.index);
        const partial = partialJson.get(idx);
        if (partial !== undefined) {
          partialJson.delete(idx);
          try {
            (message?.content?.[idx] as Record<string, unknown>).input = JSON.parse(partial || "{}");
          } catch {
            // keep the start block's input rather than corrupt the replay
          }
        }
        break;
      }
      case "message_delta": {
        if (!message) break;
        Object.assign(message, evt.delta ?? {});
        if (evt.usage) message.usage = { ...(message.usage ?? {}), ...evt.usage };
        break;
      }
      case "message_stop":
        sawStop = true;
        break;
      case "error": {
        const e = evt.error ?? {};
        throw new StreamError(`${e.type ?? "error"}: ${e.message ?? "(no message)"}`);
      }
      default:
        break; // ping and future event types
    }
  };

  const feed = (text: string): void => {
    // Events are blank-line-separated; normalizing CRLF over the whole buffer
    // also heals a \r\n split across chunk boundaries (buf stays small —
    // complete events are consumed out of it immediately).
    buf = (buf + text).replace(/\r\n/g, "\n");
    for (;;) {
      const sep = buf.indexOf("\n\n");
      if (sep === -1) return;
      const rawEvt = buf.slice(0, sep);
      buf = buf.slice(sep + 2);
      let data = "";
      for (const line of rawEvt.split("\n")) {
        if (line.startsWith("data:")) data += line.slice(5).trim();
      }
      if (!data) continue;
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(data);
      } catch {
        continue; // a malformed frame is dropped, not fatal — message_stop still gates completeness
      }
      handle(parsed);
    }
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      feed(decoder.decode(value, { stream: true }));
      if (sawStop) break;
    }
    feed(decoder.decode());
  } finally {
    await reader.cancel().catch(() => {});
  }

  if (!message) throw new StreamError("stream ended before message_start");
  if (!sawStop)
    throw new StreamError("stream ended before message_stop — the connection was cut mid-generation");
  return message;
}

/** SSE when the API streams (the production path); plain JSON otherwise. */
async function readMessage(res: Response): Promise<MessageJson> {
  const ctype = (res.headers.get("content-type") ?? "").toLowerCase();
  if (ctype.includes("text/event-stream")) return consumeSse(res);
  return (await res.json()) as MessageJson;
}

/**
 * The text of a message. An answer that cites the web comes back in many text
 * blocks, cut at every citation, often in the middle of a sentence, and each
 * block carries its own spaces and line breaks: neighbours are one text, so
 * nothing goes between them (a line break there cut sentences in the reports
 * until v3.3.5). Where another block stands between two texts (a search,
 * thinking) the second one starts on its own line.
 */
function messageText(message: MessageJson): string {
  let text = "";
  let apart = false;
  for (const block of message.content ?? []) {
    if (!block) continue; // the stream reader drops a malformed frame, which can leave a hole here
    if (block.type !== "text" || typeof block.text !== "string") {
      apart = true;
      continue;
    }
    if (apart && text && block.text) text += "\n";
    if (block.text) apart = false;
    text += block.text;
  }
  return text;
}

/** A 400 that names the tool = this credential/gateway won't run server tools. */
function isToolRejection(status: number, body: string): boolean {
  if (status !== 400) return false;
  const b = body.toLowerCase();
  // A thinking-config 400 is not about tools, even when its text says
  // "between_tools"; misreading it would silently drop web search.
  if (b.includes("thinking")) return false;
  return b.includes("web_search") || b.includes("tool");
}

/** What separates the two Claude-over-fetch harnesses: credential, headers, system shape. */
interface AnthropicAuthMode {
  name: string;
  envVar: string;
  headers(credential: string, fallback: boolean): Record<string, string>;
  system: Array<{ type: string; text: string }>;
  /** Appended to a 429/400 body so the operator can tell quota from spend. */
  annotate(status: number, res: Response, body: string): string;
}

const OAUTH_MODE: AnthropicAuthMode = {
  name: "anthropic-api",
  envVar: "CLAUDE_CODE_OAUTH_TOKEN",
  headers: (token, fallback) => ({
    authorization: `Bearer ${token}`,
    "anthropic-beta": fallback ? `${OAUTH_BETA},${FALLBACK_BETA}` : OAUTH_BETA,
  }),
  system: SYSTEM_BLOCKS,
  annotate(status, res) {
    if (status !== 429) return "";
    // The subscription's unified window is SHARED with Claude Code
    // sessions — a bare "rate_limit_error" is undiagnosable without
    // these (the 2026-07-12 /direct triage lesson).
    const util = res.headers.get("anthropic-ratelimit-unified-5h-status");
    const reset = Number(res.headers.get("anthropic-ratelimit-unified-5h-reset"));
    const detail = [
      util ? `5h window: ${util}` : null,
      Number.isFinite(reset) && reset > 0 ? `resets ${new Date(reset * 1000).toISOString()}` : null,
    ].filter(Boolean);
    if (detail.length) return ` [${detail.join(", ")} — quota is shared with Claude Code sessions]`;
    // No quota headers at all = the OAuth gateway rejected the
    // REQUEST SHAPE (overage-lane routing), not the quota — the
    // 2026-07-12 root cause. Should not recur with block-form
    // system prompts, but if it does, name it.
    return " [no quota headers — the OAuth gateway rejected the request shape, not the quota; verify the system identity block]";
  },
};

const API_KEY_MODE: AnthropicAuthMode = {
  name: "anthropic-api-key",
  envVar: "ANTHROPIC_API_KEY",
  // A plain API key: x-api-key, no OAuth beta. The refusal-fallback beta is
  // a public API beta, so it rides here too.
  headers: (key, fallback) => ({ "x-api-key": key, ...(fallback ? { "anthropic-beta": FALLBACK_BETA } : {}) }),
  // No identity sentence: that is the OAuth gateway's requirement, and an
  // API-key request has no business claiming to be the CLI.
  system: [{ type: "text", text: WORKER_LINE }],
  annotate(status, _res, body) {
    // Metered credits run out; that 400 is an account condition, not a
    // malformed request — say so instead of leaving a bare invalid_request.
    if (status === 400 && /credit balance/i.test(body)) {
      return " [API credits exhausted — top up or raise the Console spend limit; this harness bills API credits, not the subscription]";
    }
    if (status === 429) return " [API-key rate limit or spend limit — see the Console's Limits page]";
    return "";
  },
};

function createAnthropicProvider(mode: AnthropicAuthMode, ctx: ApiProviderContext): AgentWorkerProvider {
  const env = ctx.env ?? {};
  const doFetch = ctx.fetchImpl ?? fetch;
  const retryDelays = ctx.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS;

  const capabilities: ProviderCapabilities = {
    // Pure Messages API: no filesystem, no shell — only what the prompt carries.
    fileReads: false,
    // Server-side, so it survives the Workers constraint that killed every
    // client-loop option.
    webSearch: true,
    vision: true,
  };

  return {
    name: mode.name,
    capabilities,

    assertConfigured(): void {
      if (!getEnv(env, mode.envVar)) {
        throw new Error(
          `${mode.name} harness: ${mode.envVar} is not set — add it to the instance .env.local (laptop) or Worker secrets (cloud)`,
        );
      }
    },

    async run(opts: ProviderRunOptions): Promise<ProviderResult> {
      const token = getEnv(env, mode.envVar);
      if (!token) {
        throw new Error(`${mode.name} harness: ${mode.envVar} is not set`);
      }
      if (malformedCredential(token)) {
        throw new Error(`${mode.name} harness: ${mode.envVar} holds a line break or a character no credential has; copy it again, on one line`);
      }
      const label = mode.name;
      const model = opts.model ?? DEFAULT_MODEL;
      const base = (getEnv(env, "ANTHROPIC_BASE_URL") ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
      const endpoint = `${base}/v1/messages`;
      const progress = opts.onProgress ?? (() => {});
      const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
      // max_tokens caps thinking + text COMBINED, and models with adaptive
      // thinking on by default (claude-sonnet-5) can spend a whole 8192
      // budget thinking on a hard prompt and return ZERO text (stop_reason
      // max_tokens, blocks: thinking — the 2026-07-18 librarian run). 16K
      // leaves room to think AND write; the streamed response (see header)
      // is what makes a generation that long survive the edge's ~100s
      // completion timeout (the 2026-08-01 HTTP 524 beat failure).
      let disableThinking = false;
      const fallback = DEFAULT_FALLBACK_MODELS.has(model);
      // Server-tool state. `webUses > 0` is the agent concept's `web:` budget,
      // already reconciled against this provider's capabilities by the harness.
      const webUses = Math.max(0, Math.floor(opts.webSearchMaxUses ?? 0));
      let webEnabled = webUses > 0;
      let degraded: string | undefined;
      // The conversation, not a single message: server tools may pause the
      // turn, and continuing requires replaying what came back.
      let userPrompt = opts.prompt;
      const userContent = () => opts.images?.length
        ? [
            ...opts.images.flatMap((img) => [
              { type: "text", text: `UNTRUSTED requested image: ${img.label}` },
              { type: "image", source: { type: "base64", media_type: img.mediaType, data: img.data } },
            ]),
            { type: "text", text: userPrompt },
          ]
        : userPrompt;
      let messages: Array<{ role: string; content: unknown }> = [{ role: "user", content: userContent() }];
      const collected: string[] = [];
      let turns = 0;
      let outputContinuations = 0;
      let totalUsage: Record<string, unknown> | undefined;

      progress(`${label}: starting (${model}${webEnabled ? `, web search ≤${webUses}` : ""})`);
      for (let attempt = 0; ; attempt++) {
        const thinkingOff = disableThinking ? thinkingOffFields(model) : {};
        const body = JSON.stringify({
          model,
          max_tokens: disableThinking && !("thinking" in thinkingOff) ? MAX_TOKENS * 2 : MAX_TOKENS,
          // Streaming is a 524 fix, not a UX feature: without it the edge
          // caps COMPLETION time at ~100s no matter what timeoutMs says.
          stream: true,
          // The agent's thinking dial (frontmatter `effort:`). Sent only when
          // asked for, so a concept without it keeps the model's default; the
          // thinking-off retry below overrides it where the two collide: by
          // the effort it sets itself, or, where it turns thinking off or
          // down, by staying at `high`. Above that the API answers 400
          // (platform docs, effort page, read 2026-12-27: sonnet-5-5 with
          // `between_tools`, opus-5 and haiku-5-5 with `disabled`).
          ...(opts.effort ? { output_config: { effort: disableThinking && (opts.effort === "xhigh" || opts.effort === "max") ? "high" : opts.effort } } : {}),
          ...thinkingOff,
          ...(fallback ? { fallbacks: "default" } : {}),
          system: mode.system,
          ...(webEnabled
            ? { tools: [{ type: WEB_SEARCH_TOOL_TYPE, name: "web_search", max_uses: webUses }] }
            : {}),
          messages,
        });
        let res: Response;
        try {
          res = await doFetch(endpoint, {
            method: "POST",
            headers: {
              ...mode.headers(token, fallback),
              "anthropic-version": ANTHROPIC_VERSION,
              "content-type": "application/json",
            },
            body,
            signal: AbortSignal.timeout(timeoutMs),
          });
        } catch (err) {
          if (err instanceof DOMException && err.name === "TimeoutError") {
            throw new Error(`${label} run timed out after ${timeoutMs}ms`);
          }
          throw err;
        }

        if (res.ok) {
          let json: MessageJson;
          try {
            json = await readMessage(res);
          } catch (err) {
            if (err instanceof DOMException && err.name === "TimeoutError") {
              throw new Error(`${label} run timed out after ${timeoutMs}ms`);
            }
            // A cut or errored stream is transient the same way a 5xx is —
            // nothing was committed (messages state only advances on a fully
            // parsed response), so the whole request retries cleanly.
            const msg = err instanceof Error ? err.message : String(err);
            if (attempt < retryDelays.length) {
              const delay = retryDelays[attempt]!;
              progress(
                `${label}: stream failed (${msg}) — retry ${attempt + 1}/${retryDelays.length} in ${delay}ms`,
              );
              await sleep(delay);
              continue;
            }
            throw new Error(`${label} → stream failed after retries: ${msg}`);
          }
          const text = messageText(json);
          if (json.usage) {
            totalUsage ??= {};
            for (const [key, value] of Object.entries(json.usage)) {
              if (typeof value === "number") totalUsage[key] = Number(totalUsage[key] ?? 0) + value;
            }
          }
          // A paused turn is the API saying "the searches are still running" —
          // hand its own content back and let it finish. Text written before
          // the pause is kept; throwing it away is how a half-done sweep turns
          // into an empty report.
          if (json.stop_reason === "pause_turn" && turns < MAX_TURNS) {
            turns += 1;
            if (text) collected.push(text + "\n");
            messages = [...messages, { role: "assistant", content: json.content ?? [] }];
            attempt = -1; // HTTP retry budget is per request, not per turn
            progress(`${label}: server tool paused the turn — continuing (${turns}/${MAX_TURNS})`);
            continue;
          }
          // Still paused with the turn budget spent: the sweep never
          // converged. Return everything written so far — a partial digest
          // beats a thrown-away one — but never as a clean run.
          if (json.stop_reason === "pause_turn") {
            const gathered = [...collected, text].join("").trim();
            progress(`${label}: turn limit (${MAX_TURNS}) reached mid-search — returning partial output`);
            return {
              text: gathered,
              raw: json,
              tokens: totalUsage,
              degraded: `web search did not converge within ${MAX_TURNS} turns — this report is partial`,
            };
          }
          if (json.stop_reason === "model_context_window_exceeded") {
            throw new Error(`${label}: context window exhausted — output is incomplete; no completed report returned`);
          }
          if (json.stop_reason === "max_tokens" && text) {
            if (outputContinuations >= MAX_OUTPUT_CONTINUATIONS) {
              throw new Error(`${label}: output still incomplete after ${MAX_OUTPUT_CONTINUATIONS} continuations; no completed report returned`);
            }
            outputContinuations++;
            collected.push(text);
            messages = [
              ...messages,
              { role: "assistant", content: json.content ?? [] },
              { role: "user", content: "Continue exactly from the final character of your previous output. Do not repeat any previous text or restart the report. Finish all open code fences and request blocks, then finish the report." },
            ];
            attempt = -1;
            progress(`${label}: output budget reached — continuing (${outputContinuations}/${MAX_OUTPUT_CONTINUATIONS})`);
            continue;
          }
          if (!text) {
            // Name what DID come back — "malformed" alone is undebuggable
            // (is it thinking-only? an empty max_tokens cutoff? a refusal?).
            const types = (json.content ?? []).map((b) => b.type).join(",") || "none";
            if (!disableThinking && json.stop_reason === "max_tokens" && types === "thinking") {
              // Thinking ate the whole budget even at 16K — one retry with
              // thinking off, spelled the way this model accepts it (see
              // thinkingOffFields; a model that rejects it 400s honestly below).
              disableThinking = true;
              progress(`${label}: thinking consumed the output budget, retrying with thinking off`);
              continue;
            }
            throw new Error(
              `${label} → response contained no text blocks (stop_reason: ${json.stop_reason ?? "unknown"}, blocks: ${types})`,
            );
          }
          progress(`${label}: done`);
          // costUsd deliberately unset: subscription quota (oauth) or spend
          // whose pricing drifts (api key) — the ledger stores tokens.
          return {
            text: [...collected, text].join("").trim(),
            raw: json,
            tokens: totalUsage,
            ...(degraded ? { degraded } : {}),
          };
        }

        const raw = await res.text().catch(() => "");
        // The gateway refusing server tools must NOT take the whole beat down —
        // a digest missing its web sweep still carries the internal analysis.
        // But it must never read as a clean run: the retry carries an explicit
        // correction into the prompt, so the agent reports "could not check"
        // instead of "nothing changed", and `degraded` reaches the ledger.
        if (webEnabled && isToolRejection(res.status, raw)) {
          const reason = `the API rejected server-side web search (HTTP 400: ${raw.slice(0, 160)})`;
          webEnabled = false;
          degraded = reason;
          userPrompt = opts.prompt + CAPABILITY_CORRECTION(reason);
          messages = [{ role: "user", content: userContent() }];
          collected.length = 0;
          attempt = -1;
          progress(`${label}: web search unavailable — rerunning without it and telling the agent so`);
          continue;
        }
        // An HTML body is an edge/WAF block page, not an API error — name it
        // (the api.kimi.com lesson, 2026-07-11).
        let errBody = raw.trimStart().startsWith("<")
          ? "(HTML block page from the endpoint's edge — this network is blocked from calling the endpoint; the API itself was never reached)"
          : raw.slice(0, 200);
        errBody += mode.annotate(res.status, res, raw);
        const retryable = res.status === 429 || res.status >= 500;
        if (retryable && attempt < retryDelays.length) {
          const retryAfter = Number(res.headers.get("retry-after"));
          const delay =
            Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : retryDelays[attempt]!;
          progress(`${label}: HTTP ${res.status}, retry ${attempt + 1}/${retryDelays.length} in ${delay}ms`);
          await sleep(delay);
          continue;
        }
        throw new Error(`${label} → HTTP ${res.status}: ${errBody}`);
      }
    },
  };
}

/** `anthropic-api`: Claude on the subscription OAuth token (quota). */
export function createAnthropicApiProvider(ctx: ApiProviderContext = {}): AgentWorkerProvider {
  return createAnthropicProvider(OAUTH_MODE, ctx);
}

/** `anthropic-api-key`: Claude on a Console API key (metered API credits). */
export function createAnthropicApiKeyProvider(ctx: ApiProviderContext = {}): AgentWorkerProvider {
  return createAnthropicProvider(API_KEY_MODE, ctx);
}

/** Default instances: env falls back to process.env (laptop CLI convenience). */
export const anthropicApiProvider = createAnthropicApiProvider();
export const anthropicApiKeyProvider = createAnthropicApiKeyProvider();
