import { execFile } from "node:child_process";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { loadBundle } from "../../src/okf/bundle.js";
import { DECK_PATH, deckModel, pagesChanged, type DeckModel } from "./deck.js";
import { personView } from "./contribute.js";
import { ENGINE_ROOT, PEOPLE, PURSUIT, TEAM_DIR, World } from "./world.js";

/**
 * The demo screen: a small local web server over the saved runs.
 *
 *   /           Progress: phases, a progress bar with an estimate, one lane
 *               per person and one for the team's editor, claims landing as
 *               chips, refusals, signatures, the gate, the checks at the end.
 *   /proposal   The proposal and the three claims files as they fill in,
 *               each (C1) marker linked to its claim.
 *   /stage      The demo on one 1920 x 1080 screen: the run told as a
 *               story, ending on the deck.
 *   /talk       The same, for someone who talks over it: other scenes, the
 *               terminals under them, and every clip waits for the space bar.
 *   /deck       The deck the run made, full screen; any figure opens its
 *               lineage.
 *
 * All read the run's events.jsonl: live while a run writes it, or as a
 * replay of a finished run. Read-only, no dependencies, localhost only.
 */

export const RUNS_DIR = path.join(ENGINE_ROOT, "test-harness/runs");
const UI_DIR = path.join(ENGINE_ROOT, "test-harness/ui");

/** How much of a run each phase usually takes (a guess, refined by nothing yet): the progress bar's weights. */
export const PHASE_WEIGHTS: Record<string, number> = { claims: 30, edges: 6, review: 18, answer: 14, sign: 6, assemble: 14, deck: 16, fact: 4, refresh: 10, request: 6, send: 4 };

export const PHASE_LABELS: Record<string, string> = {
  claims: "Claims: each person drafts what they may say",
  edges: "Edge cases: four attempts the gate must refuse",
  review: "Review: each person's agent reviews another's claims",
  answer: "Answers: owners revise or answer the review",
  sign: "Sign-off: each owner signs their own claims",
  assemble: "Assembly: the editor writes the proposal from the claims",
  deck: "Deck: the same claims as slides, in Priya's winning format",
  fact: "A fact changes: Nora's open requests, 23 to 27",
  refresh: "Carried through: the claim, its signature, the pages",
  request: "The last check: every point of the request, answered or left out on purpose",
  send: "Send: the gate holds it for an approval",
};

const AGENTS: Record<string, string> = { priya: "Sol", tomas: "Kit", nora: "Wren" };

const SECTIONS = [
  { id: "5.1", title: "Understanding of Larkmoor's site and the people who use it", from: "C" },
  { id: "5.2", title: "Relevant experience, with a client Larkmoor may call", from: "Q" },
  { id: "5.3", title: "Approach and staffing", from: "A" },
  { id: "5.4", title: "Price", from: "Q" },
];

const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".jpg": "image/jpeg" };

/** The demo's voice clips and music, when someone has made them: never in git, and the demo plays without them. */
const VOICE_DIR = path.join(ENGINE_ROOT, "test-harness", "voice");

const data = (name: string): unknown => JSON.parse(readFileSync(path.join(ENGINE_ROOT, "test-harness/data", name), "utf8"));

export interface StoryLine {
  id: string;
  say: string;
  /** The line of the film's script whose moves this one takes over. */
  as?: string;
}
export interface StoryScene {
  id: string;
  part: string;
  page?: number;
  lines: StoryLine[];
  /** The talk only: the lines to stop after (and how long after, where 0.3 s is too late), and how long before the scene's end its way out begins. */
  hold?: Hold[];
  leave?: number;
}
type Hold = string | [string, number];
type TalkScene = Omit<StoryScene, "part"> | { use: string; hold?: Hold[]; leave?: number; swap?: Record<string, StoryLine> };

