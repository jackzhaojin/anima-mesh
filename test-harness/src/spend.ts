import type { AgentWorkerProvider, ProviderResult, ProviderRunOptions } from "../../src/providers/types.js";

/** Dollars per million tokens (Claude API list prices, 2026-11). */
const PRICES: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

export class SpendCapError extends Error {}

export interface CallRecord {
  who: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  usd: number;
  ms: number;
}

export class Meter {
  readonly calls: CallRecord[] = [];
  constructor(readonly capUsd: number) {}

  get usd(): number {
    return this.calls.reduce((a, c) => a + c.usd, 0);
  }

  record(who: string, model: string, tokens: unknown, ms: number): CallRecord {
    const t = (tokens ?? {}) as Record<string, number | undefined>;
    const p = PRICES[model];
    const input = t.input_tokens ?? 0;
    const output = t.output_tokens ?? 0;
    const read = t.cache_read_input_tokens ?? 0;
    const write = t.cache_creation_input_tokens ?? 0;
    const usd = p ? (input * p.input + output * p.output + read * p.cacheRead + write * p.cacheWrite) / 1e6 : 0;
    const rec = { who, model, inputTokens: input + read + write, outputTokens: output, usd, ms };
    this.calls.push(rec);
    return rec;
  }

  /** A provider that counts every call and refuses one once the cap is passed. */
  wrap(provider: AgentWorkerProvider, who: string): AgentWorkerProvider {
    const meter = this;
    return {
      name: provider.name,
      ...(provider.capabilities ? { capabilities: provider.capabilities } : {}),
      assertConfigured: () => provider.assertConfigured(),
      async run(opts: ProviderRunOptions): Promise<ProviderResult> {
        if (meter.usd >= meter.capUsd) throw new SpendCapError(`spend cap $${meter.capUsd.toFixed(2)} reached ($${meter.usd.toFixed(2)} spent)`);
        const t0 = Date.now();
        const result = await provider.run(opts);
        meter.record(who, opts.model ?? "", result.tokens, Date.now() - t0);
        return result;
      },
    };
  }

  byWho(): Record<string, { calls: number; usd: number; inputTokens: number; outputTokens: number }> {
    const out: Record<string, { calls: number; usd: number; inputTokens: number; outputTokens: number }> = {};
    for (const c of this.calls) {
      const o = (out[c.who] ??= { calls: 0, usd: 0, inputTokens: 0, outputTokens: 0 });
      o.calls++;
      o.usd += c.usd;
      o.inputTokens += c.inputTokens;
      o.outputTokens += c.outputTokens;
    }
    return out;
  }
}
