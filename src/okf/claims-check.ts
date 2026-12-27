import type { Bundle, Concept } from "./bundle-core.js";
import { getConcept, isConcept } from "./bundle-core.js";
import { claimsAnswers, openPoints } from "./claims-answers.js";
import { readRequest } from "./request.js";
import { claimHeadingOf, claimIdsOf, claimSectionsOf, claimTier, claimUsers, claimsOf, footnoteRefsOf, looseStretchesOf, proseUnits, sectionProblems, tierRank } from "./claims.js";
import { isFrozen, resolvePathField, sourceIdOf } from "./facts.js";
import { asList, currentVerifications } from "./trust.js";

/**
 * `okf claims plan` and `okf claims check` (v3.2.4, docs/lineage.md): the
 * code half of the claims skill. Pure and Workers-safe.
 *
 * An agent writes a claims file, or converts an older one to one section
 * per claim, and writes the arguments: that is judgment, and no code here
 * does it. The plan says which claims files are in which shape. The check
 * says the two things code can say about a file an agent rewrote: that
 * its shape is whole (every claim has evidence, an argument and what it
 * serves), and that nothing was lost on the way (every source, footnote,
 * claim id, claim sentence, date and number of the version before is still
 * there). It counts and compares; it does not read. What a
 * GOOD argument is stays with a reviewer, a person or a second agent
 * (the skill's review step).
 */

export interface ClaimsFile {
  path: string;
  title?: string;
  /** `sections`: one section per claim. `sentences`: the older shape, footnoted sentences. */
  shape: "sections" | "sentences";
  claims: number;
  /** Things to fix in its claim sections: one missing its evidence, argument or what it serves, or an id used twice. */
  incomplete: number;
}

export interface ClaimsPlan {
  files: ClaimsFile[];
  /** Concepts that cite a sectioned claims file and name no claims on that entry. */
  unnamed: Array<{ path: string; claimsFile: string }>;
  /** v3.3: requests with numbered points that some claim says it serves, and how many points no claim answers. */
  requests: Array<{ path: string; points: number; open: number; uncounted?: number }>;
}

type RawEntry = Record<string, unknown>;
const objectEntries = (c: Concept): RawEntry[] =>
  asList(c.frontmatter.sources).filter((s): s is RawEntry => typeof s === "object" && s !== null && !Array.isArray(s));

export function claimsPlan(bundle: Bundle): ClaimsPlan {
  const files: ClaimsFile[] = [];
  for (const c of bundle.concepts) {
    if (!isConcept(c) || c.frontmatter.type !== "claims" || c.frontmatter.status === "deprecated") continue;
    const sections = claimSectionsOf(c);
    const title = typeof c.frontmatter.title === "string" ? c.frontmatter.title : undefined;
    files.push({
      path: c.relPath,
      ...(title ? { title } : {}),
      shape: sections.length ? "sections" : "sentences",
      claims: sections.length || claimsOf(c).length,
      incomplete: sectionProblems(sections).length,
    });
  }
  files.sort((a, b) => a.path.localeCompare(b.path));
  const sectioned = new Set(files.filter((f) => f.shape === "sections").map((f) => f.path));
  const unnamed: ClaimsPlan["unnamed"] = [];
  for (const c of bundle.concepts) {
    if (!isConcept(c) || c.frontmatter.status === "deprecated" || c.frontmatter.immutable === true) continue;
    for (const e of objectEntries(c)) {
      if (typeof e.resource !== "string" || claimIdsOf(e).length) continue;
      const target = resolvePathField(bundle, c.relPath, e.resource);
      if (target && target !== c.relPath && sectioned.has(target)) unnamed.push({ path: c.relPath, claimsFile: target });
    }
  }
  // A request is found by what the claims say they serve, not by its type.
  const cited = new Set<string>();
  for (const f of files) {
    const c = getConcept(bundle, f.path)!;
    for (const e of objectEntries(c)) {
      const target = typeof e.resource === "string" ? resolvePathField(bundle, c.relPath, e.resource) : null;
      if (target && target !== f.path) cited.add(target);
    }
  }
  const requests: ClaimsPlan["requests"] = [];
  for (const path of [...cited].sort()) {
    // Most of what claims cite has no numbered points: read that first, it costs one file.
    const c = getConcept(bundle, path);
    if (!c || !isConcept(c) || c.frontmatter.type === "claims" || !readRequest(c).points.length) continue;
    const a = claimsAnswers(bundle, path);
    if (a?.points.some((x) => x.claims.length)) requests.push({ path, points: a.points.length, open: openPoints(a).length, ...(a.uncounted.length ? { uncounted: a.uncounted.length } : {}) });
  }
  return { files, unnamed, requests };
}