/** The talk's running order, with the scenes it takes from the film's script filled in. */
export function talkScript(): { title: string; scenes: StoryScene[] } {
  const film = data("story.json") as { scenes: StoryScene[] };
  const talk = data("talk.json") as { title: string; parts: Array<{ name: string; scenes: TalkScene[] }> };
  return {
    title: talk.title,
    scenes: talk.parts.flatMap((p) =>
      p.scenes.map((s) => {
        if (!("use" in s)) return { ...s, part: p.name };
        const { use, swap = {}, ...own } = s;
        const from = film.scenes.find((x) => x.id === use);
        if (!from) throw new Error(`talk.json: no scene ${use} in story.json`);
        return { ...from, ...own, part: p.name, lines: from.lines.map((l) => (swap[l.id] ? { ...swap[l.id]!, as: l.id } : l)) };
      }),
    ),
  };
}

/** The demo's script, or the talk's, with the times of each line's words when it has been voiced. */
function story(talk = false): unknown {
  const script = talk ? talkScript() : (data("story.json") as { scenes: StoryScene[] });
  const voice: Record<string, unknown> = {};
  for (const { id } of script.scenes.flatMap((s) => s.lines)) {
    const file = path.join(VOICE_DIR, `${id}.json`);
    if (/^[\w-]+$/.test(id) && existsSync(file) && existsSync(path.join(VOICE_DIR, `${id}.mp3`))) voice[id] = JSON.parse(readFileSync(file, "utf8"));
  }
  return { ...script, voice, music: existsSync(path.join(VOICE_DIR, "music.mp3")) };
}

function send(res: ServerResponse, status: number, body: string | Buffer, type = "application/json; charset=utf-8"): void {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
}

/** Only plain run folder names: no path ever leaves the runs folder. */
function runDir(runsDir: string, name: string | null): string | null {
  if (!name || !/^[\w-][\w.-]*$/.test(name) || name.includes("..")) return null;
  const dir = path.join(runsDir, name);
  return existsSync(path.join(dir, "events.jsonl")) ? dir : null;
}

export function listRuns(dir = RUNS_DIR): Array<{ name: string; label: string; mode: string; finished: boolean; passed: boolean | null; mtime: number }> {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((d) => existsSync(path.join(dir, d, "events.jsonl")))
    .map((d) => {
      const reportFile = path.join(dir, d, "report.json");
      const rep = existsSync(reportFile) ? (JSON.parse(readFileSync(reportFile, "utf8")) as { label: string; mode: string; passed: boolean }) : null;
      const first = readFileSync(path.join(dir, d, "events.jsonl"), "utf8").split("\n")[0];
      const start = first ? (JSON.parse(first) as { data?: { label?: string; mode?: string } }).data : undefined;
      return {
        name: d,
        label: rep?.label ?? start?.label ?? d,
        mode: rep?.mode ?? start?.mode ?? "?",
        finished: !!rep,
        passed: rep ? rep.passed : null,
        mtime: statSync(path.join(dir, d, "events.jsonl")).mtimeMs,
      };
    })
    .sort((a, b) => b.mtime - a.mtime);
}

export function readEvents(dir: string, since = 0): unknown[] {
  const lines = readFileSync(path.join(dir, "events.jsonl"), "utf8").split("\n").filter(Boolean);
  const out: unknown[] = [];
  for (const line of lines) {
    try {
      const e = JSON.parse(line) as { seq: number };
      if (e.seq >= since) out.push(e);
    } catch {
      // a line still being written: the next poll gets it
    }
  }
  return out;
}

/** Starting a run from the screen (the Go button): the modes offered, and how to start one. */
export interface Launcher {
  modes: string[];
  /** Start a run; resolves with its folder name as soon as it has one. */
  go(mode: string): Promise<string>;
}

