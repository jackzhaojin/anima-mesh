import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { resolveProvider } from "../../src/providers/index.js";
import { EFFORTS, type Effort } from "../../src/providers/types.js";
import { runChecks } from "./checks.js";
import { judge } from "./judge.js";
import { buildReport, reportMarkdown, saveReport, seriesLine, SERIES_HEAD, type RunReport } from "./report.js";
import { Run, type Mode } from "./run.js";
import { ENGINE_ROOT, PEOPLE, TEAM_DIR, type PersonId } from "./world.js";
import { startServer } from "./server.js";
import { makeClips } from "./clips.js";
import { checkFilm } from "./film-check.js";
import { deckPdf, record, recordStage } from "./record.js";
import { DECK_PATH } from "./deck.js";

/**
 * pnpm mesh-harness run [options]       play one run (or --repeat N) and check it
 * pnpm mesh-harness summary <run dir>   print a saved run's report
 * pnpm mesh-harness series [runs dir]   one line per saved run
 * pnpm mesh-harness serve [--port 4600]  the demo screen over the saved runs
 * pnpm mesh-harness record <run>        film the demo screen (--talk: the talk), or --screen tabs for the two working tabs
 * pnpm mesh-harness check-film <run> <film>.mp4   does a film of the demo hold up?
 * pnpm mesh-harness clips <run> <film>.mp4        the talk as a folder: a page and an MP4 for each press of the space bar
 * pnpm mesh-harness pdf <run>           the run's deck as a PDF
 *
 * Exit 0 only when every run passed every check (and, in ai mode, the
 * judge scored the proposal at or above the bar).
 */

const RUNS_DIR = path.join(ENGINE_ROOT, "test-harness/runs");

const USAGE = `usage:
  pnpm mesh-harness run [--mode scripted|ai] [--label <name>] [--repeat <n>]
                        [--cap <usd>] [--rounds <n>] [--no-edges] [--no-judge]
                        [--harness anthropic-api|anthropic-api-key]
                        [--model claude-sonnet-5-5] [--effort medium]
                        [--scripted-people priya,tomas] [--quiet]
                        [--serve [--port 4600]] [--pace <ms>]
  pnpm mesh-harness summary <run dir>
  pnpm mesh-harness series [<runs dir>]
  pnpm mesh-harness serve [--port 4600]
  pnpm mesh-harness record <run folder name> [--talk] [--from <s> --to <s>] [--out <name>.mp4] [--sound <film>.mp4]
  pnpm mesh-harness record <run folder name> --screen tabs [--minutes 5] [--from review]
  pnpm mesh-harness check-film <run folder name> <film>.mp4 [--talk]
  pnpm mesh-harness clips <run folder name> <film of the talk>.mp4 [--slices] [--out <folder>]
  pnpm mesh-harness pdf <run folder name>

--serve opens the demo screen (http://localhost:4600) and watches the run
live; --pace slows each step of a scripted run so it can be watched.

ai mode reads CLAUDE_CODE_OAUTH_TOKEN (harness anthropic-api) or
ANTHROPIC_API_KEY (anthropic-api-key) from the environment or from the
engine's git-ignored .env.local or .env; with no --harness it uses the
token if there is one, else the key. Keys are never printed or saved.
  pnpm mesh-harness check-key   one tiny call, to prove the key works`;

