import type { Bundle, Concept } from "./bundle-core.js";
import { asOfDate } from "./facts.js";
import { generatedAt } from "./trust.js";

/**
 * When to dream (v3.2.2, docs/dreaming.md "When to dream"). A dream page is
 * final: a later dream never adds to it. So a topic dreams once, after it
 * has settled, and these labels say which topics have. Code only labels,
 * from dates and links; the dream skill decides, and the person's own ask
 * always wins. Pure and Workers-safe: the hub's first beat of the month
 * reads the same labels.
 *
 * - recent: settled less than `settleDays` ago, still ahead (an event in
 *   the future), or linked from ops/focus.md, ops/nags.md,
 *   ops/watch-list.md, or a calendar row dated today or later.
 * - finished: settled at least `settleDays` ago.
 * - old: settled over a year ago. It dreams like a finished topic for now.
 * - undated: no date on its notes or its folder; the agent decides.
 */

/** Days after a topic settles before it is finished (`dream.settleDays` in a brain's config). */
export const DEFAULT_SETTLE_DAYS = 30;
/** A topic settled this many days ago or more is old. */
export const OLD_AFTER_DAYS = 365;

export type DreamAge = "recent" | "finished" | "old" | "undated";

export interface TopicTiming {
  /** The candidates' folder, as the plan groups them (`a/b/`). */
  folder: string;
  notes: number;
  words: number;
  /** The later of its newest note's date and its folder's date (the event), or null. */
  settledOn: string | null;
  /** Days from `settledOn` to today; negative while the topic is still ahead. */
  days: number | null;
  age: DreamAge;
  /** The ops files that still link the topic: open, so recent whatever its age. */
  openIn: string[];
  /** For a topic recent by date: the first day it counts as finished. */
  finishesOn: string | null;
}

export interface DreamTiming {
  today: string;
  settleDays: number;
  topics: TopicTiming[];
}

const DAY_MS = 86_400_000;
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The UTC instant of a yyyy-mm-dd, or null when it is not a real day. */
function dayMs(day: string): number | null {
  const m = ISO_DAY.exec(day);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(t).toISOString().slice(0, 10) === day ? t : null;
}

function addDays(day: string, n: number): string {
  return new Date(dayMs(day)! + n * DAY_MS).toISOString().slice(0, 10);
}

const later = (a: string | null, b: string | null): string | null => (a === null ? b : b === null ? a : a > b ? a : b);

/** A note's own date: its `date`, else a yyyy-mm-dd its file name starts with, else the day of `generated.at`. */
export function noteDate(c: Concept): string | null {
  const own = asOfDate(c.frontmatter);
  if (own && dayMs(own) !== null) return own;
  const name = /^(\d{4}-\d{2}-\d{2})/.exec(c.relPath.replace(/^.*\//, ""))?.[1];
  if (name && dayMs(name) !== null) return name;
  const at = generatedAt(c.frontmatter);
  return at === null ? null : new Date(at).toISOString().slice(0, 10);
}

/** The date of the deepest folder named `yyyy-mm-dd-...` around a path (an event's folder), or null. */
export function folderDate(relPath: string): string | null {
  const segments = relPath.split("/").slice(0, -1).reverse();
  for (const s of segments) {
    const d = /^(\d{4}-\d{2}-\d{2})(?:-|$)/.exec(s)?.[1];
    if (d && dayMs(d) !== null) return d;
  }
  return null;
}

/** A posix path with `.` and `..` folded; null when it climbs out of the bundle. */
function normalize(p: string): string | null {
  const out: string[] = [];
  for (const part of p.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!out.length) return null;
      out.pop();
    } else out.push(part);
  }
  return out.join("/");
}

const LINK_RE = /\]\(([^)\s]+)(?:\s+"[^"]*")?\)|`([^`\s]+)`/g;

