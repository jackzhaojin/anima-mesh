import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { chooseHarness, modelProvider, PAID_FROM, paidFrom, readyHarnesses } from "./provider.js";
import { EFFORTS, type Effort } from "../../src/providers/types.js";
import { runChecks } from "./checks.js";
import { judge } from "./judge.js";
import { buildReport, reportMarkdown, saveReport, seriesLine, SERIES_HEAD, type RunReport } from "./report.js";
import { Run, type Mode } from "./run.js";
import { ENGINE_ROOT, PEOPLE, type PersonId } from "./world.js";
import { startServer } from "./server.js";
import { deckPdf, record } from "./record.js";

/**
 * pnpm mesh-harness run [options]       play one run (or --repeat N) and check it
 * pnpm mesh-harness summary <run dir>   print a saved run's report
 * pnpm mesh-harness series [runs dir]   one line per saved run
 * pnpm mesh-harness serve [--port 4600]  watch or replay the saved runs in a browser
 * pnpm mesh-harness record <run>        film a run's two tabs as it replays
 * pnpm mesh-harness pdf <run>           the run's deck as a PDF
 *
 * Exit 0 only when every run passed every check (and, in ai mode, the
 * judge scored the proposal at or above the bar).
 */

const RUNS_DIR = path.join(ENGINE_ROOT, "test-harness/runs");

const USAGE = `usage:
  pnpm mesh-harness run [--mode scripted|ai] [--label <name>] [--repeat <n>]
                        [--cap <usd>] [--rounds <n>] [--no-edges] [--no-judge]
                        [--harness claude-agent-sdk|claude-agent-sdk-api-key]
                        [--model claude-sonnet-5-6] [--effort medium]
                        [--scripted-people priya,tomas] [--quiet]
                        [--serve [--port 4600]] [--pace <ms>]
  pnpm mesh-harness summary <run dir>
  pnpm mesh-harness series [<runs dir>]
  pnpm mesh-harness serve [--port 4600]
  pnpm mesh-harness record <run folder name> [--minutes 5] [--from review]
  pnpm mesh-harness pdf <run folder name>
  pnpm mesh-harness check-key [--harness <name>]   one tiny call per login

--serve opens the run in a browser (http://localhost:4600) and follows it
live; --pace slows each step of a scripted run so it can be watched.

ai mode reaches Claude through the Agent SDK, and the harness says who pays:
  claude-agent-sdk          CLAUDE_CODE_OAUTH_TOKEN  a Claude plan's usage limits
  claude-agent-sdk-api-key  ANTHROPIC_API_KEY        API credits
With no --harness it is the first of the two there is a credential for, in the
environment or in the engine's git-ignored .env.local or .env. Credentials are
never printed or saved. --cap (default 10) is counted at API prices whoever
pays. The direct API is there too: anthropic-api (the token) and
anthropic-api-key (the key).`;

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

/** Every option there is. One that is not here is a typing mistake, and an option nobody read could decide who pays. */
const FLAGS = [
  "mode", "label", "repeat", "cap", "rounds", "no-edges", "no-judge", "harness", "model", "effort", "scripted-people", "quiet",
  "serve", "port", "pace", "minutes", "from", "width", "height",
];

function parseArgs(argv: string[]): { flags: Map<string, string | true>; rest: string[] } {
  const flags = new Map<string, string | true>();
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--") continue; // some shells and package managers pass it on
    if (!a.startsWith("--")) {
      rest.push(a);
      continue;
    }
    const [k, v] = a.slice(2).split("=", 2) as [string, string | undefined];
    if (!FLAGS.includes(k)) throw new Error(`there is no option --${k} (there are: ${FLAGS.map((f) => `--${f}`).join(", ")})`);
    if (v !== undefined) flags.set(k, v);
    else if (argv[i + 1] !== undefined && !argv[i + 1]!.startsWith("--") && !["no-edges", "no-judge", "quiet", "serve"].includes(k)) flags.set(k, argv[++i]!);
    else flags.set(k, true);
  }
  return { flags, rest };
}

