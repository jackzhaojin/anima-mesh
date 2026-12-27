import { parse as parseYaml } from "yaml";
import { getConcept, type Bundle, type Concept } from "../../src/okf/bundle.js";
import { parseConcept } from "../../src/okf/frontmatter.js";
import { claimIdsOf, claimSectionsOf, type ClaimSection } from "../../src/okf/claims.js";
import { isFlagged, lineageIndex, resolvePathField, upstream } from "../../src/okf/lineage.js";
import { asList, currentVerifications } from "../../src/okf/trust.js";
import { PEOPLE, PURSUIT, person, type PersonId } from "./world.js";

/**
 * The deck: what the three brains produce together, as slides.
 *
 * The team's editor writes `deck.md` in the team brain, one section a
 * slide: a title that states the finding, the claims it rests on, and an
 * exhibit in a few lines of YAML. This module is the deterministic half:
 *
 *  - `parseDeck` reads the file and says what is wrong with its shape;
 *  - `deckProblems` holds it to the rule the proposal is held to, on every
 *    slide: it rests on claims that exist, and **every figure and date on
 *    it is in one of those claims or in a record behind them**. The
 *    contribution gate refuses a deck that fails;
 *  - `deckModel` works out, for the screen, where each figure comes from:
 *    slide -> claim -> the claims under it -> records -> whose brain. The
 *    editor never writes a source line; the code derives every one.
 *
 * What the rule can and cannot say. A figure in digits, a percentage or a
 * date must be somewhere behind its slide; a record may spell it as a word
 * ("ten engineers"). It cannot say the figure is used for what it means
 * there: that is what a person reads the deck for. A number spelled as a
 * word on the slide itself is not checked, unless it is a percentage.
 */

export const DECK_FILE = "deck.md";
export const DECK_PATH = `${PURSUIT}/${DECK_FILE}`;

export type Exhibit = Record<string, unknown> & { kind: string };

export interface Slide {
  n: number;
  title: string;
  /** The small line above the title: which part of the request the page answers. */
  section: string;
  claims: string[];
  exhibit: Exhibit;
}

export interface Deck {
  title: string;
  date: string;
  slides: Slide[];
}

// ── reading the file ───────────────────────────────────────────────────────

type Field = "text" | "number" | "count" | "list" | "date";
interface Shape {
  /** Top-level keys the exhibit must have. */
  needs: Record<string, Field>;
  /** For each list, the keys its entries must have. */
  entries?: Record<string, Record<string, Field>>;
  /** Parts it may have, and the keys each must then have. */
  may?: Record<string, Record<string, Field>>;
}

const TAKEAWAY = { takeaway: { text: "text" } } as const;

/** The exhibits a slide may carry. What each looks like is in the editor's instructions (team/bundle/agents/editor.md). */
export const EXHIBITS: Record<string, Shape> = {
  cover: { needs: { subtitle: "text", from: "text", meta: "text" } },
  summary: { needs: { figures: "list", points: "list" }, entries: { figures: { value: "text", label: "text" }, points: { head: "text", text: "text" } } },
  bars: { needs: { unit: "text", items: "list" }, entries: { items: { label: "text", value: "number" } }, may: { limit: { value: "number", label: "text" }, ...TAKEAWAY } },
  columns: { needs: { unit: "text", items: "list" }, entries: { items: { label: "text", value: "number" } }, may: TAKEAWAY },
  stack: { needs: { unit: "text", columns: "list" }, entries: { columns: { label: "text", parts: "list" } }, may: TAKEAWAY },
  waterfall: { needs: { unit: "text", items: "list", total: "text" }, entries: { items: { label: "text", value: "number" } }, may: TAKEAWAY },
  timeline: { needs: { start: "date", weeks: "number", rows: "list" }, entries: { rows: { label: "text", from: "number", to: "number" } }, may: { band: { label: "text", from: "text", to: "text" }, milestone: { label: "text", week: "number" } } },
  proof: { needs: { items: "list" }, entries: { items: { value: "text", label: "text", text: "text" } } },
  reference: { needs: { quote: "text", who: "text", facts: "list" }, entries: { facts: { value: "text", label: "text" } } },
  team: { needs: { people: "list", groups: "list" }, entries: { people: { name: "text", role: "text", text: "text" }, groups: { value: "count", label: "text" } } },
  table: { needs: { columns: "list", rows: "list" } },
  checklist: { needs: { items: "list" }, entries: { items: { id: "text", ask: "text", answer: "text", status: "text" } } },
  /** Who signed what: worked out by the code from the claims the deck uses. */
  signed: { needs: {} },
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** How many characters fit where they are drawn: the page is laid out by code, so the file says only what the page has room for. */
const ROOM: Array<[path: RegExp, max: number]> = [
  [/^meta$/, 64],
  [/^subtitle$/, 60],
  [/^unit$/, 90],
  [/^aside$/, 190],
  [/^quote$/, 120],
  [/^takeaway\.value$/, 10],
  [/^takeaway\.text$/, 150],
  [/^figures\.\d+\.value$/, 11],
  [/^points\.\d+\.text$/, 120],
  [/^items\.\d+\.value$/, 16],
  [/^items\.\d+\.note$/, 26],
  [/^items\.\d+\.(label|ask|answer)$/, 60],
  [/^items\.\d+\.status$/, 14],
  [/^facts\.\d+\.value$/, 9],
  [/^rows\.\d+\.label$/, 34],
];

const isText = (v: unknown): boolean => (typeof v === "string" && v.trim() !== "") || typeof v === "number";

function fieldProblem(v: unknown, f: Field): string | null {
  if (f === "number") return typeof v === "number" && Number.isFinite(v) && v >= 0 ? null : "a number, in digits alone";
  if (f === "count") return /^\d{1,4}$/.test(String(v ?? "")) ? null : "a whole number";
  if (f === "list") return Array.isArray(v) && v.length ? null : "a list";
  if (f === "date") return /^\d{4}-\d{2}-\d{2}$/.test(dateText(v)) ? null : "a date like 2027-01-11";
  return isText(v) ? null : "text";
}

export const dateText = (v: unknown): string => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? ""));

