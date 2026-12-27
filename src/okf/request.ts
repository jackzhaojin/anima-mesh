import type { Concept } from "./bundle-core.js";
import { asList } from "./trust.js";

/**
 * A request, read as a list of numbered points (`okf claims answers`,
 * docs/lineage.md). Pure and Workers-safe.
 *
 * Two readings of the same text, because the first can never be complete.
 *
 * **The strict one** takes what is plainly a point: a list item, a
 * paragraph or a heading that opens with an id, a table with a column of
 * them. A point read that is not one stays open and somebody looks.
 *
 * **The wary one** goes over every place where something begins (a line, an
 * item, a heading, a cell) and asks only whether it opens with a number.
 * One that no point came from is reported, and while there is any the
 * answer is "cannot tell". Requests are numbered in more ways than any list
 * of shapes holds: three rounds of review each found some that vanished
 * under a PASS.
 *
 * A wary reader is wrong often, in dates, contents lists and scoring
 * tables. So whoever writes the request down can settle it: with
 * `x-animamesh-points: ["4.1", "4.2"]` in its front matter those are the
 * points, the text is held to that list, and other numbers are a note.
 */

/** In a request's front matter: the ids of all its points, as the request numbers them. */
export const POINTS_KEY = "x-animamesh-points";

export interface RequestPoint {
  id: string;
  /** What the point asks, as the request says it. */
  text: string;
}

export interface RequestReading {
  points: RequestPoint[];
  /** Headings that only group others (`### 4.1 Content` over `4.1.1`): not points themselves. */
  groups: string[];
  /** What stands in the way of a count: while there is any, nothing passes. */
  uncounted: string[];
  /** What a reader should know and nothing hangs on. */
  notes: string[];
  /** Whether the request names its points itself. */
  listed: boolean;
}

// ── ids ────────────────────────────────────────────────────────────────────

const SUB = String.raw`(?:\([A-Za-z0-9]{1,3}\))`;
/**
 * A point's id, as requests write them: `4.1`, `2.1.3`, `4.1A`, `2.1.c`,
 * `4.1(b)`, `3a`, `2B`, `7(c)`, `Q3`, `B4a`, `REQ-12`, `FR-01-02`,
 * `FR-SEC-01`, `REQ_12`, `A.1`. Never a bare number: a claim that serves
 * "3" cannot be told from "within 3 weeks".
 */
export const ID = String.raw`(?:\d{1,4}(?:\.\d{1,4}){1,5}(?:[A-Za-z]|\.[a-z])?(?![A-Za-z])${SUB}{0,3}|\d{1,4}(?:[A-Za-z](?![A-Za-z])|${SUB}{1,3})|[A-Za-z]{1,8}(?:[-._][A-Za-z]{1,8}){0,3}[-._]?\d{1,6}(?:[-._]\d{1,4}){0,4}[a-z]?${SUB}{0,3})`;
/** What an id may not run into: `4.1` is not in `4.12`, `4.1.2`, `4.1(b)` or `W3C`. */
export const END = String.raw`(?![A-Za-z0-9]|[.\-_]\d|\([A-Za-z0-9]{1,3}\))`;
const KINDS = ["requirement", "criterion", "question", "point", "item", "section", "clause", "part", "line", "paragraph", "req", "ref", "no", "nr"];
const cased = (w: string): string => `[${w[0]!.toUpperCase()}${w[0]}]${w.slice(1)}|${w.toUpperCase()}`;
/** The word a request may put before the number: "Requirement 4.2", "QUESTION 3", "Question No. 3", "§ 4.2", "N° 4". */
export const KIND_WORD = String.raw`(?:(?:${KINDS.map(cased).join("|")}|[Cc]riteria|CRITERIA)[sS]?\.?(?:[ \t]+(?:[Nn][ro]s?\.?|#)(?=[ \t]*\d))?[ \t]*#?[ \t]*(?<=[ \t#.])|\u00a7[ \t]*|N[\u00b0\u00ba][ \t]*|#(?=\d))`;
const UNIT = String.raw`(?:%|(?:percent|million|billion|thousand|hundred|dozen|seconds?|minutes?|hours?|days?|weeks?|months?|years?|euros?|dollars?|pounds?|times|ms|gb|mb|km|kg|cm|mm|am|pm|[KMGT]B|FTEs?|EUR|USD|out of \d+)\b)`;
/** What makes a number a quantity: "4.2 seconds", "4.5%". In lower case: "2.4 Hours on site" is a title. */
const QUANTITY_RE = new RegExp(String.raw`^\s*${UNIT}`);
const YEAR_RE = /^\s*(?:of |in )?(?:19|20)\d\d\b/i;
/** And what makes an id with a letter a quarter, a half or a year's something: "Q3 of 2027", "H1 2027". */
export const isQuantity = (id: string, rest: string): boolean => QUANTITY_RE.test(rest) || (/^[A-Za-z]/.test(id) && YEAR_RE.test(rest));
export const UNIT_AFTER = UNIT;
/** A date or a time where a number would be, and nothing else: 2026-10-05, 30.10.2026, 5 October, 08:00, a year. Never 4.1.10, which is a tenth sub-point. */
const DATE_RE = /^(?:\d{4}-\d\d(?:-\d\d)?|\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d\d|\d{1,2}:\d\d|(?:19|20)\d\d|\d{1,2}(?:st|nd|rd|th)?\.? (?:of )?(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?))(?!\d|\.\d|[A-Za-z])/;
/** One that is as likely a number as a date or a time: 09.30, 30.10.26. Not taken for a point, and reported. */
const DATE_LIKE_RE = /^(?:0\d\.\d\d|\d\d[./-]\d\d[./-]\d\d)(?!\d|\.\d|[A-Za-z])/;