export function formatClaimsPlan(plan: ClaimsPlan): string {
  const lines = [`okf claims plan - ${plan.files.length} claims file(s)`];
  for (const f of plan.files) {
    lines.push(
      f.shape === "sections"
        ? `  sections   ${f.path}: ${f.claims} claim(s), ${f.incomplete ? `${f.incomplete} to fix (okf claims check ${f.path})` : "all complete"}`
        : `  sentences  ${f.path}: ${f.claims} footnoted sentence(s), the older shape - the claims skill converts it to one section per claim`,
    );
  }
  if (plan.unnamed.length) {
    lines.push("", "cite a claims file and name no claims (add `x-animamesh-claims: [ids]` to that source entry):");
    for (const u of plan.unnamed) lines.push(`  ${u.path} <- ${u.claimsFile}`);
  }
  if (plan.requests.length) {
    lines.push("", "requests these claims answer, point by point (okf claims answers <request> <output>):");
    for (const r of plan.requests) lines.push(`  ${r.path}: ${r.points} point(s), ${r.open ? `${r.open} that nothing answers yet` : "each with a claim, or left out on purpose"}${r.uncounted ? `; and ${r.uncounted} thing(s) in the request it could not count, so this is not the whole of it` : ""}`);
  }
  lines.push(
    "",
    "Only `type: claims` files are listed. A claims layer kept under another type (a table of claims in a fact file, a list in a note) is found by reading, not by this plan.",
  );
  return lines.join("\n");
}

// ── the check ──────────────────────────────────────────────────────────────

export interface ClaimsRule {
  id: string;
  title: string;
  status: "pass" | "fail" | "skip";
  details: string[];
}

export interface ClaimsCheckResult {
  path: string;
  claims: number;
  /** True when a version before was compared. */
  compared: boolean;
  rules: ClaimsRule[];
}

/** Object keys sorted, so two entries with the same content compare equal however they were written. */
function canon(v: unknown, skip?: string): string {
  if (v instanceof Date) return JSON.stringify(v.toISOString());
  if (Array.isArray(v)) return `[${v.map((x) => canon(x)).join(",")}]`;
  if (typeof v === "object" && v !== null) {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => k !== skip)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canon(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

const isEntry = (e: unknown): e is RawEntry => typeof e === "object" && e !== null && !Array.isArray(e);
/** A source entry as an object: a bare string is its resource. */
const asEntry = (e: unknown): RawEntry => (isEntry(e) ? e : { resource: String(e) });

/** Body lines outside code fences. */
function proseLines(body: string): string[] {
  const out: string[] = [];
  let fence = false;
  for (const line of body.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      fence = !fence;
      continue;
    }
    if (!fence) out.push(line);
  }
  return out;
}

const ID_RE = /^[A-Za-z]{1,6}\d{1,4}[a-z]?$/;
/** A table row's cells; an escaped pipe stays inside its cell. */
function cellsOf(line: string): string[] {
  let t = line.trim();
  if (t.startsWith("|")) t = t.slice(1);
  if (t.endsWith("|") && !t.endsWith("\\|")) t = t.slice(0, -1);
  return t.split(/(?<!\\)\|/).map((x) => x.trim());
}
/** A claim's words as they compare: markup, footnote markers and the closing stop left out. */
const words = (s: string): string =>
  s
    .replace(/\[\^[^\]\s]+\]/g, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.]$/, "");
/** The bold lead of a list item (`1. **The claim.** ...`), found with string steps. */
function boldLead(unit: string): string | null {
  const m = /^\s*(?:[-*+]|\d{1,3}[.)])[ \t]+(\*\*|__)/.exec(unit);
  if (!m) return null;
  const end = unit.indexOf(m[1]!, m[0].length);
  return end > m[0].length ? unit.slice(m[0].length, end) : null;
}

const refsIn = (text: string): string[] => [...new Set([...text.matchAll(/\[\^([^\]\s]+)\](?!:)/g)].map((m) => m[1]!))];