/** Every value in an exhibit with its path (`items.0.label`; a list's own places count from 0). */
function walkExhibit(v: unknown, at: string, see: (at: string, v: unknown, key: string) => void): void {
  const down = (k: string, x: unknown) => {
    const p = at ? `${at}.${k}` : k;
    see(p, x, Array.isArray(v) ? "" : k);
    walkExhibit(x, p, see);
  };
  if (Array.isArray(v)) v.forEach((x, i) => down(String(i), x));
  else if (isObject(v) && !(v instanceof Date)) for (const [k, x] of Object.entries(v)) down(k, x);
}

const SLIDE_HEAD = /^##\s+(\d{1,2})\.\s+(.+?)\s*$/;
const MARKER = /\(([A-Z]\d+(?:\s*,\s*[A-Z]\d+)*)\)/g;

/**
 * The YAML under a slide's `- Exhibit:` line: every line indented under it,
 * dedented. It is not a fenced block because a deck is written inside a
 * draft-request block, and a fence there would end the draft.
 */
function exhibitBlock(body: string): string | null {
  const lines = body.split("\n");
  const at = lines.findIndex((l) => /^-\s*Exhibit:\s*$/.test(l));
  if (at < 0) return null;
  const under: string[] = [];
  for (const l of lines.slice(at + 1)) {
    if (l.trim() && !/^\s/.test(l)) break;
    under.push(l);
  }
  const depth = Math.min(...under.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)![0].length));
  return Number.isFinite(depth) ? under.map((l) => l.slice(depth)).join("\n").trimEnd() : null;
}

