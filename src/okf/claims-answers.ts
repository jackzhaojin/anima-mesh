import type { Bundle, Concept } from "./bundle-core.js";
import { getConcept, isConcept } from "./bundle-core.js";
import { claimIdsOf, claimSectionsOf, claimTier, type ClaimTier } from "./claims.js";
import { resolvePathField, sourceIdOf } from "./facts.js";
import { END, ID, isQuantity, KIND_WORD, POINTS_KEY, readRequest, UNIT_AFTER, type RequestPoint } from "./request.js";
import { asList, parseActor, scalarText } from "./trust.js";

/**
 * `okf claims answers` (v3.3, docs/lineage.md): the request, read from its
 * own side. Pure and Workers-safe.
 *
 * Claims are made for something: a request for proposals, an application
 * form, a posting, what a tax preparer asks for. Each claim says which part
 * of it the claim answers (its Serves line). This turns that around: for
 * each numbered point of the request, which claims answer it, whether an
 * output took one of them, and which points a person left out on purpose.
 * What is left is what nobody noticed.
 *
 * It reads ids and counts. Whether a claim really answers the point it
 * names is a reviewer's question (the claims skill), and so is whether the
 * request was written down whole.
 */

/** On the source entry that cites the request: the points a person decided to leave out. */
export const LEFT_OUT_KEY = "x-animamesh-left-out";

export interface PointClaim {
  id: string;
  file: string;
  tier: ClaimTier;
  /** The outputs that name this claim; empty when no output was asked about. */
  takenBy: string[];
}

/**
 * `answered`: a claim with something under it names the point, and an output took it.
 * `not-taken`: there is such a claim, and none of the outputs takes it.
 * `unsupported`: only claims with nothing under them name the point.
 * `left-out`: nobody answers it, and a named person decided so, with a reason.
 * `open`: nobody answers it and nobody said so.
 */
export type PointState = "answered" | "not-taken" | "unsupported" | "left-out" | "open";

export interface PointAnswer extends RequestPoint {
  state: PointState;
  claims: PointClaim[];
  leftOut?: { by: string; why: string; at?: string; in: string };
}

export interface ClaimsAnswers {
  path: string;
  title?: string;
  /** The outputs the claims were held against; empty when the question is only what the claims could answer. */
  outputs: string[];
  points: PointAnswer[];
  /** What stands in the way of a count: a line of the request that opens with a number and gave no point, a point the request's own list leaves out. While there is any, nothing passes. */
  uncounted: string[];
  /** Whether the request names its points itself (`x-animamesh-points`). */
  listed: boolean;
  /** What a reader should know about the count: a range that answers nothing, an output that names no claims. */
  notes: string[];
}

type Entry = Record<string, unknown>;
const entriesOf = (c: Concept): Entry[] => asList(c.frontmatter.sources).filter((e): e is Entry => typeof e === "object" && e !== null && !Array.isArray(e));

// ── what a Serves line names ───────────────────────────────────────────────