interface OldClaim {
  /** Its id, when the version before gave it one (`A1`). */
  id?: string;
  /** Its number, when a claims table numbers its rows with no letter (`3`). */
  num?: string;
  text: string;
  /** How it was written: a claim section, a row of a claims table, or the bold lead of a list item. */
  from: "heading" | "row" | "list";
  /** Every footnote it carried. */
  ids: string[];
  /** The footnotes that supported it (for a section: the heading, Evidence and Argument). */
  support: string[];
  /** For a list item: which list it was in. A list is converted whole or not at all. */
  list?: number;
}

/**
 * The claims a concept states, in the three shapes this check can read:
 * claim sections; rows of a claims table (its first column is headed Id,
 * Ref, No, # or Claim id, AND it has a column headed Claim); and list
 * items that open with the claim in bold. A table of anything else is
 * not read as claims, nothing inside a claim section is read as a list
 * of claims, and claims written as prose or as a plain list are not
 * recognized at all (K7 says so and is skipped).
 */
function claimsIn(c: Concept): OldClaim[] {
  const out: OldClaim[] = [];
  for (const s of claimSectionsOf(c)) {
    out.push({ id: s.id, text: words(s.text), from: "heading", ids: [...new Set([...s.ids, ...s.limitsIds, ...s.servesIds, ...s.otherIds])], support: s.ids });
  }
  const lines = proseLines(c.body);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    // a table: its header row, a separator row, then its rows
    if (!/^\s*\|/.test(line) || !/^\s*\|?[ \t]*:?-{3,}/.test(lines[i + 1] ?? "")) continue;
    const header = cellsOf(line).map((x) => words(x).toLowerCase());
    const claimCol = header.indexOf("claim");
    const isClaims = claimCol > 0 && /^(id|ref|no|#|claim id)$/.test(header[0] ?? "");
    let j = i + 2;
    for (; j < lines.length && /^\s*\|/.test(lines[j]!); j++) {
      if (!isClaims) continue;
      const cells = cellsOf(lines[j]!);
      const first = words(cells[0] ?? "");
      const key = ID_RE.test(first) ? { id: first } : /^\d{1,4}$/.test(first) ? { num: String(Number(first)) } : null;
      if (key) out.push({ ...key, text: words(cells[claimCol] ?? ""), from: "row", ids: refsIn(lines[j]!), support: refsIn(lines[j]!) });
    }
    i = j - 1;
  }
  // List items that open in bold, read as whole items (a wrapped lead is one
  // lead) and grouped by the list they sit in: a list ends at anything
  // that is not a list item, and at a change of marker (1. to -). A nested
  // item under a claim adds its footnotes to that claim.
  let list = 0;
  let kind = "";
  let current: OldClaim | null = null;
  for (const stretch of looseStretchesOf(c)) {
    list++;
    kind = "";
    current = null;
    for (const unit of stretch) {
      const item = /^(\s*)([-*+]|\d{1,3}[.)])[ \t]+/.exec(unit);
      if (!item) {
        list++;
        kind = "";
        current = null;
        continue;
      }
      if (item[1]!.length >= 2 || item[1]!.includes("\t")) {
        // a nested item: its footnotes belong to the claim it sits under
        if (current) for (const id of refsIn(unit)) if (!current.ids.includes(id)) (current.ids.push(id), current.support.push(id));
        continue;
      }
      const marker = /\d/.test(item[2]!) ? "1." : item[2]!;
      if (kind && marker !== kind) list++;
      kind = marker;
      current = null;
      const lead = boldLead(unit);
      if (lead === null) continue;
      const said = words(lead);
      // a bold label ("Evidence:", "Confirmed:") is not a claim
      if (!said || /[:]$/.test(said)) continue;
      // a bold id and nothing else ("**A1.** The sentence"): the id is what must be kept
      current = ID_RE.test(said) ? { id: said, text: "", from: "list", ids: refsIn(unit), support: refsIn(unit), list } : { text: said, from: "list", ids: refsIn(unit), support: refsIn(unit), list };
      out.push(current);
    }
  }
  return out;
}

/**
 * Every date, number and code-like token of a body (`2026-08-04`, `1,400`,
 * `A12`, `FY26`), counted. Left out as layout: footnote markers, the
 * ordinal that opens a list item, and a small row number in a table's
 * first column. Footnote definitions are read: a date kept only there
 * still counts. A number that a re-wrap moved to the start of a line
 * inside a paragraph is still a number: only a line that begins a list
 * (after a blank line, a heading, a table or another list item) has an
 * ordinal.
 */