export function parseDeck(raw: string): { deck: Deck | null; problems: string[] } {
  const problems: string[] = [];
  const parsed = parseConcept(raw);
  if (!parsed) return { deck: null, problems: ["it has no front matter"] };
  const lines = parsed.body.split(/\r?\n/);
  const slides: Slide[] = [];
  const starts = lines.flatMap((l, i) => (SLIDE_HEAD.test(l) ? [i] : []));
  if (!starts.length) return { deck: null, problems: ["it has no slides: each is a heading like `## 3. The finding, in one sentence`"] };
  starts.forEach((at, k) => {
    const [, num, title] = SLIDE_HEAD.exec(lines[at]!)!;
    const n = Number(num);
    const body = lines.slice(at + 1, starts[k + 1] ?? lines.length).join("\n");
    const where = `slide ${n}`;
    if (n !== k + 1) problems.push(`${where}: slides are numbered 1, 2, 3 in order (this is number ${k + 1})`);
    const section = (/^-\s*Section:\s*(.+)$/m.exec(body)?.[1] ?? "").trim().replace(/^(["'])(.*)\1$/, "$2");
    const rests = /^-\s*Rests on:\s*(.+(?:\n\s+.+)*)$/m.exec(body)?.[1] ?? "";
    const claims = [...new Set([...rests.matchAll(MARKER)].flatMap((m) => m[1]!.split(/\s*,\s*/)))];
    const block = exhibitBlock(body);
    if (block === null) return void problems.push(`${where}: no exhibit (a line \`- Exhibit:\` and, indented under it, its YAML with a kind)`);
    let ex: unknown;
    try {
      ex = parseYaml(block);
    } catch (err) {
      return void problems.push(`${where}: its exhibit is not YAML (${(err instanceof Error ? err.message : String(err)).split("\n")[0]}); quote a text that holds a colon`);
    }
    if (!isObject(ex) || typeof ex.kind !== "string") return void problems.push(`${where}: its exhibit has no kind`);
    const shape = Object.hasOwn(EXHIBITS, ex.kind) ? EXHIBITS[ex.kind] : undefined;
    if (!shape) return void problems.push(`${where}: no exhibit called ${ex.kind} (there is ${Object.keys(EXHIBITS).join(", ")})`);
    for (const [key, f] of Object.entries(shape.needs)) {
      const bad = fieldProblem(ex[key], f);
      if (bad) problems.push(`${where}: a ${ex.kind} needs \`${key}\` (${bad})`);
    }
    for (const [list, keys] of Object.entries(shape.entries ?? {})) {
      if (!Array.isArray(ex[list])) continue;
      (ex[list] as unknown[]).forEach((entry, i) => {
        for (const [key, f] of Object.entries(keys)) {
          const bad = fieldProblem(isObject(entry) ? entry[key] : undefined, f);
          if (bad) problems.push(`${where}: ${list}[${i + 1}] needs \`${key}\` (${bad})`);
        }
      });
    }
    for (const [part, keys] of Object.entries(shape.may ?? {})) {
      if (ex[part] === undefined || ex[part] === null) continue;
      for (const [key, f] of Object.entries(keys)) {
        const bad = fieldProblem(isObject(ex[part]) ? (ex[part] as Record<string, unknown>)[key] : undefined, f);
        if (bad) problems.push(`${where}: \`${part}\` needs \`${key}\` (${bad})`);
      }
    }
    if (ex.kind === "stack" && Array.isArray(ex.columns)) {
      ex.columns.forEach((c: unknown, i: number) => {
        const parts = isObject(c) && Array.isArray(c.parts) ? c.parts : [];
        parts.forEach((x: unknown, k: number) => {
          for (const [key, f] of [["label", "text"], ["value", "number"]] as const) {
            const bad = fieldProblem(isObject(x) ? x[key] : undefined, f);
            if (bad) problems.push(`${where}: columns[${i + 1}].parts[${k + 1}] needs \`${key}\` (${bad})`);
          }
        });
      });
    }
    if (ex.kind === "table" && Array.isArray(ex.columns) && Array.isArray(ex.rows)) {
      const wide = ex.columns.length;
      ex.rows.forEach((r: unknown, i: number) => {
        if (!Array.isArray(r) || r.length !== wide || !r.every(isText)) problems.push(`${where}: rows[${i + 1}] must be a list of ${wide} texts, one for each column`);
      });
    }
    walkExhibit(ex, "", (at, v, key) => {
      // `{ value: 20,000 }` is read as 20 and a key called 000.
      if (/^\d+$/.test(key) && !Array.isArray(v) && at.endsWith(`.${key}`) && v === null) problems.push(`${where}: a number is written without separators in the exhibit (20000), or in quotes ("20,000"): \`${at}\` is not a field`);
    });
    slides.push({ n, title: title!.replace(/\[\^[^\]]+\]/g, "").trim(), section, claims, exhibit: ex as Exhibit });
  });
  return { deck: { title: String(parsed.frontmatter.title ?? "Untitled"), date: dateText(parsed.frontmatter.date), slides }, problems };
}

// ── figures ────────────────────────────────────────────────────────────────

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// Capitalised, short or whole: "14 May" is a date, and "all 14 may be fixed" is not.
const MONTH = "(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\b\\.?";
const DAY_MONTH = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}(?:,?\\s+(\\d{4}))?`, "g");
const MONTH_DAY = new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!,?\\d)(?:,?\\s+(\\d{4}))?`, "g");
const MONTH_YEAR = new RegExp(`\\b${MONTH}\\s+(\\d{4})\\b`, "g");
const DATE_ISO = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const WORDS: Record<string, number> = Object.fromEntries("two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ").map((w, i) => [w, i + 2]));
const TENS: Record<string, number> = Object.fromEntries("thirty forty fifty sixty seventy eighty ninety".split(" ").map((w, i) => [w, (i + 3) * 10]));
const WORD = new RegExp(`\\b(${Object.keys(WORDS).join("|")})\\b`, "gi");
const PER = "(?:%|percent(?:age)?\\b|per[\\s-]cent\\b|pct\\b)";
const PERCENT = new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)[\\s-]*${PER}`, "gi");
const PERCENT_WORD = new RegExp(`\\b(${[...Object.keys(WORDS), ...Object.keys(TENS)].join("|")})[\\s-]+${PER}`, "gi");
/** "1 416 000", or "€80 000": thousands parted by spaces. */
const SPACED = /(?<![\w.,])(?:\d{1,3}(?:[ \u00a0\u202f]\d{3}){2,}|(?<=€\s?)\d{1,3}[ \u00a0\u202f]\d{3})(?![\d,.]*\d)/g;
/** A number with whatever is written onto it: "14,000", "€80k", "1.416 million", "W27", "24h", "3x". */
const NUMBER = /([A-Za-z]*)(\d[\d,]*(?:\.\d+)?)(\s?(?:million|billion|thousand)\b|[A-Za-z×][\w×]*)?/g;
const TIMES: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, mn: 1e6, million: 1e6, bn: 1e9, billion: 1e9 };
/** Letters that may be written onto a number without changing it. */
const UNITS = /^(?:h|hrs?|d|w|wks?|st|nd|rd|th)$/i;
const two = (n: number | string) => String(n).padStart(2, "0");
const monthOf = (name: string) => two(MONTHS.indexOf(name.slice(0, 3)) + 1);

export interface Figure {
  /** As it is written on the slide. */
  text: string;
  /** What it is compared by: `1416000`, `p:40`, `d:08-09`, `d:2027-08-09`, `m:2027-01`, or `x:3x` for a form that is only itself. */
  key: string;
}

/** Every figure and date in a text. A date is one figure, however it is written. */
export function figuresIn(text: string): Figure[] {
  const out: Figure[] = [];
  const take = (from: string, re: RegExp, key: (...g: string[]) => string): string =>
    from.replace(re, (m: string, ...g: unknown[]) => {
      out.push({ text: m.trim(), key: key(...(g as string[])) });
      return " ; ";
    });
  const day = (d: string, mo: string, y?: string) => `d:${y ? `${y}-` : ""}${monthOf(mo)}-${two(d)}`;
  let rest = take(text, DATE_ISO, (y, mo, d) => `d:${y}-${mo}-${d}`);
  rest = take(rest, DAY_MONTH, (d, mo, y) => day(d!, mo!, y));
  rest = take(rest, MONTH_YEAR, (mo, y) => `m:${y}-${monthOf(mo!)}`);
  rest = take(rest, MONTH_DAY, (mo, d, y) => day(d!, mo!, y));
  // A percentage is held to a percentage: "40 percent" is not vouched for by 40 of anything.
  rest = take(rest, PERCENT, (n) => `p:${Number(n!.replace(/,/g, ""))}`);
  rest = take(rest, PERCENT_WORD, (w) => `p:${WORDS[w!.toLowerCase()] ?? TENS[w!.toLowerCase()]}`);
  rest = take(rest, SPACED, () => "");
  for (const f of out) if (f.key === "") f.key = String(Number(f.text.replace(/\D/g, "")));
  // A claim id (A5) is a marker and not a figure.
  for (const m of rest.replace(MARKER, " ").matchAll(NUMBER)) {
    const [whole, before = "", digits = "", after = ""] = m;
    const n = Number(digits.replace(/,/g, ""));
    const unit = after.trim();
    const shown = whole.replace(/,$/, "").trim();
    if (!Number.isFinite(n)) continue;
    if (before && !/^(?:w|wk|week)$/i.test(before)) out.push({ text: shown, key: `x:${shown.toLowerCase()}` });
    else if (!unit || UNITS.test(unit)) out.push({ text: shown, key: String(n) });
    else if (TIMES[unit.toLowerCase()]) out.push({ text: shown, key: String(Math.round(n * TIMES[unit.toLowerCase()]!)) });
    else out.push({ text: shown, key: `x:${shown.toLowerCase()}` });
  }
  return out;
}

/** What a text can vouch for: its figures, numbers it spells as words, and each date also as its day, its month and its year. */
function vouches(text: string): Set<string> {
  const keys = new Set<string>();
  for (const m of text.matchAll(WORD)) keys.add(String(WORDS[m[1]!.toLowerCase()]));
  // "None returned an error" is what a slide may print as 0. A plain "no" is not: it is in every text.
  if (/\b(?:none|zero)\b/i.test(text)) keys.add("0");
  for (const f of figuresIn(text)) {
    keys.add(f.key);
    const d = /^d:(\d{4})-(\d{2})-(\d{2})$/.exec(f.key);
    if (d) {
      keys.add(`d:${d[2]}-${d[3]}`);
      keys.add(`m:${d[1]}-${d[2]}`);
      keys.add(String(Number(d[1])));
    }
    const m = /^m:(\d{4})-\d{2}$/.exec(f.key);
    if (m) keys.add(String(Number(m[1])));
  }
  return keys;
}

/** Keys that place a thing on the slide and are not printed on it. */
const LAYOUT = new Set(["kind", "mark", "muted", "from", "to", "week", "weeks"]);

/** What the page prints of an exhibit; a timeline's start is where its axis begins, and is drawn as months. */
const printedExhibit = (s: Slide): string[] => slideTexts(s.exhibit.kind === "timeline" ? { ...s, exhibit: { ...s.exhibit, start: undefined } } : s).slice(1);

/** Every text a slide prints: its title and what its exhibit says. */
export function slideTexts(s: Slide): string[] {
  const out: string[] = [s.title];
  const walk = (v: unknown, key: string): void => {
    if (v === null || v === undefined || typeof v === "boolean" || LAYOUT.has(key)) return;
    if (typeof v === "number") out.push(v.toLocaleString("en-US", { maximumFractionDigits: 6 }));
    else if (v instanceof Date) out.push(dateText(v));
    else if (typeof v === "string") out.push(v);
    else if (Array.isArray(v)) v.forEach((x) => walk(x, ""));
    else if (isObject(v)) for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk(s.exhibit, "");
  // The cover's `from` is the firm, and a timeline's band is said in dates: both are printed.
  if (s.exhibit.kind === "cover" && isText(s.exhibit.from)) out.push(String(s.exhibit.from));
  if (isObject(s.exhibit.band)) for (const k of ["from", "to"]) if (isText(s.exhibit.band[k])) out.push(String(s.exhibit.band[k]));
  return out;
}

// ── the lineage behind a slide ─────────────────────────────────────────────

export interface ClaimNode {
  id: string;
  owner: PersonId;
  file: string;
  text: string;
  evidence: string;
  argument: string;
  limits: string;
  /** Claims its evidence names, in any of the three files. */
  uses: string[];
  /** Records its evidence cites, by their path in the team brain, or `words:<file>#<id>` for a person's own word. */
  records: string[];
  signed: { by: string; at: string } | null;
}

