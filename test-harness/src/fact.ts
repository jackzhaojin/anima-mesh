/**
 * The fact that changes after the claims are signed. Nora's desk brings
 * news; which news it is depends on what the claims rest on, because a
 * change nobody built on shows nothing. The run takes the first of these
 * whose record a claims file cites.
 */

export interface FactChange {
  /** Nora's record, by its file name. */
  file: string;
  /** What it is about, for a page or a report. */
  what: string;
  was: string;
  now: string;
  /** What Nora is told. */
  news: string;
  /** The record as it reads after the change, its old value kept in its history. */
  edit(raw: string, at: string): string;
  /** A sentence that gives the old value. */
  old: RegExp;
  /** The new value, which clears a sentence, and what a claim that was brought up to date says. */
  fresh: RegExp;
  /** The old date: beside it, the old value is still true, only out of date. */
  since: RegExp;
  /** A sentence that uses the old value of something else. */
  not?: RegExp;
}

const MONTH = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)";
/** A count of something, in digits or in a word, near what it counts. A day of the month ("27 October", 2026-10-27) is no count. */
const count = (digits: string, word: string, near: (n: string) => string): RegExp => new RegExp(near(`(?<![\\d.,-])(?:${digits}|${word})(?![\\d,-]*\\d|\\s+${MONTH})\\b`), "i");
/** "23 requests are open", "the open list stands at 23". No other number may stand between a leading count and what it counts. */
const openRequests = (d: string, w: string) => count(d, w, (n) => `${n}[^.\\d]{0,60}\\b(?:open|requests?)\\b|\\b(?:open|requests?)\\b[^.]{0,40}${n}`);
/** "a web team of five", "five people", "a five-person team". */
const teamOf = (d: string, w: string) => count(d, w, (n) => `${n}[^.\\d]{0,30}\\b(?:people|persons?|members)\\b|\\b(?:team|group) (?:of|is|has) ${n}|${n}[ -](?:person|member|strong)\\b`);

const DAY = "2026-10-28";
const dated = (raw: string, at: string, history: string): string => raw.replace(/^generated: .*$/m, `generated: { by: human:nora, at: "${at}" }\nx-animamesh-history:\n  - ${history}`);

export const FACTS: readonly FactChange[] = [
  {
    file: "larkmoor-open-requests.md",
    what: "Larkmoor's open requests",
    was: "23",
    now: "27",
    news: "Your desk exported Larkmoor's open requests again today: 27 are open, and it was 23 on 2026-09-30.",
    // The new value first, then the history line that keeps the old one (in the other order the old value would be rewritten too).
    edit: (raw, at) =>
      dated(
        raw
          .replace(/^date: 2026-09-30$/m, `date: ${DAY}`)
          .replace(/Support desk export, 2026-09-30/g, `Support desk export, ${DAY}`)
          .replace("request-log-export-2026-09-30.csv", `request-log-export-${DAY}.csv`)
          .replace("x-animamesh-read-at: 2026-09-30", `x-animamesh-read-at: ${DAY}`)
          .replace("23 requests were open on 2026-09-30.", `27 requests were open on ${DAY}.`)
          .replace("9 of the 23 are manuals", "10 of the 27 are manuals"),
        at,
        '{ as_of: 2026-09-30, was: "23 requests were open on 2026-09-30.", sources: [log] }',
      ),
    old: openRequests("23", "twenty-three"),
    fresh: openRequests("27", "twenty-seven"),
    since: /2026-09-30|30 September/,
    not: /\b(?:closed|answered|fixed|resolved)\b[^.]{0,20}\b(?:23|twenty-three)\b/i,
  },
  {
    file: "larkmoor-web-team.md",
    what: "Larkmoor's web team",
    was: "five people",
    now: "four people",
    news: "Larkmoor sent you its contact list again today: the analyst has left the web team, which is four people now. It was five on 2026-09-01.",
    edit: (raw, at) =>
      dated(
        raw
          .replace(/^date: 2026-09-01$/m, `date: ${DAY}`)
          .replace("as of 2026-09-01", `as of ${DAY}`)
          .replace(/Larkmoor contacts and roles, September 2026/g, "Larkmoor contacts and roles, October 2026")
          .replace("contacts-2026-09.xlsx", "contacts-2026-10.xlsx")
          .replace("x-animamesh-read-at: 2026-09-28", `x-animamesh-read-at: ${DAY}`)
          .replace(/is five people: a manager, two editors, a developer\s+and an analyst\./, "is four people: a manager, two editors and a\ndeveloper.")
          .replace("the only one of the five who", "the only one of the four who")
          .replace("Two of the five", "Two of the four"),
        at,
        '{ as_of: 2026-09-01, was: "Larkmoor\'s web team is five people: a manager, two editors, a developer and an analyst.", sources: [contacts] }',
      ),
    old: teamOf("5", "five"),
    fresh: teamOf("4", "four"),
    since: /2026-09-01|1 September/,
    // Our own five people are not the client's.
    not: /\b(?:we|our|us|Fernhill)\b(?![^.]*\b(?:web team|your|Larkmoor)\b)/i,
  },
];

export const factOf = (record: string): FactChange => FACTS.find((f) => record.endsWith(`/${f.file}`)) ?? FACTS[0]!;

/**
 * Whether a text still gives a fact as it was: a sentence with the old value
 * and not the new one. With the old date beside it the sentence is still
 * true, only out of date: `withDate` counts those too. `text` is what a
 * reader reads: a body, without its front matter.
 */
export function saysOldFact(text: string, fact: FactChange = FACTS[0]!, withDate = false): boolean {
  return text
    .replace(/^\s*\[\^[^\]\s[]+\]:.*$/gm, "")
    .replace(/\[\^[^\]\s[]+\]/g, "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s|\s\|\s/)
    .some((s) => fact.old.test(s) && !fact.fresh.test(s) && !fact.not?.test(s) && (withDate || !fact.since.test(s)));
}
