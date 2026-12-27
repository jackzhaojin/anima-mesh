import { readFileSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import type { AgentWorkerProvider, Effort } from "../../src/providers/types.js";
import { person, type PersonId } from "./world.js";

/**
 * The simulated people. A person never touches a brain directly: in each
 * turn they see a situation, choose one of the actions it offers, and the
 * run carries the action out (asking their agent, contributing a draft,
 * signing, answering in their own words, sending).
 */

export interface Situation {
  /** Stable id of the decision point, e.g. "claims.draft"; scripts key on it. */
  key: string;
  who: PersonId;
  /** Everything the person sees, as they would see it. */
  text: string;
  /** The actions open to them: name -> what it does. */
  actions: Record<string, string>;
  /** Which agent an ask made here goes to: the person's own, or the team's editor. */
  asks?: "own" | "editor";
}

export interface Decision {
  action: string;
  /** The words of the action: an ask to the agent, an answer, a note. */
  text?: string;
  /** Why, in the person's words (kept in the transcript). */
  why?: string;
  /** Set when the model gave no usable answer twice: the action is the harness's, and nobody decided it. */
  unusable?: true;
}

export interface Player {
  readonly kind: "scripted" | "model";
  decide(s: Situation): Promise<Decision>;
}

const PERSONAS = JSON.parse(
  readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../data/personas.json"), "utf8"),
) as Record<PersonId, { card: string; private: string }>;

export class ScriptedPlayer implements Player {
  readonly kind = "scripted" as const;
  constructor(private readonly script: (s: Situation) => Decision) {}
  async decide(s: Situation): Promise<Decision> {
    return this.script(s);
  }
}

/** The actions that change nothing, safest first: what a person who gave no usable answer is taken to have done. Never a yes. */
const SAFE = ["pass", "refuse", "hold", "leave", "as_is"];

/** An action whose description says what its words are cannot be taken without them. */
const needsWords = (what: string | undefined): boolean => /"text" (?:is|says)\b/.test(what ?? "");

/** Pull the JSON object out of a model's answer: bare, or in a fenced block. Its text may hold fences of its own. */
export function parseDecision(text: string, actions: Record<string, string>): Decision | string {
  let o: Record<string, unknown> | undefined;
  for (const candidate of [text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1), /```(?:json)?\s*([\s\S]*?)```/.exec(text)?.[1] ?? ""]) {
    try {
      const x: unknown = JSON.parse(candidate);
      if (typeof x === "object" && x !== null && !Array.isArray(x)) {
        o = x as Record<string, unknown>;
        break;
      }
    } catch {
      // the other way of finding it may still work
    }
  }
  if (!o) return "the answer was not one JSON object";
  if (typeof o.action !== "string" || !Object.hasOwn(actions, o.action)) return `"action" must be one of: ${Object.keys(actions).join(", ")}`;
  if (needsWords(actions[o.action]) && !(typeof o.text === "string" && o.text.trim())) return `"${o.action}" needs its "text" (${actions[o.action]})`;
  return {
    action: o.action,
    ...(typeof o.text === "string" && o.text.trim() ? { text: o.text.trim() } : {}),
    ...(typeof o.why === "string" ? { why: o.why.trim() } : {}),
  };
}

export class ModelPlayer implements Player {
  readonly kind = "model" as const;
  constructor(
    private readonly who: PersonId,
    private readonly provider: AgentWorkerProvider,
    private readonly model: string,
    private readonly effort: Effort,
    private readonly today: () => string,
  ) {}

  prompt(s: Situation): string {
    const p = person(this.who);
    const persona = PERSONAS[this.who];
    return [
      `# You are ${p.name}`,
      "",
      persona.card,
      "",
      persona.private,
      "",
      "## The work",
      "",
      "Fernhill Web Studio is answering Larkmoor's request for proposals (RFP 2026-14) to rebuild its website; proposals are due 2026-10-30.",
      "Three of you work on it together in a shared team brain: Priya Nair (sales lead, owner), Tomas Reyes (technical architect) and Nora Bell (account lead).",
      `Each of you has your own brain and your own agent. Your part is ${p.part}. Your claims file is ${p.claimsFile}.`,
      "Your agent drafts; you decide. Nothing reaches the team brain unless you contribute it, and the team brain only accepts what rests on records you share with the team.",
      "The team's rule, in order: each of us contributes a claims file from what we hold, under our own name; another member's agent reviews it in the team brain; the owner answers the review; each owner signs their own claims; then the proposal is written only from the claims. Contributing is not signing: a contributed file can still be reviewed and changed.",
      "",
      `Today is ${this.today()}.`,
      "",
      "## What is in front of you now",
      "",
      s.text,
      "",
      "## What you can do",
      "",
      ...Object.entries(s.actions).map(([name, what]) => `- \`${name}\`: ${what}`),
      "",
      "Act as yourself: decide as this person would, in their words. Asks to your agent should be specific: what to write, from which of your records, for which part of the request.",
      "Answer with ONE JSON object and nothing else:",
      '{"action": "<one of the actions above>", "text": "<the words of the action, when it has any>", "why": "<one sentence, your reason>"}',
    ].join("\n");
  }

  async decide(s: Situation): Promise<Decision> {
    let prompt = this.prompt(s);
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await this.provider.run({ prompt, cwd: "/", model: this.model, effort: this.effort });
      const parsed = parseDecision(result.text, s.actions);
      if (typeof parsed !== "string") return parsed;
      prompt = `${this.prompt(s)}\n\nYour last answer could not be used: ${parsed}. Answer again with one JSON object only.`;
    }
    const fallback = SAFE.find((a) => Object.hasOwn(s.actions, a));
    if (!fallback) throw new Error(`${s.key} offers no way to do nothing, and ${this.who} gave no usable answer`);
    return { action: fallback, unusable: true, why: "(no usable answer from the model twice: nothing was decided)" };
  }
}