/** process.env, with the engine's git-ignored .env.local and .env filling what it lacks. Values are never printed. */
function loadEnv(): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env };
  for (const name of [".env.local", ".env"]) {
    const file = path.join(ENGINE_ROOT, name);
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const m = /^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
      if (!m || env[m[1]!]) continue;
      env[m[1]!] = m[2]!.replace(/^(['"])(.*)\1$/, "$2");
    }
  }
  return env;
}

/** The harness to reach the model with, when none is named: the subscription token if there is one, else the API key. */
function defaultHarness(env: Record<string, string | undefined>): string {
  if (env.CLAUDE_CODE_OAUTH_TOKEN) return "anthropic-api";
  if (env.ANTHROPIC_API_KEY) return "anthropic-api-key";
  return "anthropic-api";
}

function parseArgs(argv: string[]): { flags: Map<string, string | true>; rest: string[] } {
  const flags = new Map<string, string | true>();
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith("--")) {
      rest.push(a);
      continue;
    }
    const [k, v] = a.slice(2).split("=", 2) as [string, string | undefined];
    if (v !== undefined) flags.set(k, v);
    else if (argv[i + 1] !== undefined && !argv[i + 1]!.startsWith("--") && !["no-edges", "no-judge", "quiet", "serve", "talk", "slices"].includes(k)) flags.set(k, argv[++i]!);
    else flags.set(k, true);
  }
  return { flags, rest };
}

/** A run folder's start: `2026-12-20-213045`, the ISO date with its dashes, then the time (UTC). */
function stamp(): string {
  return new Date().toISOString().replace(/\..*$/, "").replace("T", "-").replace(/:/g, "");
}

async function playOne(opts: {
  mode: Mode;
  label: string;
  capUsd: number;
  rounds: number;
  edges: boolean;
  judge: boolean;
  harness: string;
  model: string;
  effort: Effort;
  scriptedPeople: PersonId[];
  quiet: boolean;
  paceMs: number;
  env: Record<string, string | undefined>;
  /** Told the run's folder as soon as it exists (the screen's Go button). */
  onStart?: (name: string) => void;
}): Promise<RunReport> {
  const name = `${stamp()}-${opts.label}`;
  const runDir = path.join(RUNS_DIR, name);
  mkdirSync(runDir, { recursive: true });
  const run = new Run({
    mode: opts.mode,
    label: opts.label,
    runDir,
    capUsd: opts.capUsd,
    edges: opts.edges,
    maxRounds: opts.rounds,
    model: opts.model,
    effort: opts.effort,
    harness: opts.harness,
    env: opts.env,
    scriptedPeople: opts.scriptedPeople,
    log: opts.quiet ? () => {} : (l) => console.log(l),
    ...(opts.paceMs ? { paceMs: opts.paceMs } : {}),
  });
  opts.onStart?.(name);
  await run.play();
  const checks = await runChecks(run);
  let judgement;
  if (opts.mode === "ai" && opts.judge) {
    const provider = run.meter.wrap(resolveProvider(opts.harness, { env: opts.env }), "judge");
    judgement = await judge(run.world, provider, opts.model, opts.effort);
  }
  const rep = buildReport(run, checks, judgement);
  saveReport(run, rep);
  console.log(`\n${reportMarkdown(rep).split("\n## Spend")[0]}`);
  console.log(`Saved: ${path.relative(process.cwd(), runDir)}`);
  return rep;
}