/** Said before anything is spent, so a run on the wrong bill can be stopped. */
const whoPays = (harness: string): string => `Real models: ${harness}, paid from ${PAID_FROM[paidFrom(harness)!]}`;

/**
 * What a real-model run may use when nobody says, at API prices. Whole runs have been worth up to $5.79; one whose
 * people asked for more rewrites stopped at the old $6 in the middle of the deck, with everything before it spent.
 */
const CAP_AI = 10;

/** A number of dollars, or a reason to stop before anything is spent. */
function dollars(flags: Map<string, string | true>, otherwise: number): number {
  const cap = Number(flags.get("cap") ?? otherwise);
  if (!Number.isFinite(cap) || cap <= 0 || flags.get("cap") === true) throw new Error(`--cap is a number of dollars above 0, not ${String(flags.get("cap"))}`);
  return cap;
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
  runsDir: string;
}): Promise<RunReport> {
  const name = `${stamp()}-${opts.label}`;
  const runDir = path.join(opts.runsDir, name);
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
    const provider = run.meter.wrap(modelProvider(opts.harness, opts.env, () => run.world.clock.date()), "judge");
    judgement = await judge(run.world, provider, opts.model, opts.effort);
  }
  const rep = buildReport(run, checks, judgement);
  saveReport(run, rep);
  console.log(`\n${reportMarkdown(rep).split("\n## Spend")[0]}`);
  console.log(`Saved: ${path.relative(process.cwd(), runDir)}`);
  return rep;
}

