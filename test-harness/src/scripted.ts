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
/** The day the deck was first drafted. */
const DECK_DAY = "2026-10-27";

function fixture(name: string, clock: SimClock, date = clock.date()): string {
  return readFileSync(path.join(DATA, name), "utf8")
    .replaceAll("{{DATE}}", date)
    .replaceAll("{{NOW}}", clock.iso())
    .replaceAll("{{ACTOR}}", ACTOR);
}

/** What each owner's revision changes after the review (additions only: a rewrite keeps every claim). */
const REVISIONS: Partial<Record<PersonId, Array<[string, string]>>> = {
  priya: [
    ["- Limits: as of 2026-09-01.", "- Limits: as of 2026-09-01: free as the record stands then, not a\n  booking."],
    ["- Limits: it is the last day the request allows, with no slack.", "- Limits: it is the last day the request allows, with no slack, and six\n  of the seven rebuilds we have delivered ran later than\n  planned.[^delivered]"],
  ],
  tomas: [
    ["- Limits: the order is Tomas's judgment, from two jobs built one way.", "- Limits: the order is Tomas's judgment, from two jobs built one way.\n  Nothing goes live on a Larkmoor site from 1 March to 31 May, so the\n  move is planned around that window."],
    // The claim the review found missing: Nora's records, in Tomas's plan.
    ["[^launch]: Launch procedure", readFileSync(path.join(DATA, "claim-approval.md"), "utf8") + "[^launch]: Launch procedure"],
    ["  - { id: rule, resource:", `  - { id: update-2024, resource: /evidence/nora/larkmoor-2024-catalogue-update.md, x-animamesh-role: evidence, x-animamesh-as-of: 2024-10-18 }
  - { id: regional, resource: /evidence/nora/larkmoor-regional-sites.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-06 }
  - { id: review, resource: 2026-10-23-review-of-approach-claims.md, x-animamesh-role: guidance, x-animamesh-as-of: 2026-10-23 }
  - { id: rule, resource:`],
    ["[^rfp]: The request for proposals", "[^update-2024]: Larkmoor, 2024: the catalogue update\n[^regional]: Larkmoor's regional sites, as of 2026-10-06\n[^review]: Nora's agent's review, 2026-10-23\n[^rfp]: The request for proposals"],
  ],
};

/** What the editor's first deck says and no claim holds: the gate must refuse it. */
const INVENTED: [string, string] = ["the cost is ours. What it does", "the cost is ours. Clients like you save 40 percent in the first year. What it does"];

/** What the last check finds missing and Priya has answered: requirement 4.1, from a claim nobody had used. */
const ANSWERED: Array<[string, string]> = [
  ["x-animamesh-claims: [C1, C2, C3, C4, C5, C6]", "x-animamesh-claims: [C1, C2, C3, C4, C5, C6, C7]"],
  ["## The requirements\n\n", "## The requirements\n\n- 4.1, all of the content is moved: the price covers all 20,000 pages, the\n  regional sites included (Q8).[^experience] Of the pages our desk has\n  opened, one in eight was built by hand, outside any template\n  (C7),[^client] and those are moved by hand (A5).[^approach]\n"],
];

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
    case "proposal": {
      if ((who as string | undefined) !== "answered") return { path: pursuit("proposal.md"), content: fixture("proposal.md", clock) };
      let content = fixture("proposal.md", clock, DECK_DAY);
      for (const [a, b] of ANSWERED) content = content.replace(a, b);
      return { path: pursuit("proposal.md"), content };
    }
    case "refresh": {
      // One fact, in its claim, its source entry and its footnote.
      const content = fixture("claims-nora.md", clock, CLAIMS_DAY)
        .replace("23 requests are open.", "27 requests are open.")
        .replace("larkmoor-open-requests.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-30", "larkmoor-open-requests.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-28")
        .replace("[^open]: Larkmoor: what is open now, 2026-09-30", "[^open]: Larkmoor: what is open now, 2026-10-28");
      return { path: pursuit(person("nora").claimsFile), content };
    }
    case "deck": {
      const version = who as string | undefined;
      const deck = fixture("deck.md", clock, DECK_DAY);
      return { path: pursuit("deck.md"), content: version === "first" ? deck.replace(...INVENTED) : version === "refreshed" ? deck.replace('value: "23"', 'value: "27"') : deck };
    }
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