/** The bundle paths a line links to: markdown link targets and backticked paths, read from the file's folder and from the bundle root. */
function lineTargets(fromRel: string, line: string, bundleDir: string): string[] {
  const out = new Set<string>();
  const dir = fromRel.includes("/") ? fromRel.slice(0, fromRel.lastIndexOf("/")) : "";
  for (const m of line.matchAll(LINK_RE)) {
    let t = (m[1] ?? m[2] ?? "").replace(/[#?].*$/, "");
    if (!t || /^[a-z][a-z0-9+.-]*:/i.test(t)) continue;
    if (m[2] !== undefined && !t.includes("/") && !t.endsWith(".md")) continue;
    const fromRoot = t.startsWith("/");
    t = t.replace(/^\/+/, "");
    if (t.startsWith(`${bundleDir}/`)) out.add(normalize(t.slice(bundleDir.length + 1)) ?? "");
    if (!fromRoot && dir) {
      const rel = normalize(`${dir}/${t}`);
      if (rel !== null) out.add(rel);
    }
    const root = normalize(t);
    if (root !== null) out.add(root);
  }
  out.delete("");
  return [...out];
}

/** The ops files whose links keep a topic open; a calendar row counts only when it carries a date today or later. */
export const OPEN_FILES = ["ops/focus.md", "ops/nags.md", "ops/watch-list.md", "ops/calendar.md"];

/**
 * What each ops file links, as bundle paths. A link names the note itself,
 * or its own folder (`folder/` or `folder/index.md`); a link to a folder
 * further up opens nothing, so an area's index never holds a whole area.
 */
export function openLinks(bundle: Bundle, today: string, bundleDir = "bundle"): Map<string, string[]> {
  const byFile = new Map<string, string[]>();
  for (const rel of OPEN_FILES) {
    const c = bundle.concepts.find((x) => x.relPath === rel);
    if (!c) continue;
    const targets: string[] = [];
    for (const line of c.body.split("\n")) {
      if (rel === "ops/calendar.md") {
        // a row's own dates, not the dates inside the paths it links
        const dates = [...line.replace(LINK_RE, " ").matchAll(/\b(\d{4}-\d{2}-\d{2})\b/g)].map((m) => m[1]!);
        if (!dates.some((d) => dayMs(d) !== null && d >= today)) continue;
      }
      targets.push(...lineTargets(rel, line, bundleDir));
    }
    if (targets.length) byFile.set(rel, targets);
  }
  return byFile;
}

function opens(target: string, note: string): boolean {
  const t = target.replace(/\/+$/, "");
  const folder = note.includes("/") ? note.slice(0, note.lastIndexOf("/")) : "";
  return t === note || (folder !== "" && (t === folder || t === `${folder}/index.md`));
}

/**
 * Label each folder of candidates. `notes` are the plan's candidates with
 * their words; the topic is their folder, as the plan prints them.
 */
export function dreamTiming(
  bundle: Bundle,
  notes: ReadonlyArray<{ path: string; folder: string; words: number }>,
  opts: { today: string; settleDays?: number; bundleDir?: string },
): DreamTiming {
  const settleDays = opts.settleDays ?? DEFAULT_SETTLE_DAYS;
  const links = openLinks(bundle, opts.today, opts.bundleDir);
  const byPath = new Map(bundle.concepts.map((c) => [c.relPath, c]));
  const topics = new Map<string, TopicTiming>();
  for (const n of notes) {
    const t = topics.get(n.folder) ?? { folder: n.folder, notes: 0, words: 0, settledOn: null, days: null, age: "undated" as DreamAge, openIn: [], finishesOn: null };
    t.notes++;
    t.words += n.words;
    const c = byPath.get(n.path);
    t.settledOn = later(t.settledOn, later(c ? noteDate(c) : null, folderDate(n.path)));
    for (const [file, targets] of links) if (!t.openIn.includes(file) && targets.some((x) => opens(x, n.path))) t.openIn.push(file);
    topics.set(n.folder, t);
  }
  const todayMs = dayMs(opts.today);
  for (const t of topics.values()) {
    t.openIn.sort();
    if (t.settledOn !== null && todayMs !== null) t.days = Math.round((todayMs - dayMs(t.settledOn)!) / DAY_MS);
    if (t.openIn.length) t.age = "recent";
    else if (t.days === null) t.age = "undated";
    else if (t.days < settleDays) {
      t.age = "recent";
      t.finishesOn = addDays(t.settledOn!, settleDays);
    } else t.age = t.days >= OLD_AFTER_DAYS ? "old" : "finished";
  }
  return { today: opts.today, settleDays, topics: [...topics.values()].sort((a, b) => a.folder.localeCompare(b.folder)) };
}

/** A brain's `dream.settleDays`: a whole number of days from 1 to 3650, else the default (with the reason). */
export function settleDaysOf(config: { dream?: { settleDays?: unknown } } | undefined): { days: number; problem?: string } {
  const v = config?.dream?.settleDays;
  if (v === undefined) return { days: DEFAULT_SETTLE_DAYS };
  if (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 3650) return { days: v };
  return { days: DEFAULT_SETTLE_DAYS, problem: `dream.settleDays must be a whole number of days from 1 to 3650; using ${DEFAULT_SETTLE_DAYS}` };
}

/** One line for a topic's label, as the plan prints it. */
export function describeTiming(t: TopicTiming): string {
  if (t.openIn.length) return `recent: open in ${t.openIn.join(", ")}`;
  if (t.age === "undated") return "undated: no date on its notes or its folder; your call";
  if (t.days! < 0) return `recent: settles ${t.settledOn}, ${-t.days!} day(s) ahead; finished on ${t.finishesOn}`;
  if (t.age === "recent") return `recent: settled ${t.settledOn}, ${t.days} day(s) ago; finished on ${t.finishesOn}`;
  return `${t.age}: settled ${t.settledOn}, ${t.days} day(s) ago`;
}