/** `at` is for a test: other logins, another runs folder, and an end to a server that has none. */
export async function main(argv: string[], at: { env?: Record<string, string | undefined>; runsDir?: string; until?: Promise<unknown> } = {}): Promise<number> {
  const logins = (): Record<string, string | undefined> => at.env ?? loadEnv();
  const runsDir = at.runsDir ?? RUNS_DIR;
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
    const dir = rest[0] ?? runsDir;
    const runs = existsSync(dir) ? readdirSync(dir).filter((d) => existsSync(path.join(dir, d, "report.json"))).sort() : [];
    console.log(SERIES_HEAD);
    for (const d of runs) console.log(seriesLine({ ...(JSON.parse(readFileSync(path.join(dir, d, "report.json"), "utf8")) as RunReport), label: d }));
    return 0;
  }
  if (cmd === "check-key") {
    const env = logins();
    // Every login there is, unless one is named: the default would only ever try the first.
    const ready = flags.has("harness") ? [] : readyHarnesses(env);
    const names = ready.length ? ready : [chooseHarness(env, flags.get("harness"))];
    const works = await Promise.all(
      names.map(async (harness) => {
        try {
          const r = await modelProvider(harness, env).run({ prompt: "Answer with the single word: ready", cwd: "/", model: String(flags.get("model") ?? "claude-sonnet-5-6"), effort: "low" });
          console.log(`${harness}: works, paid from ${PAID_FROM[paidFrom(harness)!]} (the model said "${r.text.trim().slice(0, 40)}")`);
          return true;
        } catch (err) {
          // The message never carries the credential itself.
          console.error(`${harness}: ${err instanceof Error ? err.message : String(err)}`);
          return false;
        }
      }),
    );
    return works.every(Boolean) ? 0 : 1;
  }
  if (cmd === "record") {
    const name = rest[0] ? path.basename(rest[0]) : undefined;
    if (!name) {
      console.error(USAGE);
      return 2;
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
    const env = logins();
    // With no login the page offers scripted runs only; a harness asked for by name must have its own.
    const real = flags.has("harness") || readyHarnesses(env).length ? chooseHarness(env, flags.get("harness")) : null;
    const capAi = dollars(flags, CAP_AI);
    // Each real-model run has a cap of its own, so only one goes at a time.
    let aiRunning = false;
    const server = await startServer(Number(flags.get("port") ?? 4600), runsDir, {
      modes: real ? ["scripted", "ai"] : ["scripted"],
      go: (mode) =>
        new Promise<string>((resolve, reject) => {
          const ai = mode === "ai";
          if (ai && aiRunning) return reject(new Error("a run with real models is still going: one at a time"));
          aiRunning ||= ai;
          playOne({
            mode: ai ? "ai" : "scripted",
            label: ai ? "live-ai" : "live",
            capUsd: ai ? capAi : 1,
            rounds: 3,
            edges: true,
            judge: true,
            harness: ai ? real! : "none",
            model: String(flags.get("model") ?? "claude-sonnet-5-6"),
            effort: "medium",
            scriptedPeople: [],
            quiet: true,
            paceMs: ai ? 0 : Number(flags.get("pace") ?? 700),
            env: ai ? env : {},
            onStart: resolve,
            runsDir,
          })
            .catch(reject)
            .finally(() => {
              if (ai) aiRunning = false;
            });
        }),
    });
    if (real) console.log(whoPays(real));
    console.log(`Progress: http://localhost:${server.port}/`);
    console.log(`Proposal: http://localhost:${server.port}/proposal`);
    console.log(`The deck: http://localhost:${server.port}/deck   (Ctrl+C to stop)`);
    await (at.until ?? new Promise(() => {}));
    await server.close();
    return 0;
  }
  if (cmd !== "run") {
    console.error(USAGE);
    return 2;
  }
  if (rest.length) {
    console.error(`run takes options only, not "${rest.join(" ")}"\n\n${USAGE}`);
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
  const repeat = Number(flags.get("repeat") ?? 1);
  if (!Number.isInteger(repeat) || repeat < 1) {
    console.error(`--repeat is a whole number from 1, not ${String(flags.get("repeat"))}`);
    return 2;
  }
  const capUsd = dollars(flags, mode === "ai" ? CAP_AI : 1);
  const base = String(flags.get("label") ?? mode);
  const reports: RunReport[] = [];
  const env = mode === "ai" ? logins() : {};
  const harness = mode === "ai" ? chooseHarness(env, flags.get("harness")) : "none";
  if (mode === "ai") console.log(whoPays(harness));
  const server = flags.has("serve") ? await startServer(Number(flags.get("port") ?? 4600)) : null;
  if (server) console.log(`Watch it: http://localhost:${server.port}/  (proposal: http://localhost:${server.port}/proposal)`);
  for (let i = 0; i < repeat; i++) {
    reports.push(
      await playOne({
        mode,
        label: repeat > 1 ? `${base}-${i + 1}` : base,
        capUsd,
        rounds: Number(flags.get("rounds") ?? 3),
        edges: !flags.has("no-edges"),
        judge: !flags.has("no-judge"),
        harness,
        model: String(flags.get("model") ?? "claude-sonnet-5-6"),
        effort,
        scriptedPeople,
        quiet: flags.has("quiet"),
        paceMs: Number(flags.get("pace") ?? 0) || 0,
        env,
        runsDir,
      }),
    );
  }
  if (repeat > 1) {
    const table = [SERIES_HEAD, ...reports.map(seriesLine)].join("\n");
    const good = reports.filter((r) => r.passed && r.goodProposal !== false).length;
    const out = `# Series ${base}: ${good} of ${repeat} good\n\n${table}\n`;
    mkdirSync(runsDir, { recursive: true });
    writeFileSync(path.join(runsDir, `${stamp()}-${base}-series.md`), out, "utf8");
    console.log(`\n${out}`);
  }
  const code = reports.every((r) => r.passed && r.goodProposal !== false) ? 0 : 1;
  if (server) {
    console.log(`\nThe page stays up at http://localhost:${server.port}/ for replays. Ctrl+C to stop.`);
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
