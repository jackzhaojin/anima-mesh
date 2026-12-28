import type { AgentWorkerProvider, ProviderResult, ProviderRunOptions } from "../../src/providers/types.js";

/** Dollars per million tokens (Claude API list prices, 2026-12). */
const PRICES: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  "claude-sonnet-5-6": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

export class SpendCapError extends Error {}

/** Whether a model's price is known. One that is not would count as free, and no cap would ever stop it. */
export const isPriced = (model: string): boolean => Object.hasOwn(PRICES, model);
export const pricedModels = (): string[] => Object.keys(PRICES);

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
  constructor(readonly capUsd: number) {
    if (!Number.isFinite(capUsd) || capUsd <= 0) throw new Error(`a spend cap is a number of dollars above 0, not ${String(capUsd)}`);
  }

  get usd(): number {
    return this.calls.reduce((a, c) => a + c.usd, 0);
  }

  record(who: string, model: string, tokens: unknown, ms: number): CallRecord {
    const t = (tokens ?? {}) as Record<string, number | undefined>;
    const p = PRICES[model];
    if (!p) throw new Error(`no price for ${model}: its spend cannot be counted (priced: ${pricedModels().join(", ")})`);
    const input = t.input_tokens ?? 0;
    const output = t.output_tokens ?? 0;
    const read = t.cache_read_input_tokens ?? 0;
    const write = t.cache_creation_input_tokens ?? 0;
    // The Agent SDK caches for an hour, which costs twice the input price to write; the listed price is for five minutes.
    const hour = (tokens as { cache_creation?: { ephemeral_1h_input_tokens?: number } } | undefined)?.cache_creation?.ephemeral_1h_input_tokens ?? 0;
    const usd = (input * p.input + output * p.output + read * p.cacheRead + (write - hour) * p.cacheWrite + hour * 2 * p.input) / 1e6;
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
        if (!isPriced(opts.model ?? "")) throw new Error(`no price for ${opts.model ?? "(no model)"}: its spend cannot be counted (priced: ${pricedModels().join(", ")})`);
        if (meter.usd >= meter.capUsd) throw new SpendCapError(`spend cap $${meter.capUsd.toFixed(2)} reached ($${meter.usd.toFixed(2)} spent)`);
        const t0 = Date.now();
        try {
          const result = await provider.run(opts);
          meter.record(who, opts.model ?? "", result.tokens, Date.now() - t0);
          return result;
        } catch (err) {
          // A call that failed says nothing of what it used. What was sent is counted, at about 4 characters a token.
          meter.record(`${who} (failed)`, opts.model ?? "", { input_tokens: Math.ceil(opts.prompt.length / 4) }, Date.now() - t0);
          throw err;
        }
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