const BEFORE = String.raw`(?<![A-Za-z0-9.$\u20ac\u00a3\-_])`;
const JOINED_RE = new RegExp(String.raw`(?<![A-Za-z0-9.\-])(${ID})(-{1,3})(?=${ID}${END})`, "g");
/** What joins the two ends of a range, with a word or a sign before the second number: "4.1 to 4.8", "4.1 up to and including requirement 4.8". */
const RANGE_RE = new RegExp(String.raw`^\s*,?\s*(?:[-=]{1,3}>?|~|[\u2010-\u2015\u2212\u2192]|,?\s*(?:\.{2,3}|\u2026)\s*,?|(?:(?:all the way|right|inclusive|and on) )?(?:up )?(?:to|through|thru|until|till)(?: to)?(?: and including)?)\s*(?:the )?(?:${KIND_WORD})?\s*$`, "i");
/** And with the first one's title between them: "4.1 Content to 4.3 Leads". */
const TITLED_RANGE_RE = new RegExp(String.raw`^\s+[A-Z][\w' ]{0,60}?\s(?:to|through|until)\s+(?:the )?(?:${KIND_WORD})?\s*$`);
const RANGE_NUMBER_RE = new RegExp(String.raw`^\s*(?:-{1,3}|[\u2010-\u2015\u2212]|\.{2,3}|\u2026|(?:up )?(?:to|through|thru|until|till))\s*\d[\d.,]*(?![\d.,]|\s*${UNIT_AFTER})`, "i");
/** One end of a range and no other: "4.1 onwards", "4.1 and following". */
const ONWARDS_RE = /^\s*(?:onwards?\b|and (?:up|above|following|onwards?|after|later|beyond|below)\b|ff\b|\+(?!\s*[A-Za-z]{0,3}\d))/i;
/** A name in front of a number: "WCAG 2.1", ".NET 4.8", "jQuery 3.1", "version 2.1". The number is the name's, unless the name is what a request is called or numbers itself by. "rated 4.8" and "not 4.2" name no point either. */
const NAME_RE = /(?:^|[\s("'\u201c])((?=[^\s]*[A-Z])[A-Za-z.](?:[A-Za-z0-9+./-]*[A-Za-z0-9+])?(?:'s)?|version|release|revision|edition|level|v|rated|scored|not|except|excluding|without|but|page|figure|table|annex|appendix)\s+$|([A-Za-z]+\/)$/;
const CALLED_RE = new RegExp(String.raw`^(?:[Ss]ub-?(?:section|clause|paragraph|criterion|requirement|question|point|item)s?|RF[A-Z]|IT[A-Z]|P?SQ|PQQ|TOR|EOI|SOW|SOR|DPS|N?FR|ID|SEC|ART|AND|OR|TO|And|The|Request|Requirements?|Criteri(?:on|a)|Questions?|Points?|Items?|Sections?|Clauses?|Parts?|Lines?|Paragraphs?|Req|Ref|No|Nr|REQUIREMENTS?|CRITERI(?:ON|A)|QUESTIONS?|POINTS?|ITEMS?|SECTIONS?|CLAUSES?|PARTS?|LINES?|REQ|REF|NO|NR)(?:[-/][A-Za-z0-9./-]*)?$`);

/**
 * The points named in a stretch of a Serves line. A range names none of
 * them: a claim that says it serves everything has not said what it
 * answers, and counting its ends would hide the very gap this looks for.
 */
function pointsNamed(stretch: string, points: readonly RequestPoint[], groups: readonly string[]): { ids: string[]; ranges: string[]; ranged: string[]; named: string[] } {
  // "4.1 (a)" is the point 4.1(a), as the request reader has it.
  const text = stretch.replace(/[*\u00a7]|(?<![A-Za-z0-9])_|_(?![A-Za-z0-9])/g, " ").replace(JOINED_RE, "$1 $2 ").replace(/(\d) \(([a-z]|[ivx]{1,4})\)/g, "$1($2)");
  const known = new Map(points.map((p) => [p.id.toLowerCase(), p.id]));
  const ours = (id: string) => known.has(id.toLowerCase()) || groups.some((g) => g.toLowerCase() === id.toLowerCase());
  const tokens = [...text.matchAll(new RegExp(`${BEFORE}${ID}${END}`, "g"))].map((m) => ({ id: m[0], at: m.index, end: m.index + m[0].length }));
  const inRange = new Set<number>();
  const ranges: string[] = [];
  tokens.forEach((t, i) => {
    const next = tokens[i + 1];
    if (next && (RANGE_RE.test(text.slice(t.end, next.at)) || TITLED_RANGE_RE.test(text.slice(t.end, next.at))) && (ours(t.id) || ours(next.id))) {
      inRange.add(i).add(i + 1);
      ranges.push(text.slice(t.at, next.end).replace(/\s+/g, " "));
    } else if (ours(t.id) && RANGE_NUMBER_RE.test(text.slice(t.end))) {
      inRange.add(i);
      ranges.push(`${text.slice(t.at, t.end + 12).replace(/\s+/g, " ").trim()}`);
    } else if (next && /\bbetween\s+$/i.test(text.slice(Math.max(0, t.at - 20), t.at)) && /^\s*(?:and|&)\s*$/.test(text.slice(t.end, next.at)) && (ours(t.id) || ours(next.id))) {
      inRange.add(i).add(i + 1);
      ranges.push(`between ${text.slice(t.at, next.end).replace(/\s+/g, " ")}`);
    } else if (ours(t.id) && ONWARDS_RE.test(text.slice(t.end, t.end + 40))) {
      inRange.add(i);
      ranges.push(text.slice(t.at, t.end + 12).replace(/\s+/g, " ").trim());
    }
  });
  // "WCAG 2.1 and 2.2": the second number is the name's too.
  const names = new Map<number, string>();
  tokens.forEach((t, i) => {
    const word = NAME_RE.exec(text.slice(Math.max(0, t.at - 40), t.at))?.slice(1).find(Boolean);
    const last = names.get(i - 1);
    if (word && !CALLED_RE.test(word.replace(/'s$/, ""))) names.set(i, word);
    else if (last && /^(?:\s+[A-Z]{1,3})?\s*(?:,|\/|&|and|or|,\s*and|\(and|\(or)\s*$/.test(text.slice(tokens[i - 1]!.end, t.at))) names.set(i, last);
  });
  const ids = tokens.filter((t, i) => !inRange.has(i) && !names.has(i) && !isQuantity(t.id, text.slice(t.end))).map((t) => known.get(t.id.toLowerCase()));
  return {
    ids: [...new Set(ids.filter((x): x is string => x !== undefined))],
    ranges,
    ranged: tokens.filter((_, i) => inRange.has(i)).map((t) => t.id.toLowerCase()),
    named: tokens.flatMap((t, i) => (names.has(i) && ours(t.id) ? [`${names.get(i)!} ${t.id}`] : [])),
  };
}

/** A Serves line as it reads without its footnotes, code marks and asides: a range is one whatever stands between its ends. */
const readThrough = (raw: string): string => raw.replace(/\[\^[^\]\s[]+\]/g, "").replace(/`/g, "").replace(/\s\((?![a-z]\)|[ivx]{1,4}\))[^()]*\)/g, "");

/** A Serves line cut at its footnotes: each stretch belongs to the footnotes that follow it. The last one may have none. */
function stretches(raw: string): Array<{ text: string; ids: string[] }> {
  const out: Array<{ text: string; ids: string[] }> = [];
  let at = 0;
  for (const m of raw.matchAll(/(?:\[\^[^\]\s[]+\])+/g)) {
    out.push({ text: raw.slice(at, m.index), ids: [...m[0].matchAll(/\[\^([^\]\s[]+)\]/g)].map((x) => x[1]!) });
    at = m.index + m[0].length;
  }
  out.push({ text: raw.slice(at), ids: [] });
  return out.filter((x) => x.text.trim());
}

/** Numbers and what joins them, and no other word: "4.4, 4.7 and criterion 5.4". */
const bareList = (s: string): boolean => !/[A-Za-z0-9]/.test(s.replace(new RegExp(`${KIND_WORD}|${BEFORE}${ID}${END}`, "g"), " ").replace(/\b(?:and|also|or|plus)\b/gi, " "));

// ── the answers ────────────────────────────────────────────────────────────

/**
 * The request at `requestPath`, point by point, against every claims file
 * of the bundle that cites it. With `outputs`, a claim counts only when one
 * of them names it (`x-animamesh-claims`). Null when there is no concept at
 * the request's path, or at one of the outputs': an output that cannot be
 * read has answered nothing, and is never passed over.
 */
export function claimsAnswers(bundle: Bundle, requestPath: string, outputs: readonly string[] = []): ClaimsAnswers | null {
  const request = getConcept(bundle, requestPath);
  if (!request || !isConcept(request)) return null;
  const outs = [...new Set(outputs)].map((o) => getConcept(bundle, o));
  if (outs.some((c) => c === undefined || !isConcept(c))) return null;
  const outputConcepts = outs as Concept[];
  const { points, groups, uncounted, listed, notes: read } = readRequest(request);
  const notes: string[] = read.map((x) => `the request: ${x}`);

  const targetOf = (c: Concept, e: Entry): string | null => (typeof e.resource === "string" ? resolvePathField(bundle, c.relPath, e.resource) : null);
  const citing = (c: Concept): Entry[] => entriesOf(c).filter((e) => targetOf(c, e) === requestPath);

  // Which claims each output takes, by claims file.
  const taken = new Map<string, Map<string, string[]>>();
  for (const o of outputConcepts) {
    for (const e of entriesOf(o)) {
      const file = targetOf(o, e);
      const target = file ? getConcept(bundle, file) : undefined;
      if (!file || !target || target.frontmatter.type !== "claims") continue;
      const ids = claimIdsOf(e);
      if (!ids.length) notes.push(`${o.relPath} cites ${file} and does not say which claims it took (x-animamesh-claims): none of them is counted`);
      const byId = taken.get(file) ?? new Map<string, string[]>();
      for (const id of ids) byId.set(id, [...new Set([...(byId.get(id) ?? []), o.relPath])]);
      taken.set(file, byId);
    }
  }

  const memo = new Map<string, ClaimTier>();
  const numbered = new Map<string, Set<string>>();
  /** The numbers another file a claims file cites gives its own points: one of those, with no footnote, could be either file's. */
  const numbersOf = (path: string): Set<string> => {
    let ids = numbered.get(path);
    if (!ids) {
      const c = getConcept(bundle, path);
      const r = c && isConcept(c) && c.frontmatter.type !== "claims" ? readRequest(c) : null;
      numbered.set(path, (ids = new Set(r ? [...r.points.map((p) => p.id), ...r.groups].map((id) => id.toLowerCase()) : [])));
    }
    return ids;
  };
  const serving = new Map<string, PointClaim[]>(points.map((p) => [p.id, []]));
  const claimsFiles = bundle.concepts.filter((c) => isConcept(c) && c.frontmatter.type === "claims" && c.frontmatter.status !== "deprecated" && c.relPath !== requestPath);
  for (const c of claimsFiles) {
    const cites = citing(c);
    if (!cites.length) continue;
    const sections = claimSectionsOf(c);
    if (!sections.length) notes.push(`${c.relPath} cites the request and has no claim sections, so what each of its claims answers cannot be read`);
    const requestIds = new Set(cites.map(sourceIdOf));
    const others = entriesOf(c).map((e) => targetOf(c, e)).filter((t): t is string => t !== null && t !== requestPath);
    for (const s of sections) {
      if (!s.servesRaw) continue;
      const ids = new Set<string>();
      const parts = stretches(s.servesRaw);
      const cited = parts.some((x) => x.ids.length);
      const through = pointsNamed(readThrough(s.servesRaw), points, groups);
      for (const v of pointsNamed(s.servesRaw.replace(/\[\^[^\]\s[]+\]/g, ""), points, groups).named) notes.push(`${s.id} in ${c.relPath} serves "${v}": read as that name's own number, and not as a point (write "requirement ..." if it is one)`);
      for (const part of parts) {
        // A number belongs to the source footnoted after it. With no footnote after it, and other numbers on the line or
        // in the files cited here, it is this request's only as part of a plain list ("4.4, 4.7 and 5.4") of numbers no
        // other file has. In a sentence ("the answer to 4.2 is in Priya's claims") it may say anything.
        if (part.ids.length && !part.ids.some((id) => requestIds.has(id))) continue;
        const named = pointsNamed(part.text, points, groups).ids;
        const either = part.ids.length ? [] : named.filter((id) => (!bareList(part.text) && (cited || others.some((o) => numbersOf(o).size))) || others.some((o) => numbersOf(o).has(id.toLowerCase())));
        if (either.length) notes.push(`${s.id} in ${c.relPath} serves ${either.join(", ")} and does not say of which source (put the request's footnote after the number): not counted`);
        for (const id of named.filter((x) => !either.includes(x))) if (!through.ranged.includes(id.toLowerCase())) ids.add(id);
      }
      if (parts.some((x) => (x.ids.length ? x.ids.some((id) => requestIds.has(id)) : true))) for (const r of through.ranges) notes.push(`${s.id} in ${c.relPath} serves "${r}": a range answers nothing until it names each point`);
      if (!ids.size) continue;
      if (s.retired) {
        notes.push(`${s.id} in ${c.relPath} is retired and answers nothing now`);
        continue;
      }
      // The request says what was asked. It is never what makes an answer true, so it is no support here.
      const { tier } = claimTier(bundle, c, { index: 0, text: s.text, ids: s.ids.filter((id) => !requestIds.has(id)) }, memo);
      for (const id of ids) serving.get(id)!.push({ id: s.id, file: c.relPath, tier, takenBy: taken.get(c.relPath)?.get(s.id) ?? [] });
    }
  }

  // The points a person left out: on the outputs asked about and on the claims files those cite. With no output
  // named, wherever somebody wrote it down.
  const leftOut = new Map<string, NonNullable<PointAnswer["leftOut"]>>();
  const holders = outs.length ? [...outputConcepts, ...claimsFiles.filter((c) => taken.has(c.relPath))] : bundle.concepts.filter((x) => isConcept(x) && x.frontmatter.status !== "deprecated");
  const numbers = [...points.map((p) => p.id), ...groups];
  for (const c of holders) {
    for (const e of citing(c)) {
      for (const raw of asList(e[LEFT_OUT_KEY])) {
        const item: Entry = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Entry) : { point: raw };
        const said = scalarText(item.point) ?? "";
        const point = points.find((p) => p.id.toLowerCase() === said.toLowerCase());
        // Unquoted, YAML reads 4.10 as the number 4.1: which point it means cannot be told.
        const unsure = typeof item.point === "number" && numbers.some((id) => id !== point?.id && Number(id) === item.point);
        const where = `${c.relPath} leaves out ${said || "a point"}`;
        if (unsure) {
          notes.push(`${where}: put the number in quotes, it could be more than one point`);
          continue;
        }
        if (!point) {
          notes.push(`${where}, and the request has no such point`);
          continue;
        }
        const by = parseActor(item.by);
        const why = scalarText(item.why);
        // `human:<id>` and "..." are what the hint prints, not what somebody decided.
        const nobody = by?.kind !== "human" || /[<>]/.test(by.raw);
        if (nobody || !why || !/\p{L}/u.test(why)) {
          notes.push(`${where}, and ${nobody ? "names no person who decided it (by: human:<id>)" : "gives no reason (why)"}: it still counts as open`);
          continue;
        }
        const at = scalarText(item.at);
        if (!leftOut.has(point.id)) leftOut.set(point.id, { by: by.raw, why, ...(at ? { at } : {}), in: c.relPath });
      }
    }
  }

  const title = typeof request.frontmatter.title === "string" ? request.frontmatter.title : undefined;
  return {
    path: requestPath,
    ...(title ? { title } : {}),
    outputs: outputConcepts.map((o) => o.relPath),
    points: points.map((p) => {
      const claims = serving.get(p.id)!;
      const held = claims.filter((x) => x.tier !== "unknown");
      const used = outs.length ? claims.filter((x) => x.takenBy.length) : claims;
      const out = leftOut.get(p.id);
      const state: PointState = used.some((x) => x.tier !== "unknown") ? "answered" : out ? "left-out" : outs.length && held.length ? "not-taken" : claims.length ? "unsupported" : "open";
      return { ...p, state, claims, ...(state === "left-out" && out ? { leftOut: out } : {}) };
    }),
    uncounted,
    listed,
    notes: [...new Set(notes)],
  };
}

/** Points nobody answered and nobody left out on purpose. */
export const openPoints = (a: ClaimsAnswers): PointAnswer[] => a.points.filter((p) => p.state !== "answered" && p.state !== "left-out");

export function formatClaimsAnswers(a: ClaimsAnswers): string {
  const name = (p: string) => p.split("/").at(-1)!;
  const lines = [`okf claims answers ${a.path}${a.outputs.length ? ` in ${a.outputs.map(name).join(", ")}` : ""}${a.title ? ` - ${a.title}` : ""}: ${a.points.length} point(s)`];
  if (!a.points.length) {
    lines.push(
      "",
      ...a.uncounted.map((u) => `not counted: ${u}`),
      "NOTHING TO COUNT - the request has no numbered points this can read, so it cannot say whether everything was answered.",
      "Write each thing it asks as a line of its own with its number, as the request numbers it (`- **4.1** The site ...`), or give each an id with a letter in it (`- **Q1** Why ...`).",
    );
    return lines.join("\n");
  }
  const wide = a.points.reduce((n, p) => Math.max(n, p.id.length), 0);
  const clip = (s: string) => (s.length > 88 ? `${s.slice(0, 85).trimEnd()}...` : s);
  const ids = (xs: PointClaim[]) => xs.map((x) => x.id).join(", ");
  for (const p of a.points) {
    const word = p.state === "answered" ? "answered" : p.state === "left-out" ? "left out" : "OPEN";
    lines.push(`  ${p.id.padEnd(wide)}  ${word.padEnd(8)}  ${clip(p.text)}`);
    const pad = " ".repeat(wide + 14);
    if (p.state === "answered") lines.push(`${pad}${ids(a.outputs.length ? p.claims.filter((x) => x.takenBy.length) : p.claims)}`);
    else if (p.leftOut) lines.push(`${pad}by ${p.leftOut.by}${p.leftOut.at ? `, ${p.leftOut.at}` : ""}: ${p.leftOut.why}`);
    else if (p.state === "not-taken") lines.push(`${pad}${ids(p.claims.filter((x) => x.tier !== "unknown"))} would answer it, and ${a.outputs.map(name).join(", ")} does not take ${p.claims.length > 1 ? "them" : "it"}`);
    else if (p.state === "unsupported") lines.push(`${pad}${ids(p.claims)} names it, with no evidence of ours under it`);
    else lines.push(`${pad}no claim answers it`);
  }
  const count = (s: PointState) => a.points.filter((p) => p.state === s).length;
  const open = openPoints(a).length;
  if (a.uncounted.length) {
    lines.push("", ...a.uncounted.map((u) => `not counted: ${u}`));
    if (!a.listed)
      lines.push(
        "Give each of these that asks for something an id a claim can name (`- **4.8** ...`, `- **Q3** ...`).",
        `If none does, or once they have one, say which the points are, in the request's front matter: \`${POINTS_KEY}: [${a.points.map((p) => JSON.stringify(p.id)).join(", ")}]\`. Hold that list against the document itself: other numbers are then a note.`,
      );
  }
  if (a.notes.length) lines.push("", ...a.notes.map((n) => `note: ${n}`));
  lines.push(
    "",
    `${count("answered")} of ${a.points.length} answered, ${count("left-out")} left out on purpose, ${open} open`,
    open
      ? `FAIL - answer each open point from a claim, or have a person leave it out by name: \`${LEFT_OUT_KEY}: [{ point: "${openPoints(a)[0]!.id}", by: human:<id>, why: ... }]\` on the source entry that cites the request`
      : a.uncounted.length
        ? "CANNOT TELL - what it could count is answered, and what it could not is above."
        : a.outputs.length
          ? `PASS - no point was missed${a.listed ? "" : ` of the ${a.points.length} this could read (the request does not name its points itself: \`${POINTS_KEY}\`)`}. This reads which claim names which point; whether each one really answers it is the review step's call.`
          : "EVERY POINT HAS A CLAIM, or was left out on purpose. Name the output to see whether it took them: `okf claims answers <request> <output>`.",
  );
  return lines.join("\n");
}

/** What the command exits with: 0 nothing was missed, 1 a point is open, 2 it could not tell. */
export const answersExit = (a: ClaimsAnswers): 0 | 1 | 2 => (openPoints(a).length ? 1 : !a.points.length || a.uncounted.length ? 2 : 0);