/** What each person's brain holds: the records they share with the team, and how many they keep to themselves (a count, never a name). */
async function brainsOf(dir: string): Promise<Array<{ id: string; records: Array<{ file: string; title: string }>; kept: number }>> {
  return Promise.all(
    PEOPLE.map(async (p) => {
      const b = await loadBundle(path.join(dir, "brains", p.id, "bundle"));
      // What the engine's own export would hand the team: the share grant and the markings both count.
      const view = await personView(new World(dir), p.id);
      const mine = b.concepts.filter((c) => /^(evidence|personal|notes)\//.test(c.relPath) && !/(^|\/)index\.md$/.test(c.relPath) && c.frontmatter.type !== "person");
      const shared = mine.filter((c) => c.relPath.startsWith("evidence/") && view.shared.has(c.relPath));
      return {
        id: p.id,
        records: shared.filter((c) => !c.relPath.endsWith("/background.md")).map((c) => ({ file: path.posix.basename(c.relPath), title: String(c.frontmatter.title ?? c.relPath) })),
        kept: mine.length - shared.length,
      };
    }),
  );
}

/** The deck as the run left it, with what the run's events say about the fact that changed under it. */
async function deckOf(dir: string): Promise<DeckModel | null> {
  const model = deckModel(await loadBundle(path.join(dir, "brains", TEAM_DIR, "bundle")));
  if (!model) return null;
  type Ev = { kind: string; data?: { ok?: boolean; target?: string; content?: string; lineage?: boolean; pages?: number[]; record?: string; was?: string; now?: string } };
  const events = readEvents(dir) as Ev[];
  const flag = events.find((e) => e.data?.lineage)?.data;
  const decks = events.filter((e) => e.kind === "contribution" && e.data?.ok && e.data.target === DECK_PATH && e.data.content).map((e) => e.data!.content!);
  if (flag) model.change = { pages: flag.pages ?? [], redone: decks.length > 1 ? pagesChanged(decks.at(-2)!, decks.at(-1)!) : [], record: flag.record ?? "", was: flag.was ?? "", now: flag.now ?? "" };
  return model;
}

/** Run one of the engine's commands the way a person would: on its own, inside the brain's folder. */
function engine(brain: string, argv: readonly string[]): Promise<{ cmd: string; out: string }> {
  const tsx = pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href;
  return new Promise((resolve, reject) => {
    // It reads and prints: no key goes with it.
    const env = { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR };
    execFile(process.execPath, ["--import", tsx, path.join(ENGINE_ROOT, "src/cli.ts"), ...argv], { cwd: brain, env, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) reject(new Error(`anima-mesh ${argv.join(" ")}: ${stderr || err.message}`));
      else resolve({ cmd: `anima-mesh ${argv.join(" ")}`, out: stdout.trimEnd() });
    });
  });
}

export interface Under {
  real: unknown;
  shell: Record<"prompt" | "lineage" | "flagged", { cmd: string; out: string }>;
  files: Record<"buildLog" | "closeout", string>;
}
const underCache = new Map<string, Promise<Under>>();

/**
 * What the talk's terminals show (ui/under-text.js): the turns kept from a
 * run played by models, what the engine's own commands print on this run,
 * and two of its records. The commands are these and no others, and they
 * only read.
 */
export function underOf(dir: string): Promise<Under> {
  const key = `${dir} ${statSync(path.join(dir, "events.jsonl")).mtimeMs}`;
  let made = underCache.get(key);
  if (!made) {
    const team = path.join(dir, "brains", TEAM_DIR);
    const record = (p: string): string => readFileSync(path.join(team, "bundle/evidence", p), "utf8");
    made = Promise.all([
      engine(path.join(dir, "brains", "tomas"), ["prompt", "assistant"]),
      engine(team, ["okf", "lineage", `${path.posix.dirname(DECK_PATH)}/deck.md`, "--depth", "4"]),
      engine(team, ["okf", "lineage", "--flagged"]),
    ]).then(([prompt, lineage, flagged]) => ({
      real: data("real-run.json"),
      shell: { prompt, lineage, flagged },
      files: { buildLog: record("tomas/port-wren-2025-build-log.md"), closeout: record("priya/port-wren-2025-closeout.md") },
    }));
    // A failure is not kept: the next request tries again.
    made.catch(() => underCache.delete(key));
    underCache.set(key, made);
  }
  return made;
}

let launching: Promise<string> | null = null;