export interface RecordNode {
  id: string;
  /** Whose brain it came from; `client` for the request and its answers, `team` for the rest of the team's own files. */
  owner: PersonId | "client" | "team";
  title: string;
  asOf: string;
  text: string;
  /** Set when the record changed after a claim cited it. */
  changed?: { was: string; now: string };
}

export interface Lineage {
  claims: Map<string, ClaimNode>;
  records: Map<string, RecordNode>;
  /** The whole text of each claims file section, for figures its limits hold. */
  sections: Map<string, string>;
}

const rowsOf = (c: Concept): Array<Record<string, unknown>> =>
  (Array.isArray(c.frontmatter.sources) ? c.frontmatter.sources : []).filter(isObject);

const plain = (s: string | null | undefined): string => String(s ?? "").replace(/\[\^[^\]]+\]/g, "").replace(/\s+/g, " ").trim();
const named = (s: string): string[] => [...new Set([...s.matchAll(MARKER)].flatMap((m) => m[1]!.split(/\s*,\s*/)))];

/** The claims and records of the three owners, as the team brain holds them now. */
export function lineageOf(team: Bundle): Lineage {
  const claims = new Map<string, ClaimNode>();
  const records = new Map<string, RecordNode>();
  const sections = new Map<string, string>();
  const index = lineageIndex(team);
  const changed = new Set<string>();

  const record = (rel: string): string | null => {
    if (records.has(rel)) return rel;
    const c = getConcept(team, rel);
    if (!c) return null;
    const owner = /^evidence\/(\w+)\//.exec(rel)?.[1];
    records.set(rel, {
      id: rel,
      owner: owner && PEOPLE.some((p) => p.id === owner) ? (owner as PersonId) : /\/(rfp|inventory|addendum[\w-]*)\.md$/.test(rel) ? "client" : "team",
      title: String(c.frontmatter.title ?? rel),
      asOf: dateText(c.frontmatter.date),
      text: c.body,
    });
    return rel;
  };

  for (const p of PEOPLE) {
    const c = getConcept(team, `${PURSUIT}/${p.claimsFile}`);
    if (!c) continue;
    for (const e of upstream(team, c, index)) if (e.target && isFlagged(e) && e.via === null) changed.add(e.target);
    const sources = new Map(rowsOf(c).map((r) => [String(r.id), r]));
    const mine = currentVerifications(c.frontmatter).filter((v) => v.by === `human:${p.id}`).at(-1);
    for (const s of claimSectionsOf(c)) {
      const evidence = s.evidence.join(" ");
      const recs: string[] = [];
      const uses = named(evidence);
      for (const id of [...new Set(s.ids)]) {
        const src = sources.get(id);
        if (!src || typeof src.resource !== "string") continue;
        const target = resolvePathField(team, c.relPath, src.resource);
        const took = claimIdsOf(src);
        if (target && took.length) {
          // A claims file: its claims are named in the text, and when the text names none of them, all it says it took.
          if (!took.some((x) => uses.includes(x))) uses.push(...took);
          continue;
        }
        if (target) {
          const rel = record(target);
          if (rel) recs.push(rel);
        } else {
          const key = `words:${p.id}#${id}`;
          records.set(key, { id: key, owner: p.id, title: `${p.first}'s own word`, asOf: dateText(src["x-animamesh-read-at"]), text: src.resource });
          recs.push(key);
        }
      }
      claims.set(s.id, {
        id: s.id,
        owner: p.id,
        file: c.relPath,
        text: plain(s.text),
        evidence: plain(evidence),
        argument: plain(s.argument),
        limits: plain(s.limits),
        uses: uses.filter((id) => id !== s.id),
        records: recs,
        signed: mine ? { by: p.name, at: String(mine.at instanceof Date ? mine.at.toISOString() : mine.at) } : null,
      });
      sections.set(s.id, wholeSection(s, c, team));
    }
  }
  for (const rel of changed) {
    const r = records.get(rel);
    const c = getConcept(team, rel);
    if (!r || !c) continue;
    const history = c.frontmatter["x-animamesh-history"];
    const last = Array.isArray(history) ? history.filter(isObject).at(-1) : undefined;
    r.changed = { was: String(last?.was ?? ""), now: plain(c.body.split(/\n{2,}/).find((x) => x.trim() && !x.trim().startsWith("#")) ?? "").split(/(?<=\.)\s/)[0] ?? "" };
  }
  return { claims, records, sections };
}

