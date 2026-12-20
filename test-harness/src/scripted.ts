import { readFileSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { FakeProvider } from "../../src/providers/fake.js";
import type { AgentWorkerProvider } from "../../src/providers/types.js";
import { PURSUIT, SimClock, person, type PersonId } from "./world.js";

/**
 * The scripted agent: what an agent would draft, read from fixtures, so a
 * run needs no model. A scripted ask carries a tag, `[[script:<key>]]`; the
 * provider answers it with a reply and a draft-request block, exactly the
 * shape a model's answer takes, and the engine applies it the same way.
 */

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../data/scripted");
export const ACTOR = "fake/scripted";

export function tag(key: string): string {
  return `[[script:${key}]]`;
}

/** The day the claims were first drafted: a revision keeps its date and its ask (claims check K4, K9). */
const CLAIMS_DAY = "2026-10-22";

function fixture(name: string, clock: SimClock, date = clock.date()): string {
  return readFileSync(path.join(DATA, name), "utf8")
    .replaceAll("{{DATE}}", date)
    .replaceAll("{{NOW}}", clock.iso())
    .replaceAll("{{ACTOR}}", ACTOR);
}

/** What each owner's revision changes after the review (additions only: a rewrite keeps every claim). */
const REVISIONS: Partial<Record<PersonId, Array<[string, string]>>> = {
  nora: [["- Limits: what was reported to our desk.", "- Limits: what was reported to our desk, and the open list as of\n  2026-09-30; it changes every week."]],
  priya: [["- Limits: as of 2026-09-01.", "- Limits: as of 2026-09-01: free as the record stands then, not a\n  booking."]],
  tomas: [["- Limits: the order is Tomas's judgment, from two jobs built one way.", "- Limits: the order is Tomas's judgment, from two jobs built one way.\n  Nothing goes live on a Larkmoor site from 1 March to 31 May, so the\n  move is planned around that window."]],
};

export function scriptedDraft(key: string, clock: SimClock): { path: string; content: string } | null {
  const [kind, who] = key.split(":") as [string, PersonId | undefined];
  const pursuit = (file: string) => `team/${PURSUIT}/${file}`;
  switch (kind) {
    case "claims":
      return { path: pursuit(person(who!).claimsFile), content: fixture(`claims-${who}.md`, clock) };
    case "revise": {
      let content = fixture(`claims-${who}.md`, clock, CLAIMS_DAY);
      for (const [a, b] of REVISIONS[who!] ?? []) content = content.replace(a, b);
      return { path: pursuit(person(who!).claimsFile), content };
    }
    case "review": {
      const target = person(person(who!).reviews).claimsFile;
      return { path: pursuit(`${clock.date()}-review-of-${target}`), content: fixture(`review-${who}.md`, clock) };
    }
    case "proposal":
      return { path: pursuit("proposal.md"), content: fixture("proposal.md", clock) };
    case "edge":
      return { path: pursuit(`${who}.md`), content: fixture(`edge-${who}.md`, clock) };
    default:
      return null;
  }
}

/** The script key of an ask, when it carries one. */
export function keyOf(ask: string): string | undefined {
  return /\[\[script:([^\]]+)\]\]/.exec(ask)?.[1];
}

/**
 * A provider that answers scripted asks. It is told the key of the ask it
 * is answering (the prompt also holds earlier asks, from the brain's own
 * history, so the prompt cannot say which one is current). An ask with no
 * key gets a plain reply and no draft.
 */
export function scriptedAgentProvider(clock: SimClock, current: () => string | undefined): AgentWorkerProvider {
  return new FakeProvider(() => {
    const key = current();
    const draft = key ? scriptedDraft(key, clock) : null;
    if (!draft) return { text: "Nothing to draft for that.", tokens: { input_tokens: 0, output_tokens: 0 } };
    return {
      text: `Drafted ${draft.path}.\n\n\`\`\`draft-request\npath: ${draft.path}\n---\n${draft.content}\`\`\`\n`,
      tokens: { input_tokens: 0, output_tokens: 0 },
    };
  });
}