function handle(req: IncomingMessage, res: ServerResponse, runsDir: string, launcher?: Launcher): void {
  const url = new URL(req.url ?? "/", "http://localhost");
  const p = url.pathname;
  if (p === "/api/go") {
    if (req.method !== "POST" || !launcher) return send(res, 405, JSON.stringify({ error: "starting runs is not on for this screen" }));
    const mode = url.searchParams.get("mode") ?? "scripted";
    if (!launcher.modes.includes(mode)) return send(res, 400, JSON.stringify({ error: `mode ${mode} is not available here` }));
    if (launching) return send(res, 409, JSON.stringify({ error: "a run is already starting" }));
    launching = launcher.go(mode);
    launching.then(
      (run) => send(res, 200, JSON.stringify({ run })),
      (err) => send(res, 500, JSON.stringify({ error: err instanceof Error ? err.message : String(err) })),
    ).finally(() => (launching = null));
    return;
  }
  if (p === "/api/meta") {
    return send(
      res,
      200,
      JSON.stringify({
        people: PEOPLE.map((x) => ({ id: x.id, name: x.name, first: x.first, job: x.job, letter: x.letter, claimsFile: x.claimsFile, agent: AGENTS[x.id], reviews: x.reviews })),
        pursuit: PURSUIT,
        weights: PHASE_WEIGHTS,
        labels: PHASE_LABELS,
        sections: SECTIONS,
        go: launcher?.modes ?? [],
      }),
    );
  }
  if (p === "/api/runs") return send(res, 200, JSON.stringify(listRuns(runsDir)));
  if (p === "/api/events") {
    const dir = runDir(runsDir, url.searchParams.get("run"));
    if (!dir) return send(res, 404, JSON.stringify({ error: "no such run" }));
    const since = Number(url.searchParams.get("since") ?? 0) || 0;
    return send(res, 200, JSON.stringify({ events: readEvents(dir, since), finished: existsSync(path.join(dir, "report.json")) }));
  }
  if (p === "/api/deck" || p === "/api/brains" || p === "/api/under") {
    const dir = runDir(runsDir, url.searchParams.get("run"));
    if (!dir) return send(res, 404, JSON.stringify({ error: "no such run" }));
    const work: Promise<unknown> = p === "/api/brains" ? brainsOf(dir) : p === "/api/under" ? underOf(dir) : deckOf(dir);
    work.then(
      (m) => (m ? send(res, 200, JSON.stringify(m)) : send(res, 404, JSON.stringify({ error: "this run has no deck" }))),
      (err) => send(res, 500, JSON.stringify({ error: err instanceof Error ? err.message : String(err) })),
    );
    return;
  }
  if (p === "/api/story") return send(res, 200, JSON.stringify(story(url.searchParams.has("talk"))));
  if (/^\/voice\/[\w-]+\.mp3$/.test(p)) {
    const file = path.join(VOICE_DIR, path.basename(p));
    return existsSync(file) ? send(res, 200, readFileSync(file), TYPES[".mp3"]!) : send(res, 404, "not found", "text/plain");
  }
  const pages: Record<string, string> = { "/": "index.html", "/proposal": "proposal.html", "/stage": "stage.html", "/talk": "stage.html", "/deck": "deck.html" };
  const page = pages[p] ?? (p.startsWith("/ui/") ? p.slice(4) : null);
  if (page && /^(fonts\/)?[\w-][\w.-]*$/.test(page)) {
    const file = path.join(UI_DIR, page);
    if (existsSync(file)) return send(res, 200, readFileSync(file), TYPES[path.extname(file)] ?? "text/plain");
  }
  send(res, 404, "not found", "text/plain");
}

export function startServer(port: number, runsDir = RUNS_DIR, launcher?: Launcher): Promise<{ port: number; close: () => Promise<void> }> {
  const server = createServer((req, res) => {
    try {
      handle(req, res, runsDir, launcher);
    } catch (err) {
      send(res, 500, JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
    }
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        port: typeof addr === "object" && addr ? addr.port : port,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}