export async function main(argv: string[]): Promise<number> {
  const [cmd, ...args] = argv;
  const { flags, rest } = parseArgs(args);
  if (cmd === "summary") {
    const dir = rest[0];
    if (!dir || !existsSync(path.join(dir, "report.json"))) {
      console.error(`no report.json in ${dir ?? "(nothing given)"}\n\n${USAGE}`);
      return 2;
    }
    const rep = JSON.parse(readFileSync(path.join(dir, "report.json"), "utf8")) as RunReport;
    console.log(reportMarkdown(rep));
    return rep.passed ? 0 : 1;
  }
  if (cmd === "series") {
    const dir = rest[0] ?? RUNS_DIR;
    const runs = existsSync(dir) ? readdirSync(dir).filter((d) => existsSync(path.join(dir, d, "report.json"))).sort() : [];
    console.log(SERIES_HEAD);
    for (const d of runs) console.log(seriesLine({ ...(JSON.parse(readFileSync(path.join(dir, d, "report.json"), "utf8")) as RunReport), label: d }));
    return 0;
  }
  if (cmd === "check-key") {
    const env = loadEnv();
    const harness = String(flags.get("harness") ?? defaultHarness(env));
    const provider = resolveProvider(harness, { env });
    try {
      provider.assertConfigured();
      const r = await provider.run({ prompt: "Answer with the single word: ready", cwd: "/", model: String(flags.get("model") ?? "claude-sonnet-5-5"), effort: "low" });
      console.log(`${harness}: the key works (the model said "${r.text.trim().slice(0, 40)}")`);
      return 0;
    } catch (err) {
      // The message never carries the key itself.
      console.error(`${harness}: ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
  }
  if (cmd === "record") {
    const name = rest[0] ? path.basename(rest[0]) : undefined;
    if (!name) {
      console.error(USAGE);
      return 2;
    }
    const hasDeck = existsSync(path.join(RUNS_DIR, name, "brains", TEAM_DIR, "bundle", DECK_PATH));
    const screen = String(flags.get("screen") ?? (hasDeck ? "stage" : "tabs"));
    if (screen === "stage") {
      if (!hasDeck) {
        console.error(`${name} has no deck in its team brain; --screen tabs films its two working tabs`);
        return 2;
      }
      for (const f of await recordStage(name, { talk: flags.has("talk"), ...(flags.has("from") ? { from: Number(flags.get("from")) } : {}), ...(flags.has("to") ? { to: Number(flags.get("to")) } : {}), ...(flags.has("sound") ? { sound: path.basename(String(flags.get("sound"))) } : {}), ...(flags.has("out") ? { out: path.basename(String(flags.get("out"))) } : {}), log: (l) => console.log(l) })) console.log(`Saved: ${path.relative(process.cwd(), f)}`);
      return 0;
    }
    const files = await record(name, {
      minutes: Number(flags.get("minutes") ?? 5),
      width: Number(flags.get("width") ?? 1600),
      height: Number(flags.get("height") ?? 1000),
      ...(typeof flags.get("from") === "string" ? { from: String(flags.get("from")) } : {}),
      log: (l) => console.log(l),
    });
    for (const f of files) console.log(`Saved: ${path.relative(process.cwd(), f)}`);
    return 0;
  }
  if (cmd === "check-film") {
    if (!rest[0] || !rest[1]) {
      console.error(USAGE);
      return 2;
    }
    const checks = await checkFilm(path.basename(rest[0]), rest[1], flags.has("talk"));
    for (const c of checks) console.log(`${c.skipped ? "SKIP" : c.ok ? "PASS" : "FAIL"}  ${c.id}: ${c.detail}`);
    return checks.every((c) => c.ok) ? 0 : 1;
  }
  if (cmd === "clips") {
    if (!rest[0] || !rest[1]) {
      console.error(USAGE);
      return 2;
    }
    console.log(`Saved: ${path.relative(process.cwd(), await makeClips(rest[0], rest[1], { slices: flags.has("slices"), ...(flags.has("out") ? { out: String(flags.get("out")) } : {}), log: (l) => console.log(l) }))}`);
    return 0;
  }
  if (cmd === "pdf") {
    const name = rest[0] ? path.basename(rest[0]) : undefined;
    if (!name) {
      console.error(USAGE);
      return 2;
    }
    console.log(`Saved: ${path.relative(process.cwd(), await deckPdf(name))}`);
    return 0;
  }
  if (cmd === "serve") {
    const env = loadEnv();
    const aiReady = !!(env.CLAUDE_CODE_OAUTH_TOKEN || env.ANTHROPIC_API_KEY);
    const server = await startServer(Number(flags.get("port") ?? 4600), RUNS_DIR, {
      modes: aiReady ? ["scripted", "ai"] : ["scripted"],
      go: (mode) =>
        new Promise<string>((resolve, reject) => {
          const ai = mode === "ai";
          playOne({
            mode: ai ? "ai" : "scripted",
            label: ai ? "live-ai" : "live",
            capUsd: Number(flags.get("cap") ?? (ai ? 6 : 1)),
            rounds: 3,
            edges: true,
            judge: true,
            harness: String(flags.get("harness") ?? defaultHarness(env)),
            model: String(flags.get("model") ?? "claude-sonnet-5-5"),
            effort: "medium",
            scriptedPeople: [],
            quiet: true,
            paceMs: ai ? 0 : Number(flags.get("pace") ?? 700),
            env: ai ? env : {},
            onStart: resolve,
          }).catch(reject);
        }),
    });
    console.log(`The talk:     http://localhost:${server.port}/talk   (space for the next clip)`);
    console.log(`The demo:     http://localhost:${server.port}/stage  (plays by itself; the deck alone: http://localhost:${server.port}/deck)`);
    console.log(`Working tabs: http://localhost:${server.port}/  and http://localhost:${server.port}/proposal. Ctrl+C to stop.`);
    await new Promise(() => {});
  }
  if (cmd !== "run") {
    console.error(USAGE);
    return 2;
  }
  const mode = (flags.get("mode") ?? "scripted") as Mode;
  if (mode !== "scripted" && mode !== "ai") {
    console.error(`--mode is scripted or ai\n\n${USAGE}`);
    return 2;
  }
  const effort = String(flags.get("effort") ?? "medium") as Effort;
  if (!EFFORTS.includes(effort)) {
    console.error(`--effort is one of ${EFFORTS.join(", ")}`);
    return 2;
  }
  const scriptedPeople = String(flags.get("scripted-people") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean) as PersonId[];
  for (const p of scriptedPeople) {
    if (!PEOPLE.some((x) => x.id === p)) {
      console.error(`--scripted-people: no person ${p} (priya, tomas, nora)`);
      return 2;
    }
  }
  const repeat = Math.max(1, Number(flags.get("repeat") ?? 1));
  const base = String(flags.get("label") ?? mode);
  const reports: RunReport[] = [];
  const env = mode === "ai" ? loadEnv() : {};
  const server = flags.has("serve") ? await startServer(Number(flags.get("port") ?? 4600)) : null;
  if (server) console.log(`Demo screen: http://localhost:${server.port}/  (proposal: http://localhost:${server.port}/proposal)`);
  for (let i = 0; i < repeat; i++) {
    reports.push(
      await playOne({
        mode,
        label: repeat > 1 ? `${base}-${i + 1}` : base,
        capUsd: Number(flags.get("cap") ?? (mode === "ai" ? 6 : 1)),
        rounds: Number(flags.get("rounds") ?? 3),
        edges: !flags.has("no-edges"),
        judge: !flags.has("no-judge"),
        harness: String(flags.get("harness") ?? defaultHarness(env)),
        model: String(flags.get("model") ?? "claude-sonnet-5-5"),
        effort,
        scriptedPeople,
        quiet: flags.has("quiet"),
        paceMs: Number(flags.get("pace") ?? 0) || 0,
        env,
      }),
    );
  }
  if (repeat > 1) {
    const table = [SERIES_HEAD, ...reports.map(seriesLine)].join("\n");
    const good = reports.filter((r) => r.passed && r.goodProposal !== false).length;
    const out = `# Series ${base}: ${good} of ${repeat} good\n\n${table}\n`;
    mkdirSync(RUNS_DIR, { recursive: true });
    writeFileSync(path.join(RUNS_DIR, `${stamp()}-${base}-series.md`), out, "utf8");
    console.log(`\n${out}`);
  }
  const code = reports.every((r) => r.passed && r.goodProposal !== false) ? 0 : 1;
  if (server) {
    console.log(`\nThe demo screen stays up at http://localhost:${server.port}/ for replays. Ctrl+C to stop.`);
    await new Promise(() => {});
  }
  return code;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(2);
    },
  );
}