/** A claim's own words, limits included, plus the text of what its limits and `serves` cite. */
function wholeSection(s: ClaimSection, c: Concept, team: Bundle): string {
  const cited = [...new Set([...s.limitsIds, ...s.servesIds])].flatMap((id) => {
    const src = rowsOf(c).find((r) => String(r.id) === id);
    const target = typeof src?.resource === "string" ? resolvePathField(team, c.relPath, src.resource) : null;
    const t = target && !claimIdsOf(src!).length ? getConcept(team, target) : null;
    return t ? [t.body] : [];
  });
  return [s.text, ...s.evidence, s.argument, s.limits, s.serves, ...cited].filter(Boolean).join("\n");
}

/** A claim and every claim under it, nearest first. */
export function claimsUnder(lin: Lineage, ids: readonly string[]): string[] {
  const seen: string[] = [];
  const queue = [...ids];
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.includes(id) || !lin.claims.has(id)) continue;
    seen.push(id);
    queue.push(...lin.claims.get(id)!.uses);
  }
  return seen;
}

export function recordsUnder(lin: Lineage, ids: readonly string[]): string[] {
  return [...new Set(claimsUnder(lin, ids).flatMap((id) => lin.claims.get(id)!.records))];
}

function vouchedBy(lin: Lineage, ids: readonly string[]): Set<string> {
  const keys = new Set<string>();
  for (const id of claimsUnder(lin, ids)) for (const k of vouches(lin.sections.get(id) ?? "")) keys.add(k);
  for (const rel of recordsUnder(lin, ids)) for (const k of vouches(lin.records.get(rel)!.text)) keys.add(k);
  return keys;
}