/** Everything that may stand before the words of a line: a bullet of any kind, a check box, an ordinal is another matter. */
const BULLET = String.raw`(?:[-*+\u2022\u25e6\u25aa\u2023\u00b7\u2610\u2611\u2612\u2713\u2714\u25a0\u25a1\u2013\u2014]|\d{1,3}[.)])`;
const ITEM_MARK_RE = new RegExp(String.raw`^\s*${BULLET}[ \t]+(?:\[[ xX]\][ \t]+)?`);

/** Where a point opens: 1 opening bold, 2 an id, 3 a bare number, 4 closing bold, 5 a stop. */
const LEAD_RE = new RegExp(String.raw`^(\*\*|__)?(?:${KIND_WORD})?(?:(${ID})${END}|(\d{1,4})(?![A-Za-z0-9]|[.(\-][A-Za-z0-9]))(\*\*|__)?([.:)])?(?:\*\*|__)?(?=\s|$|\*\*|__|[-\u2013\u2014])`);

/** The same place read by somebody wary: 1 the marks, 2 a kind word, 3 the number with whatever is written onto it, 4 the marks and the stop after it. */
const OPENS_RE = new RegExp(
  String.raw`^([^A-Za-z0-9\u00a7]*)(${KIND_WORD})?[^A-Za-z0-9]*?((?:[A-Za-z]{1,8}[-._#]?(?:[A-Za-z]{1,8}[-._])?|[A-Z]{1,4}[.#]? )?\d{1,6}(?:[.\-_/]?[A-Za-z0-9]{1,4}(?![A-Za-z]{2})|\([A-Za-z0-9]{1,3}\))*)([\])*_~\x60"'\u201d\u2019]*[.:)]?)`,
);
/** "(a) First", "b) Second", "C. Third", "II. Fourth", "Criterion A: ...". */
const LETTERED_RE = /^[^A-Za-z0-9(]*(?:\((?:[A-Za-z]|[ivxIVX]{1,4})\)|(?:[A-Za-z]|[ivxIVX]{1,4})\)|(?:[A-Za-z]|[IVX]{1,4})\.(?=\W*\s|\W*$)|(?:[Cc]riterion|[Qq]uestion|[Rr]equirement|[Pp]oint|[Ii]tem|[Tt]ask) [A-Z](?![A-Za-z0-9']))/;
/** "Task 1: Discovery", "Deliverable 2. A plan": a word and a number that are not one of KINDS. What only places something is left alone. */
const COUNTED_RE = /^[^A-Za-z0-9]*(?!(?:Annex|Appendix|Figure|Table|Page|Chapter|Week|Day|Month|Year|Version|Release|Room|Building|Form|Article|Volume)\b)[A-Z][a-z]+ \d{1,3}(?:[*_]*[.:)]|[*_]* [-\u2013\u2014] )/;
/** "ID: REQ-2", "Requirement ID: 4.8", "Ref. 12": the number after its own label. */
const LABELLED_RE = /^[^A-Za-z0-9]*(?:[A-Z][a-z]+ )?(?:ID|Id|No|Nr|Ref|Reference|Number)\b[^A-Za-z0-9]{1,8}[A-Za-z]{0,8}[-._]?\d/;
/** A second point on the same line, as text out of a PDF has it: "... is rebuilt. 4.2 Every address works." */
const NEXT_RE = new RegExp(String.raw`[.;:?!]["'\u201d\u2019)]*(?:\[\^[^\]\s[]{1,80}\])*[ \t]+(?:\*\*|__)?(\d{1,4}(?:\.\d{1,4}){1,5}|[A-Z]\d{1,3}(?=[.:)]))[.:)]?(?:\*\*|__)?[ \t]+(?=["'(\u201c\u2018]?[A-Z])`, "g");
/** How a heading that asks for something opens. */
const ASKS_RE = /\?\s*$|^[\d.:)\s*_]*(?:Describe|State|List|Provide|Explain|Give|Name|Tell|Attach|Confirm|Submit|Show|Set out)\b/;
/** What ends a line for good: a wrapped sentence goes on after anything else. */
const ENDED_RE = /(?:[.:;?!]|[;,] (?:and|or))[*_"')\]]*$|^\s*(?:\*\*|__).*(?:\*\*|__)\s*$/;
/** More ids joined to the one a line opens with: "4.5 and 4.6", "4.5, 4.6", "4.5/4.6". */
const AND_RE = new RegExp(String.raw`^(?:\*\*|__)?\s*(?:,|/|&|\+|and\b|or\b)\s*(?:and\s+)?(?:${KIND_WORD})?${ID}${END}`);
/** As much of a line as says how it opens. */
const OPENING = 400;

// ── text ───────────────────────────────────────────────────────────────────

const plain = (s: string): string =>
  s
    .replace(/\[\^[^\]\s[]+\]/g, "")
    .replace(/\*\*|__/g, "")
    .replace(/\s+/g, " ")
    .trim();
const clip = (s: string, n = 70): string => (s.length > n ? `${s.slice(0, n - 3).trimEnd()}...` : s);
const listed = (xs: string[]): string => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const low = (s: string): string => s.toLowerCase();

const SEPARATOR = /^\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?$/;
const isSeparator = (line: string): boolean => SEPARATOR.test(line.trim());

/**
 * The body's lines with HTML comments and quote marks taken off, and what
 * stands in a code fence kept apart. A comment mark inside inline code is
 * text; a fence closes with its own character, at least as long as it
 * opened. `cut`: a fence or a comment that never closes.
 */
function linesOf(body: string): { lines: string[]; fenced: string[]; cut: string | null } {
  const out: string[] = [];
  const fenced: string[] = [];
  let fence: { mark: string; long: number } | null = null;
  let comment = false;
  for (const raw of body.split("\n")) {
    // "3\\. How much" is how some editors save "3. How much".
    const line = raw.replace(/^\s*(?:>[ \t]?)+/, "").replace(/^(\s*(?:[-*+] )?\d{1,4})\\([.)])/, "$1$2");
    const mark = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (mark && mark[1]![0] === fence.mark && mark[1]!.length >= fence.long && !mark[2]!.trim()) fence = null;
      else fenced.push(line);
      continue;
    }
    // Backticks with more backticks after them on the line are inline code.
    if (!comment && mark && (mark[1]![0] === "~" || !mark[2]!.includes("`"))) {
      fence = { mark: mark[1]![0]!, long: mark[1]!.length };
      out.push("");
      continue;
    }
    const seen = line.replace(/`[^`]*`/g, (m) => "x".repeat(m.length));
    let kept = "";
    for (let i = 0; i <= line.length; ) {
      const at = seen.indexOf(comment ? "-->" : "<!--", i);
      if (at === -1) {
        if (!comment) kept += line.slice(i);
        break;
      }
      if (!comment) kept += line.slice(i, at);
      i = at + (comment ? 3 : 4);
      comment = !comment;
    }
    out.push(kept);
  }
  // A table may be written without its outer pipes: give it the first one, so a row is known by it.
  for (let i = 0; i + 1 < out.length; i++) {
    if (!out[i]!.includes("|") || /^\s*\|/.test(out[i]!) || !isSeparator(out[i + 1]!)) continue;
    for (let k = i; k < out.length && out[k]!.includes("|"); k++) if (!/^\s*\|/.test(out[k]!)) out[k] = `| ${out[k]}`;
  }
  return { lines: out, fenced, cut: fence ? "a code block" : comment ? "an HTML comment" : null };
}

// ── tables ─────────────────────────────────────────────────────────────────

const HEAD_WORD = "ids?|codes?|refs?|references?|nos?|nr|num|numbers?|items?|points?|questions?|reqs?|requirements?|criteri(?:on|a)|sections?|clauses?|parts?|lines?|paragraphs?|paras?";
/** A column that numbers its rows, by its header. An empty header counts: a wrong guess leaves a point open, never answered. */
const HEAD_RE = new RegExp(String.raw`^(?:#|s\/?n|(?:(?:rf[a-z]|tender|spec)\.?[ /])?(?:${HEAD_WORD})\.?(?: ?\/? ?(?:ids?|codes?|refs?|nos?|nr|numbers?|#)\.?)?)?$`, "i");
/** A column whose numbers are something else, by its whole header: quarters, versions, amounts. */
const OTHER_HEAD_RE = /^(?:quarters?|periods?|years?|dates?|when|times?|versions?|sizes?|scores?|weights?|weighting|prices?|amounts?|hours?|days?|weeks?|months?|euros?|cost|total|%)\.?$/i;
const CELL_ID_RE = new RegExp(String.raw`^[^A-Za-z0-9]*(?:${KIND_WORD})?(${ID})${END}[\])]*[.:)]?(?:\s+(.*))?$`);
/** Two ids or a range of them in one cell: "4.7, 4.8", "4.7-4.8", "4.1 to 4.8". */
const CELL_MORE_RE = new RegExp(String.raw`^[^A-Za-z0-9]*(?:${KIND_WORD})?${ID}[\])]*\s*(?:[,/&+;\u2013\u2014-]|and\b|or\b|to\b)\s*(?:and\s+)?(?:${KIND_WORD})?${ID}${END}`);
const CELL_BARE_RE = new RegExp(String.raw`^[^A-Za-z0-9]*(?:${KIND_WORD})?(\d{1,4})[\])]*[.:)]?$`);

// ── the reading ────────────────────────────────────────────────────────────

interface Found extends RequestPoint {
  heading: boolean;
  /** Whether it was read in a table. */
  row: boolean;
  /** Words of its own under the heading, beside what is numbered below it. */
  own: boolean;
}

/** Two texts under one id that are the same ask: a contents list and its section, a score beside a number. */
function sameAsk(a: string, b: string): boolean {
  const words = (s: string) => (low(s).match(/[a-z]+/g) ?? []).join(" ");
  const [x, y] = [words(a), words(b)];
  return !x || !y || x === y;
}

/** One text that opens as the other does: "Content" in a contents list, and "Content. The site is rebuilt." */
function startsSame(a: string, b: string): boolean {
  const words = (s: string) => (low(s).match(/[a-z]+/g) ?? []).join(" ");
  const [x, y] = [words(a), words(b)];
  return x.startsWith(y) || y.startsWith(x);
}

export function readRequest(c: Concept): RequestReading {
  const found: Found[] = [];
  const byId = new Map<string, Found>();
  /** Ids on two different texts. `again`: the second may only name the first again, as a contents list or a scoring table does. */
  const twice: Array<{ id: string; again: boolean }> = [];
  /** What opens with a number and gave no point: the number as written, and what to say. `like`: only when the request numbers other points so. */
  const wary: Array<{ token: string; say: string; like?: string }> = [];
  const at = (id: string) => byId.get(low(id));
  const add = (id: string, text: string, heading = false, row = false): Found => {
    const was = at(id);
    if (!was) {
      const p: Found = { id, text: text.trim(), heading, own: false, row };
      found.push(p);
      byId.set(low(id), p);
      return p;
    }
    if (!sameAsk(was.text, text)) twice.push({ id, again: (row && !was.row) || startsSame(was.text, text) });
    else {
      if (text.trim().length > was.text.length) was.text = text.trim();
      was.heading ||= heading;
    }
    return was;
  };

  /**
   * Something begins here and no point came of it: does it open with a
   * number? `within`: a line inside a paragraph, where a wrapped sentence
   * may put any number first, so only one before a stop or a capital counts;
   * and `mid` a sentence, a number alone ("... is\n20.") is that sentence's.
   */
  const look = (line: string, within = false, mid = false): void => {
    const text = line.trimStart().slice(0, OPENING).replace(/^(?:<[^<>]*>\s*)+/, "");
    const say = `"${clip(plain(text))}"`;
    if (!mid && COUNTED_RE.test(text) && !new RegExp(`^[^A-Za-z0-9]*${KIND_WORD}`).test(text)) return void wary.push({ token: "", say: `${say} opens with a number` });
    if (!mid && LABELLED_RE.test(text)) return void wary.push({ token: "", say: `${say} opens with a number` });
    const m = OPENS_RE.exec(text);
    if (!m) {
      if (!mid && LETTERED_RE.test(text)) wary.push({ token: "", say: `${say} opens with a letter alone` });
      return;
    }
    const [marks, kind, token] = [m[1]!, !!m[2], m[3]!];
    const rest = text.slice(m[0].length);
    const marked = /[*_[(`~"']/.test(marks) || kind || m[4] !== "";
    const capital = /^[\s\u2013\u2014-]*["'(\u201c\u2018]?[A-Z]/.test(rest);
    if (DATE_RE.test(text.slice(marks.length)) && !kind) return;
    if (/^0\.\d/.test(token) || (isQuantity(token, rest) && !kind)) return;
    // "A4 paper", "COVID19 rules": a word with a number in it, until something marks it as an id: a stop, bold, a
    // capital after it ("Q1 Why you?"), or a hyphen inside ("REQ-12 the supplier shall").
    if (/^[A-Za-z]/.test(token) && !(kind || (/^[A-Z]/.test(token) && (marked || capital || /^[A-Z]+[-_.]\d/.test(token))))) {
      // "Q3 how much do you want?", beside Q1 and Q2.
      const like = /^([A-Z]{1,8})\d/.exec(token)?.[1];
      if (like && !mid && !isQuantity(token, rest)) wary.push({ token, say: `${say} opens with a number`, like });
      return;
    }
    // "30 pages at most" counts something. "3 Describe" and "7) why" number something.
    if (/^\d+$/.test(token) && !kind && !/[[(`]/.test(marks) && !/[.:)]$/.test(m[4]!) && !capital && !/\*\*|__/.test(marks)) return;
    // And with no words after it, it is an amount: "Experience with such sites:\n20."
    if (within && /^\d+$/.test(token) && !kind && (mid || !/[A-Za-z]/.test(plain(rest)))) return;
    if (within && !(capital || /[.:)]$/.test(m[4]!) || /\*\*|__/.test(marks)) && (mid || /^\d+$/.test(token))) return;
    wary.push({ token, say: `${say} opens with a number` });
  };

  let table: string[][] | null = null;
  const endTable = (): void => {
    if (!table) return;
    const table_ = table;
    const head = table_[0] ?? [];
    const rows = table_.slice(1);
    table = null;
    const cells = (col: number) => rows.map((r) => r[col] ?? "");
    const width = table_.reduce((n, r) => Math.max(n, r.length), 0);
    const numbering = [...Array(width).keys()].filter((i) => HEAD_RE.test(head[i] ?? ""));
    const half = (n: number) => n > 0 && n * 2 >= rows.length;
    const idAt = (cell: string) => {
      const m = CELL_ID_RE.exec(cell);
      return m && !DATE_RE.test(cell) && !DATE_LIKE_RE.test(cell) && !isQuantity(m[1]!, m[2] ? ` ${m[2]}` : "") && (!m[2] || /^["'(\u201c\u2018]?[A-Z]/.test(m[2])) ? { id: m[1]!, words: m[2] ?? "" } : null;
    };
    // The column that numbers the rows: the first that is headed so and holds ids. "Section | Ref | Requirement" is Ref.
    const col = numbering.find((i) => half(cells(i).filter(idAt).length));
    if (col !== undefined) {
      for (const r of rows) {
        const cell = r[col] ?? "";
        const it = idAt(cell);
        if (it) add(it.id, [it.words, r[col + 1] ?? ""].filter(Boolean).join(" "), false, true);
        else if (/\d/.test(cell) || LETTERED_RE.test(`${cell} x`)) wary.push({ token: "", say: `"${clip(r.filter(Boolean).join(" "))}" in a table is not one number` });
      }
    } else {
      const bare = numbering.find((i) => half(cells(i).filter((x) => CELL_BARE_RE.test(x)).length));
      if (bare !== undefined) for (const r of rows) if (CELL_BARE_RE.test(r[bare] ?? "")) wary.push({ token: "", say: `"${clip(r.filter(Boolean).join(" "))}" in a table has a number alone` });
    }
    // A question in a cell with a number alone ("1. What will you do with the grant?"), and a column that counts its rows, whatever heads it.
    for (const r of table_) for (const cell of r) if (/^[^A-Za-z0-9]*\d{1,3}[.)]\s+[A-Za-z]/.test(cell) && !DATE_RE.test(cell)) wary.push({ token: "", say: `"${clip(cell)}" in a table has a number alone` });
    for (let i = 0; i < width && col === undefined && !numbering.includes(i); i++) {
      const ns = cells(i).map((x) => (CELL_BARE_RE.test(x) ? Number(CELL_BARE_RE.exec(x)![1]) : NaN));
      if (ns.length && ns[0] === 1 && ns.every((n, k) => n === k + 1)) wary.push({ token: "", say: `a table numbered 1${ns.length > 1 ? ` to ${ns.length}` : ""} under "${clip(head[i] ?? "", 30)}"` });
    }
    // Any other cell that opens with an id, the header's own among them.
    const others: string[] = [];
    for (const [n, r] of [head, ...rows].entries()) {
      r.forEach((cell, i) => {
        if ((i === col && n > 0) || (OTHER_HEAD_RE.test(head[i] ?? "") && n > 0)) return;
        if (CELL_MORE_RE.test(cell) && !DATE_RE.test(cell)) wary.push({ token: "", say: `"${clip(cell)}" in a table is more than one number` });
        const it = idAt(cell);
        if (it && !/^0\./.test(it.id) && !(it.words && /^[A-Za-z]+\d*$/.test(it.id) && !/^[A-Z]{1,4}\d/.test(it.id))) others.push(it.id);
      });
    }
    if (others.length) for (const id of new Set(others)) wary.push({ token: id, say: `${id} in the table headed "${clip(head.filter(Boolean).join(" | "), 50)}"` });
  };

  // A list numbered 1, 2, 3 that does not spell out a point above it.
  let run: Array<{ n: string; text: string }> = [];
  const endRun = (): void => {
    if (run.length) wary.push({ token: "", say: `a list numbered ${run[0]!.n}${run.length > 1 ? ` to ${run.at(-1)!.n}` : ""} ("${clip(run[0]!.text, 50)}")` });
    run = [];
  };
  const chapters: string[] = [];

  // Whether a line still belongs to the point above it, whether that point was a plain line (then the next one may
  // be a point too), and whether a paragraph may begin here.
  let open = false;
  let wasPlain = false;
  let fresh = true;
  // The line before, in the same paragraph.
  let before = "";
  // The point whose block this is still inside.
  let inside: Found | null = null;
  const { lines, fenced, cut } = linesOf(c.body);
  for (const [n, line] of lines.entries()) {
    if (/^\s*\|/.test(line)) {
      open = false;
      endRun();
      const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map(plain);
      if (!cells.every((x) => /^:?-+:?$/.test(x))) (table ??= []).push(cells);
      continue;
    }
    endTable();
    if (!line.trim()) {
      // A heading with only its number is still waiting for its words.
      open = open && inside?.text === "";
      fresh = true;
      before = "";
      continue;
    }
    if (/^\s*\[\^[^\]\s[]+\]:/.test(line)) {
      open = false;
      continue;
    }
    if (/<(?:ol|table|t[dhr])\b/i.test(line)) wary.push({ token: "", say: `"${clip(plain(line))}" is HTML, which this does not read` });
    const mid = !!before && !ENDED_RE.test(before.slice(-OPENING).replace(/\[\^[^\]\s[]{1,80}\]/g, "").trimEnd());
    before = line;
    const isHeading = /^ {0,3}#{1,6}\s/.test(line);
    // Only "1." may start a list in the middle of a sentence: "... the desk answers in\n20. That is" is text.
    const number = /^\s*(\d{1,3})[.)][ \t]+/.exec(line);
    const next = number && /^\s*(\d{1,3})[.)][ \t]+/.exec(lines[n + 1] ?? "")?.[1];
    const wrapped = !!number && mid && !run.length && number[1] !== "1" && Number(next) !== Number(number[1]) + 1;
    const isItem = !isHeading && !wrapped && ITEM_MARK_RE.test(line);
    const nested = /^\s{2,}/.test(line);
    const text = isHeading ? line.replace(/^ {0,3}#{1,6}\s+/, "").replace(/[ \t]#+[ \t]*$/, "") : isItem ? line.replace(ITEM_MARK_RE, "") : line.trimStart();
    const ordinal = isHeading || wrapped ? null : number;
    if (!ordinal && !nested) endRun();

    const opening = text.replace(/^(?:\*\*|__)/, "");
    const lead = DATE_RE.test(opening) || DATE_LIKE_RE.test(opening) ? null : LEAD_RE.exec(text);
    if (!isHeading) for (const m of line.matchAll(NEXT_RE)) wary.push({ token: m[1]!, say: `"${clip(plain(line.slice(m.index + 1)), 60)}" in the middle of a line opens with a number` });
    if (lead?.[2]) {
      const rest = text.slice(lead[0].length).replace(/^(?:\*\*|__|[.:)]|[ \t]|[-\u2013\u2014](?=\s))+/, "");
      const marked = !!lead[1] || !!lead[5];
      const capital = /^["'(\u201c\u2018]?[A-Z]/.test(rest);
      const starts = isHeading || isItem || fresh || (open && wasPlain);
      // Inside a paragraph a number opens a point in bold ("**4.8** ...") or as an id with a letter and a stop ("Q2. Which"),
      // unless it only names a point there is already.
      const anyway = (!!lead[1] || (/^[A-Z]/.test(lead[2]) && !!lead[5] && capital)) && !at(lead[2]);
      const part = /^\(?([a-z]|[ivx]{1,4})\)[ \t]+/.exec(rest);
      if ((starts || anyway) && (isHeading || marked || capital || part) && !(isQuantity(lead[2], text.slice(lead[0].length)) && !marked)) {
        // "4.1 (a) Pages are moved" is the point 4.1(a).
        inside = part ? add(`${lead[2]}(${part[1]})`, plain(rest.slice(part[0].length)), isHeading) : add(lead[2], plain(rest), isHeading);
        // "4.5 and 4.6": one line, two numbers, and only the first is a point.
        if (AND_RE.test(text.slice(lead[0].length - (lead[5] ? 1 : 0), OPENING))) wary.push({ token: "", say: `"${clip(plain(text), 60)}" opens with more than one number` });
        open = true;
        wasPlain = !isHeading && !isItem;
        fresh = false;
        continue;
      }
    }
    const belongs = open && !isHeading && !isItem;
    if (isHeading) {
      const chapter = /^(?:\*\*|__)?(\d{1,4})(?:[.:)](?!\d)|\s|$)/.exec(text);
      if (!chapter) look(text);
      else if (ASKS_RE.test(plain(text)) && !DATE_RE.test(text)) wary.push({ token: "", say: `"${clip(plain(text))}" asks for something with a number alone` });
      else if (!DATE_RE.test(text)) chapters.push(chapter[1]!);
    } else if (ordinal) {
      if (!(inside && (nested || /:\s*$/.test(inside.text)))) run.push({ n: ordinal[1]!, text: plain(text) });
    } else if (!(isItem && nested && inside && LETTERED_RE.test(text))) look(text, !isItem && !fresh, mid && !isItem);
    if (belongs) {
      // Words right under a heading that has some are its own, as they are after a blank line.
      if (inside!.heading && inside!.text) inside!.own = true;
      if (inside!.text.length < 4_000) inside!.text = `${inside!.text} ${plain(line)}`.trim();
    }
    else {
      open = false;
      if (inside?.heading && !isHeading) inside.own = true;
      // A heading, a new paragraph or an outer item that is no point ends the point above; a heading's own block runs on.
      if (isHeading || (!nested && !inside?.heading && !ordinal)) inside = null;
    }
    fresh = isHeading;
  }
  endTable();
  endRun();
  for (const line of fenced) {
    const lead = LEAD_RE.exec(line.replace(ITEM_MARK_RE, "").trimStart());
    if (lead?.[2] && /^(?:\d|[A-Z])/.test(lead[2]) && !DATE_RE.test(line.trim())) wary.push({ token: lead[2], say: `"${clip(plain(line))}" stands in a code block, which is not read` });
  }

  const under = (id: string, all: string[]) => all.filter((q) => q.length > id.length && low(q).startsWith(low(id)) && /^[.(\-_a-z]/.test(q.slice(id.length)));
  const ids = found.map((p) => p.id);
  const prefixes = new Set(ids.flatMap((id) => /^([A-Za-z]{1,8})\d/.exec(id)?.[1] ?? []));
  for (let i = wary.length - 1; i >= 0; i--) if (wary[i]!.like && !prefixes.has(wary[i]!.like!)) wary.splice(i, 1);
  const chapterless = [...new Set(chapters)].filter((n) => !ids.some((id) => id.startsWith(`${n}.`) || id.startsWith(`${n}(`)));
  const notes = chapterless.length ? [`heading${chapterless.length > 1 ? "s" : ""} ${listed(chapterless)} ${chapterless.length > 1 ? "have" : "has"} a number and no numbered point below, and ${chapterless.length > 1 ? "are" : "is"} not counted`] : [];
  const hidden = cut ? [`${cut} is opened and never closed, and nothing after it can be read`] : [];
  const repeated = (all: boolean) => [...new Set(twice.filter((t) => all || !t.again).map((t) => t.id))].map((id) => `the request numbers more than one point ${id}, and only the first is counted: give the others an id of their own`);
  const text = (id: string) => at(id)?.text ?? wary.find((w) => low(w.token) === low(id))?.say.replace(/^"([^"]*)".*$/, "$1") ?? "";

  // ── held to the request's own list ──
  if (c.frontmatter[POINTS_KEY] !== undefined) {
    const raw = asList(c.frontmatter[POINTS_KEY]);
    const named = [...new Set(raw.filter((x) => typeof x === "string" || typeof x === "number").map((x) => String(x).trim()).filter(Boolean))];
    const has = new Set(named.map(low));
    // A scoring table or a contents list that names the points again numbers nothing new, and the list says which they are.
    const uncounted = [...hidden, ...repeated(false)];
    if (named.length < raw.length || !named.length) uncounted.push(`\`${POINTS_KEY}\` is a list of the request's ids, each once: ["4.1", "4.2"]`);
    // Unquoted, YAML reads 4.10 as the number 4.1: which point it means cannot be told.
    const unsure = raw.filter((x): x is number => typeof x === "number" && (ids.some((id) => id !== String(x) && Number(id) === x) || !text(String(x))));
    if (unsure.length) uncounted.push(`\`${POINTS_KEY}\` names ${listed(unsure.map(String))} without quotes, and it could be more than one point: put the ids in quotes`);
    const unusable = named.filter((id) => !new RegExp(`^${ID}$`).test(id));
    if (unusable.length) uncounted.push(`no claim can name ${listed(unusable)}: an id needs a letter or a dot in it (Q7), on the list and in the text`);
    const left = ids.filter((id) => !has.has(low(id)) && !(at(id)!.heading && under(id, named).length));
    for (const id of left) uncounted.push(`the text has a point ${id} ("${clip(at(id)!.text, 50)}") and \`${POINTS_KEY}\` does not name it: add it, or start that line with a word`);
    for (const id of named.filter((x) => !unusable.includes(x) && !text(x))) notes.push(`\`${POINTS_KEY}\` names ${id}, and no line of the text opens with it`);
    for (const id of ids.filter((x) => !has.has(low(x)) && !left.includes(x) && at(x)!.own)) notes.push(`${id} is a heading over ${listed(under(id, named))} with words of its own, and is not on the request's list of points`);
    // "4.1.3 hand over the source" under a listed 4.1 is a part of what was asked, whatever its first letter.
    const parts = wary.filter((w) => w.token && !has.has(low(w.token)) && new RegExp(`^${ID}$`).test(w.token) && named.some((id) => under(id, [w.token]).length));
    for (const token of new Set(parts.map((w) => w.token))) uncounted.push(`the text has ${token} ("${clip(text(token), 50)}") under a point of the list, and \`${POINTS_KEY}\` does not name it: add it, or start that line with a word`);
    const again = [...new Set(twice.filter((t) => t.again).map((t) => t.id))];
    if (again.length) notes.push(`the text numbers ${listed(again)} more than once, and the list names ${again.length > 1 ? "each" : "it"} as one point`);
    const other = wary.filter((w) => !has.has(low(w.token)) && !parts.includes(w));
    if (other.length) notes.push(`not on the request's list of points, and not counted: ${other.slice(0, 4).map((w) => w.say).join("; ")}${other.length > 4 ? `; and ${other.length - 4} more` : ""}`);
    return { points: named.filter((id) => !unusable.includes(id)).map((id) => ({ id, text: text(id) })), groups: ids.filter((id) => !has.has(low(id)) && !left.includes(id)), uncounted, notes, listed: true };
  }

  // ── or read as warily as it can be ──
  const groups = found.filter((p) => p.heading && under(p.id, ids).length);
  for (const g of groups) if (g.own) wary.push({ token: "", say: `${g.id} has words of its own and points under it (${listed(under(g.id, ids))})` });
  const quiet = groups.filter((g) => !g.own);
  notes.push(...quiet.map((g) => `${g.id} is a heading over ${listed(under(g.id, ids))}, and not a point of its own`));
  const uncounted = [...hidden, ...repeated(true), ...[...new Set(wary.filter((w) => !at(w.token)).map((w) => w.say))].map((say) => `${say}, and is not counted`)];
  return { points: found.filter((p) => !groups.includes(p)).map(({ id, text: t }) => ({ id, text: t })), groups: groups.map((g) => g.id), uncounted, notes, listed: false };
}