export function factTokens(body: string): Map<string, number> {
  const out = new Map<string, number>();
  const count = (text: string) => {
    for (const t of text.replace(/\[\^[^\]\s]+\]:?/g, " ").split(/[^0-9A-Za-z.,:-]+/)) {
      if (!/\d/.test(t)) continue;
      const token = t.replace(/^[.,:-]+|[.,:-]+$/g, "");
      if (token) out.set(token, (out.get(token) ?? 0) + 1);
    }
  };
  const ORDINAL = /^(\s*)(\d{1,3})[.)][ \t]+/;
  const BULLET = /^(\s*)[-*+][ \t]+/;
  // Where a list item may begin, the way markdown reads it: after a blank
  // line, a heading, a table or the start; as the next item of the list we
  // are in (no deeper than its marker); or at 1, which may start a list
  // anywhere. Anything else that looks like "60. " is a number in a sentence.
  let inList = false;
  let afterBreak = true;
  let itemIndent = 0;
  // the header row of the table we are in: its first column is row numbers only when it says so
  let rowNumbers: boolean | null = null;
  for (const line of proseLines(body)) {
    if (!/^\s*\|/.test(line)) rowNumbers = null;
    if (!line.trim()) {
      afterBreak = true;
      continue;
    }
    if (/^\s*\[\^[^\]\s]+\]:/.test(line)) {
      count(line);
      inList = false;
      afterBreak = true;
      continue;
    }
    if (/^\s{0,3}#{1,6}(?:\s|$)/.test(line)) {
      // a heading numbered like a list ("## 1. The claim"): the number is layout
      count(line.replace(/^(\s{0,3}#{1,6}[ \t]+)\d{1,3}[.)][ \t]+/, "$1"));
      inList = false;
      afterBreak = true;
      continue;
    }
    if (/^\s*\|/.test(line)) {
      const cells = cellsOf(line);
      if (rowNumbers === null) rowNumbers = /^(#|no\.?|nr\.?|row)$/i.test((cells[0] ?? "").replace(/\*\*|__/g, "").trim());
      count((rowNumbers && /^\d{1,4}[.)]?$/.test(cells[0] ?? "") ? cells.slice(1) : cells).join(" | "));
      inList = false;
      afterBreak = true;
      continue;
    }
    const ordinal = ORDINAL.exec(line);
    const bullet = BULLET.exec(line);
    if (ordinal && (afterBreak || ordinal[2] === "1" || (inList && ordinal[1]!.length <= itemIndent))) {
      count(line.slice(ordinal[0].length));
      inList = true;
      itemIndent = ordinal[1]!.length;
    } else if (bullet) {
      count(line);
      inList = true;
      itemIndent = bullet[1]!.length;
    } else {
      count(line);
      // a line of text after a break, back at the margin, has left the list
      if (afterBreak && line.length - line.trimStart().length <= itemIndent) inList = false;
    }
    afterBreak = false;
  }
  return out;
}

/** Frontmatter a rewrite may change: the type, the one-line description, `sources` and `verified` (each checked on its own), and `generated`. */
const MAY_CHANGE = new Set(["type", "description", "sources", "generated", "verified"]);

/**
 * Check one claims file, and when `before` holds an earlier version of it,
 * that the rewrite lost nothing. `shapeOnly` skips the comparison (a claim
 * was changed on purpose). Null when there is no concept at the path.
 */
export function checkClaimsFile(after: Bundle, relPath: string, before: Bundle | null): ClaimsCheckResult | null {
  const c = getConcept(after, relPath);
  if (!c || !isConcept(c)) return null;
  const rules: ClaimsRule[] = [];
  const rule = (id: string, title: string, fails: string[]) => rules.push({ id, title, status: fails.length ? "fail" : "pass", details: fails });
  const skip = (id: string, title: string, why: string) => rules.push({ id, title, status: "skip", details: [why] });
  const some = (xs: string[], n: number) => `${xs.slice(0, n).join(", ")}${xs.length > n ? ", ..." : ""}`;

  const sections = claimSectionsOf(c);
  const sectionIds = new Set(sections.map((s) => s.id));
  const here = claimsIn(c);

  // K1 - the shape: a claims file, one section per claim, no claim left in a table.
  const k1: string[] = [];
  if (c.frontmatter.type !== "claims") k1.push(`its type is ${JSON.stringify(c.frontmatter.type ?? null)}: a claims file is \`type: claims\``);
  if (!sections.length && !k1.length) {
    k1.push("no claim section: a claim is a heading that opens with an id (`## C1. The claim`) with its Evidence, Argument and Serves lines under it");
  }
  const sectionWords = new Set(sections.map((s) => words(s.text)));
  const stillRows = [
    ...new Set(
      here
        .filter((x) => x.from === "row" && (x.id !== undefined ? !sectionIds.has(x.id) : !sectionWords.has(x.text)))
        .map((x) => x.id ?? `row ${x.num}`),
    ),
  ];
  if (stillRows.length) k1.push(`${stillRows.length} claim(s) are still table rows, not sections: ${some(stillRows, 20)}`);
  rule("K1", "a claims file with one section per claim", k1);

  // K2 - every claim says what it rests on, why, and what it serves.
  const roleOf = new Map(objectEntries(c).map((e) => [sourceIdOf(e), e["x-animamesh-role"]] as const));
  const onlyAsk = sections
    .filter((s) => s.evidenceIds.length > 0 && s.evidenceIds.every((id) => roleOf.get(id) === "intent"))
    .map((s) => `claim ${s.id} ("${s.text.slice(0, 60)}"): its Evidence cites only the ask, and an ask is why a claim is made, never why it is true`);
  rule("K2", "every claim has footnoted evidence, an argument and what it serves", [...sectionProblems(sections), ...onlyAsk]);

  // K3 - every footnote names a source of this file.
  const ids = new Set(objectEntries(c).map(sourceIdOf).filter((x): x is string => x !== null));
  rule(
    "K3",
    "every footnote names a source of this file",
    footnoteRefsOf(c)
      .filter((id) => !ids.has(id))
      .map((id) => `footnote [^${id}] matches no \`sources[].id\``),
  );

  // K10 - every claim a live output names is a claim here. A frozen or
  // retired output is history and is never held against the file.
  const k10 = () => {
    const fails: string[] = [];
    for (const [id, users] of claimUsers(after, relPath)) {
      if (sectionIds.has(id)) continue;
      const live = users.filter((u) => {
        const x = getConcept(after, u);
        return x !== undefined && !isFrozen(x.frontmatter) && x.frontmatter.status !== "deprecated";
      });
      if (live.length) fails.push(`${live.join(", ")} name${live.length > 1 ? "" : "s"} ${id}, which is not a claim here`);
    }
    rule("K10", "every claim an output names is a claim here", fails);
  };

  const prior = before ? getConcept(before, relPath) : undefined;
  const titles: Array<[string, string]> = [
    ["K4", "no source was dropped or changed"],
    ["K5", "every footnote is still cited, by the claim that cited it, and no claim reads weaker"],
    ["K6", "every claim id from before is still a claim"],
    ["K7", "every claim says what it said before, word for word"],
    ["K8", "every date and number from before is still there"],
    ["K9", "the rest of the frontmatter is as it was, and no old check vouches for new text"],
  ];
  if (!before || !prior || !isConcept(prior)) {
    const why = !before ? "not compared with a version before (--shape, or none was given: --since <rev> or --baseline <folder>)" : "the file is new since the baseline";
    for (const [id, title] of titles) skip(id, title, why);
    k10();
    return { path: relPath, claims: sections.length, compared: false, rules };
  }

  // K4 - a rewrite changes the body, never the lineage: each source entry is
  // still there, unchanged. An entry that had no id may gain one (a footnote
  // needs it); nothing else about it may move.
  const nowEntries = asList(c.frontmatter.sources).map(asEntry);
  const taken = new Set<number>();
  const k4: string[] = [];
  for (const raw of asList(prior.frontmatter.sources)) {
    const e = asEntry(raw);
    const id = sourceIdOf(e);
    const name = id !== null ? `id ${id}` : `resource ${typeof e.resource === "string" ? e.resource : canon(e)}`;
    const same = (x: RawEntry) => (id !== null ? canon(x) === canon(e) : canon(x, "id") === canon(e, "id"));
    const at = nowEntries.findIndex((x, i) => !taken.has(i) && same(x));
    if (at !== -1) {
      taken.add(at);
      continue;
    }
    const still = nowEntries.some((x) => (id !== null ? sourceIdOf(x) === id : x.resource === e.resource));
    k4.push(`source ${name} ${still ? "was changed" : "is gone"}`);
  }
  rule("K4", titles[0]![1], k4);

  // K5 - every footnote the version before cited is still cited, and by the
  // claim that cited it: a footnote that moved to another claim, or a claim
  // that now leans on something weaker, changes what the claim rests on
  // without changing a word of it.
  const was = claimsIn(prior);
  const cited = new Set(footnoteRefsOf(c));
  const k5 = footnoteRefsOf(prior)
    .filter((id) => !cited.has(id))
    .map((id) => `[^${id}] was cited before and is cited nowhere now`);
  const sectionById = new Map(sections.map((s) => [s.id, s]));
  const sectionsByText = new Map<string, typeof sections>();
  for (const sec of sections) sectionsByText.set(words(sec.text), [...(sectionsByText.get(words(sec.text)) ?? []), sec]);
  for (const old of was) {
    const now = old.id !== undefined ? sectionById.get(old.id) : sectionsByText.get(old.text)?.shift();
    if (!now || !old.ids.length) continue; // a claim that is gone is K6's or K7's to name
    const name = old.id ?? now.id;
    const have = new Set([...now.ids, ...now.limitsIds, ...now.servesIds, ...now.otherIds]);
    const moved = old.ids.filter((id) => cited.has(id) && !have.has(id));
    if (moved.length) k5.push(`${name} cited ${moved.map((id) => `[^${id}]`).join(", ")} before and does not now`);
    if (!old.support.length) continue;
    const t0 = claimTier(before, prior, { index: 0, text: old.text, ids: old.support }).tier;
    const t1 = claimTier(after, c, { index: 0, text: now.text, ids: now.ids }).tier;
    if (tierRank(t1) < tierRank(t0)) k5.push(`${name} read ${t0} before and reads ${t1} now: what it rests on got weaker`);
  }
  rule("K5", titles[1]![1], k5);

  // K6 - claim ids are what outputs cite: every id from before is a claim section now.
  const lostIds = [...new Set(was.filter((x) => x.id !== undefined).map((x) => x.id!))].filter((id) => !sectionIds.has(id));
  const numberOf = (id: string) => String(Number(/\d+/.exec(id)![0]));
  const numbersNow = new Set(sections.map((s) => numberOf(s.id)));
  const lostNums = [...new Set(was.filter((x) => x.num !== undefined).map((x) => x.num!))].filter((n) => !numbersNow.has(n));
  rule("K6", titles[2]![1], [
    ...(lostIds.length ? [`${lostIds.length} id(s) from before are not claim sections now: ${some(lostIds, 30)}`] : []),
    ...(lostNums.length ? [`${lostNums.length} numbered claim(s) from before have no section whose id keeps the number: ${some(lostNums, 30)} (claim 3 becomes a letter and 3, such as H3)`] : []),
  ]);

  // K7 - a conversion never rewords a claim: each claim the version before
  // stated (a heading, a row of a claims table, the bold lead of a list
  // item) is a claim heading now, word for word.
  const byId = new Map(sections.map((s) => [s.id, words(s.text)]));
  const headings = new Set(byId.values());
  const unread = !was.length && prior.body.trim().length > 0;
  // A bold-lead list item that is still there, as it was, was not a claim to
  // convert (a list of what cannot be claimed yet): nothing was lost. But a
  // list is converted whole: once one of its items is a claim heading, an
  // item left behind in bold is a claim that was skipped.
  const stillListed = new Set(here.filter((x) => x.from === "list").map((x) => x.text));
  const converted = new Set(was.filter((x) => x.from === "list" && headings.has(x.text)).map((x) => x.list));
  const k7: string[] = [];
  for (const old of was) {
    if (!old.text) continue;
    if (old.id !== undefined) {
      const now = byId.get(old.id);
      if (now !== undefined && now !== old.text) k7.push(`${old.id} was "${old.text.slice(0, 70)}${old.text.length > 70 ? "..." : ""}" and its heading now says something else`);
    } else if (headings.has(old.text)) continue;
    else if (converted.has(old.list) && stillListed.has(old.text)) k7.push(`"${old.text.slice(0, 70)}${old.text.length > 70 ? "..." : ""}" is still a list item, and other items of its list are claim sections now: convert it too`);
    else if (!stillListed.has(old.text)) k7.push(`"${old.text.slice(0, 70)}${old.text.length > 70 ? "..." : ""}" was a claim and is no claim heading now`);
  }
  if (unread) {
    skip("K7", titles[3]![1], "the version before states its claims in a shape this check cannot tell from other text (prose, a plain list, a table with no id column): the review compares the claims, one by one, with the version before");
  } else rule("K7", titles[3]![1], k7);

  // K8 - every date, number and code from before appears at least as often now.
  const t0 = factTokens(prior.body);
  const t1 = factTokens(c.body);
  const short = [...t0].filter(([t, n]) => (t1.get(t) ?? 0) < n).map(([t, n]) => `${t} (${n} before, ${t1.get(t) ?? 0} now)`);
  rule("K8", titles[4]![1], short.length ? [`${short.length} value(s) appear less often than before: ${short.slice(0, 25).join("; ")}${short.length > 25 ? "; ..." : ""}`] : []);

  // K9 - nothing else moved: markings, dates, grants and lifecycle are as
  // they were. `generated` may be restamped, and must be when the text was
  // rewritten under a check that still counts: a `verified` event vouches
  // for the text it read, never for lines written after it.
  const k9: string[] = [];
  for (const key of new Set([...Object.keys(prior.frontmatter), ...Object.keys(c.frontmatter)])) {
    if (MAY_CHANGE.has(key)) continue;
    if (canon(prior.frontmatter[key]) !== canon(c.frontmatter[key])) {
      k9.push(`\`${key}\` ${key in prior.frontmatter ? (key in c.frontmatter ? "was changed" : "was removed") : "was added"}`);
    }
  }
  const events = new Set(asList(c.frontmatter.verified).map((v) => canon(v)));
  const gone = asList(prior.frontmatter.verified).filter((v) => !events.has(canon(v))).length;
  if (gone) k9.push(`${gone} \`verified\` event(s) from before were removed or changed: they stay in the file as history`);
  const genAt = (fm: Record<string, unknown>): number | null => {
    const g = fm.generated;
    const at = typeof g === "object" && g !== null ? (g as Record<string, unknown>).at : undefined;
    const ms = at instanceof Date ? at.getTime() : typeof at === "string" ? Date.parse(at) : NaN;
    return Number.isFinite(ms) ? ms : null;
  };
  if ("generated" in prior.frontmatter && !("generated" in c.frontmatter)) k9.push("`generated` was removed: a file keeps saying who wrote it and when");
  const [g0, g1] = [genAt(prior.frontmatter), genAt(c.frontmatter)];
  if (g0 !== null && (g1 === null || g1 < g0)) k9.push("`generated.at` moved backward or can no longer be read: it only ever moves forward");
  if (prior.body !== c.body) {
    // Any check recorded before this rewrite read other text. None of them
    // may count now, whether or not it counted before.
    const current = new Set(currentVerifications(c.frontmatter).map((v) => canon(v)));
    const carried = asList(prior.frontmatter.verified).filter((v) => current.has(canon(v))).length;
    if (carried) {
      k9.push(`${carried} \`verified\` event(s) from before count toward trust, and the text under them was rewritten: set \`generated\` to you and now (the events stay as history)`);
    }
  }
  rule("K9", titles[5]![1], k9);
  k10();

  return { path: relPath, claims: sections.length, compared: true, rules };
}

export function formatClaimsCheck(r: ClaimsCheckResult, against: string | null): string {
  const lines = [`okf claims check ${r.path}${against ? ` against ${against}` : ""}: ${r.claims} claim section(s)`];
  for (const rule of r.rules) {
    lines.push(`${rule.status.toUpperCase().padEnd(4)} ${rule.id.padEnd(3)} ${rule.title}`);
    for (const d of rule.details) lines.push(`       ${rule.status === "skip" ? "" : "FAIL "}${d}`);
  }
  const failed = r.rules.filter((x) => x.status === "fail").length;
  lines.push(
    "",
    failed
      ? `FAIL - ${failed} rule(s) failed; fix and rerun before the commit`
      : r.compared && r.rules.some((x) => x.status === "skip")
        ? "PASS, with a rule skipped - the shape is whole and what this check can count was kept. It could not tell the old claims apart, so it cannot say none was lost: that, and whether each argument is a good one, is the review step's call."
        : r.compared
          ? "PASS - the shape is whole, and every source, footnote, claim it could recognize, date and number from before is still there. This check counts and compares; it does not read. Whether each argument is a good one is the review step's call."
        : "PASS - the shape is whole. Nothing was compared with a version before. Whether each argument is a good one is the review step's call.",
  );
  return lines.join("\n");
}