/**
 * Figures and dates of a proposal that no claim it takes holds, and neither
 * does the client's own request: each with the line it is in. The day a
 * record was written, or a claims file signed, is bookkeeping and stands.
 */
export function looseFigures(raw: string, team: Bundle): string[] {
  const c = parseConcept(raw);
  if (!c) return [];
  const lin = lineageOf(team);
  const took = asList(c.frontmatter.sources).filter(isObject).flatMap(claimIdsOf);
  const keys = new Set<string>();
  const add = (text: string) => vouches(text).forEach((k) => keys.add(k));
  for (const id of claimsUnder(lin, took)) add(lin.sections.get(id) ?? "");
  for (const rel of recordsUnder(lin, took)) add(lin.records.get(rel)!.asOf ?? "");
  for (const n of lin.claims.values()) if (n.signed) add(n.signed.at.slice(0, 10));
  for (const f of ["rfp.md", "inventory.md", "addendum-1.md"]) add(getConcept(team, `${PURSUIT}/${f}`)?.body ?? "");
  const out = new Map<string, string>();
  for (const line of c.body.replace(/^\s*\[\^[^\]\s[]+\]:.*$/gm, "").replace(/\[\^[^\]\s[]+\]/g, "").split("\n")) {
    // A claim's id is a marker wherever it stands.
    for (const f of figuresIn(line.replace(/\b[ACQ]\d{1,3}\b/g, " "))) if (!keys.has(f.key) && !out.has(f.key)) out.set(f.key, `${f.text} ("${plain(line).slice(0, 80)}")`);
  }
  return [...out.values()];
}

// ── the rule every slide is held to ────────────────────────────────────────

/** Texts longer than the place they are drawn in. */
function tooLong(s: Slide): string[] {
  const out = s.title.length > 110 ? [`slide ${s.n}: its title has ${s.title.length} characters, more than two lines (110)`] : [];
  walkExhibit(s.exhibit, "", (at, v) => {
    const room = ROOM.find(([re]) => re.test(at));
    if (room && (typeof v === "string" || typeof v === "number") && String(v).length > room[1]) out.push(`slide ${s.n}: \`${at}\` has ${String(v).length} characters and the page has room for ${room[1]}`);
  });
  return out;
}

/** What is wrong with a deck, in words its author can act on; empty when it may enter the team brain. */
export function deckProblems(raw: string, team: Bundle): string[] {
  const { deck, problems } = parseDeck(raw);
  if (!deck || problems.length) return problems;
  const lin = lineageOf(team);
  const used = [...new Set(deck.slides.flatMap((s) => s.claims))];
  // The front matter is what lineage reads: a page may rest on no claim that the file does not say it took.
  const took = new Set(asList(parseConcept(raw)?.frontmatter.sources).filter(isObject).flatMap(claimIdsOf));
  const untold = used.filter((id) => lin.claims.has(id) && !took.has(id));
  if (untold.length) problems.push(`its pages rest on ${untold.join(", ")}, which its sources do not name: add ${untold.length > 1 ? "them" : "it"} to \`x-animamesh-claims\` of the claims file ${untold.length > 1 ? "they come" : "it comes"} from`);
  // The small line above a title names the part of the request it answers, so the request vouches for it too.
  const request = vouches(getConcept(team, `${PURSUIT}/rfp.md`)?.body ?? "");
  for (const s of deck.slides) {
    const where = `slide ${s.n}`;
    const signed = s.exhibit.kind === "signed";
    const printed = [s.section, ...slideTexts(s)].join("\n");
    const ids = printed.match(MARKER);
    if (ids) problems.push(`${where} prints ${ids[0]}: claim ids go on its \`Rests on\` line, never on the page`);
    const iso = [s.title, ...printedExhibit(s)].join("\n").match(DATE_ISO);
    if (iso) problems.push(`${where} prints ${iso[0]}: write a date in words (9 August 2027)`);
    const inSection = figuresIn(s.section).filter((f) => !request.has(f.key));
    if (signed) {
      const known = vouchedBy(lin, used);
      const loose = [...inSection, ...figuresIn(s.title)].filter((f) => !known.has(f.key)).map((f) => f.text);
      if (loose.length) problems.push(`${where} says ${loose.join(", ")}, and no claim in the deck or record behind one holds ${loose.length > 1 ? "them" : "it"}`);
      continue;
    }
    if (!s.claims.length) problems.push(`${where} names no claim it rests on`);
    const missing = s.claims.filter((id) => !lin.claims.has(id));
    if (missing.length) problems.push(`${where} rests on ${missing.join(", ")}, which no claims file has`);
    const known = vouchedBy(lin, s.claims);
    const loose = [...new Map([...slideTexts(s).flatMap(figuresIn), ...inSection].filter((f) => !known.has(f.key)).map((f) => [f.key, f.text])).values()];
    if (loose.length) problems.push(`${where} says ${loose.join(", ")}, and no claim it rests on (${s.claims.join(", ") || "none"}) or record behind them holds ${loose.length > 1 ? "them" : "it"}`);
    if (s.exhibit.kind === "timeline") {
      const rows = s.exhibit.rows as Array<{ from: number; to: number }>;
      const ends = new Set(rows.map((r) => r.to));
      for (const r of rows) {
        if (r.to > (s.exhibit.weeks as number) || r.from < 1 || r.from > r.to) problems.push(`${where}: a bar from week ${r.from} to ${r.to} does not fit a plan of ${String(s.exhibit.weeks)} weeks`);
        if (!known.has(String(r.to))) problems.push(`${where} ends a bar in week ${r.to}, which no claim it rests on holds`);
        if (r.from !== 1 && !ends.has(r.from - 1)) problems.push(`${where} starts a bar in week ${r.from}, which is neither the start nor the week after another bar ends`);
      }
    }
    const stone = s.exhibit.kind === "timeline" ? (s.exhibit.milestone as { label: string; week: number } | undefined) : undefined;
    if (stone) {
      // The marker stands at the end of its week, and the date beside it has to be that day.
      const at = new Date(Date.parse(`${dateText(s.exhibit.start)}T12:00:00Z`) + stone.week * 7 * 86_400_000).toISOString().slice(0, 10);
      if (!known.has(String(stone.week)) || stone.week > (s.exhibit.weeks as number)) problems.push(`${where} puts its milestone at week ${stone.week}, which no claim it rests on holds`);
      for (const f of figuresIn(String(stone.label))) if (f.key.startsWith("d:") && !at.endsWith(f.key.slice(2))) problems.push(`${where} says ${f.text} at the end of week ${stone.week}, which is ${at}`);
    }
    if (s.exhibit.kind === "stack") {
      for (const c of s.exhibit.columns as Array<{ label: string; parts: Array<{ value: number }> }>) {
        const sum = c.parts.reduce((a, p) => a + p.value, 0);
        if (c.parts.length > 1 && !known.has(String(sum))) problems.push(`${where}: "${c.label}" adds up to ${sum.toLocaleString("en-US")}, which no claim it rests on holds`);
      }
    }
    if (s.exhibit.kind === "waterfall") {
      const sum = (s.exhibit.items as Array<{ value: number }>).reduce((a, i) => a + i.value, 0);
      if (!known.has(String(sum))) problems.push(`${where}: its steps add up to ${sum.toLocaleString("en-US")}, which no claim it rests on holds`);
    }
  }
  return [...problems, ...deck.slides.flatMap(tooLong)];
}

// ── the model the screen draws ─────────────────────────────────────────────

export interface SlideModel extends Slide {
  /** The foot of the page: whose claims, and the records behind them. */
  source: string;
  owners: PersonId[];
  records: string[];
  /** Records under this slide that changed after the claims cited them. */
  changed: string[];
  /** Each figure on the slide as it is printed there, and the claim that holds it. */
  figures: Array<Figure & { claim: string }>;
}

export interface DeckModel {
  title: string;
  date: string;
  slides: SlideModel[];
  claims: ClaimNode[];
  records: Array<Omit<RecordNode, "text"> & { text?: string }>;
  /** When a fact changed under the deck: what lineage named, and which pages were then redone. Filled in from the run's events. */
  change?: { pages: number[]; redone: number[]; record: string; was: string; now: string };
  signed: Array<{ id: PersonId; name: string; job: string; at: string; claims: string[]; records: number; part: string }>;
}

/** The pages that differ between two versions of a deck. */
export function pagesChanged(before: string, after: string): number[] {
  const a = new Map((parseDeck(before).deck?.slides ?? []).map((s) => [s.n, JSON.stringify(s)]));
  return (parseDeck(after).deck?.slides ?? []).filter((s) => a.get(s.n) !== JSON.stringify(s)).map((s) => s.n);
}

const listOf = (items: string[]): string => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

export function deckModel(team: Bundle): DeckModel | null {
  const c = getConcept(team, DECK_PATH);
  if (!c) return null;
  const { deck } = parseDeck(`---\ntitle: ${JSON.stringify(String(c.frontmatter.title ?? ""))}\ndate: "${dateText(c.frontmatter.date)}"\n---\n${c.body}`);
  if (!deck) return null;
  const lin = lineageOf(team);
  const used = [...new Set(deck.slides.flatMap((s) => s.claims))].filter((id) => lin.claims.has(id));
  const slides = deck.slides.map((s): SlideModel => {
    const ids = s.exhibit.kind === "signed" ? used : s.claims.filter((id) => lin.claims.has(id));
    const recs = recordsUnder(lin, ids);
    const under = claimsUnder(lin, ids);
    const owners = PEOPLE.map((p) => p.id).filter((id) => under.some((x) => lin.claims.get(x)!.owner === id) || recs.some((r) => lin.records.get(r)!.owner === id));
    const figures: SlideModel["figures"] = [];
    for (const f of slideTexts(s).flatMap(figuresIn)) {
      if (figures.some((x) => x.text === f.text)) continue;
      const by = under.find((id) => vouches(plainOf(lin, id)).has(f.key)) ?? under.find((id) => vouches(lin.sections.get(id) ?? "").has(f.key)) ?? under.find((id) => lin.claims.get(id)!.records.some((r) => vouches(lin.records.get(r)!.text).has(f.key)));
      if (by) figures.push({ ...f, claim: by });
    }
    return { ...s, claims: ids, owners, records: recs, changed: s.exhibit.kind === "signed" ? [] : recs.filter((r) => lin.records.get(r)!.changed), figures, source: sourceLine(lin, ids) };
  });
  return {
    title: deck.title,
    date: deck.date,
    slides,
    claims: claimsUnder(lin, used).map((id) => lin.claims.get(id)!),
    records: recordsUnder(lin, used).map((id) => {
      const { text, ...r } = lin.records.get(id)!;
      // A person's own word is quoted on the screen: what they said, without the name and date in front.
      return { ...r, ...(id.startsWith("words:") ? { text: text.replace(/^[^:]{1,40}:\s*/, "") } : {}) };
    }),
    signed: PEOPLE.map((p) => {
      const mine = used.filter((id) => lin.claims.get(id)!.owner === p.id);
      const at = mine.map((id) => lin.claims.get(id)!.signed?.at).find(Boolean) ?? "";
      return { id: p.id, name: p.name, job: p.job, part: p.part, at, claims: mine, records: recordsUnder(lin, used).filter((r) => lin.records.get(r)!.owner === p.id).length };
    }),
  };
}

/** What a claim says itself, and nothing it cites. */
export const wordsOf = (lin: Lineage, id: string): string => {
  const n = lin.claims.get(id);
  return n ? [n.text, n.evidence, n.argument, n.limits].filter(Boolean).join("\n") : "";
};

const plainOf = (lin: Lineage, id: string): string => {
  const n = lin.claims.get(id)!;
  return `${n.text}\n${n.evidence}`;
};

/** "Source: Port Wren, 2025: the build log; Rate card for 2026. Signed by Tomas Reyes and Priya Nair." */
function sourceLine(lin: Lineage, ids: string[]): string {
  // The records the slide's own claims cite first, then what is under them; two are named and the rest counted.
  const direct = [...new Set(ids.flatMap((id) => lin.claims.get(id)!.records))];
  const all = [...new Set([...direct, ...recordsUnder(lin, ids)])].filter((r) => !r.startsWith("words:"));
  const titles = all.map((r) => lin.records.get(r)!.title);
  const shown = titles.slice(0, 2).join("; ") + (titles.length > 2 ? `; and ${titles.length - 2} other record${titles.length > 3 ? "s" : ""}` : "");
  const signers = PEOPLE.filter((p) => ids.some((id) => lin.claims.get(id)!.owner === p.id && lin.claims.get(id)!.signed)).map((p) => person(p.id).name);
  return `Source: ${shown || "the team's claims"}${signers.length ? `. Signed by ${listOf(signers)}` : ""}`;
}
