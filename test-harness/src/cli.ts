import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { resolveProvider } from "../../src/providers/index.js";
import { EFFORTS, type Effort } from "../../src/providers/types.js";
import { runChecks } from "./checks.js";
import { judge } from "./judge.js";
import { buildReport, reportMarkdown, saveReport, seriesLine, SERIES_HEAD, type RunReport } from "./report.js";
import { Run, type Mode } from "./run.js";
import { ENGINE_ROOT, PEOPLE, type PersonId } from "./world.js";

/**
 * pnpm mesh-harness run [options]       play one run (or --repeat N) and check it
 * pnpm mesh-harness summary <run dir>   print a saved run's report
 * pnpm mesh-harness series [runs dir]   one line per saved run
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
  pnpm mesh-harness summary <run dir>
  pnpm mesh-harness series [<runs dir>]

ai mode reads CLAUDE_CODE_OAUTH_TOKEN (harness anthropic-api) or
ANTHROPIC_API_KEY (anthropic-api-key) from the environment or from the
engine's git-ignored .env.local or .env. Without --harness, the subscription
token is used when present, otherwise the API key. Keys are never printed or
saved.`;

/** process.env, with .env.local then .env filling what it lacks. Values are never printed. */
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
    else if (argv[i + 1] !== undefined && !argv[i + 1]!.startsWith("--") && !["no-edges", "no-judge", "quiet"].includes(k)) flags.set(k, argv[++i]!);
    else flags.set(k, true);
  }
  return { flags, rest };
}

function stamp(): string {
  return new Date().toISOString().replace(/[-:]/g, "").replace(/\..*$/, "").replace("T", "-");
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
  env: Record<string, string | undefined>;
}): Promise<RunReport> {
  const runDir = path.join(RUNS_DIR, `${stamp()}-${opts.label}`);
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
  });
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
  const env = mode === "ai" ? loadEnv() : {};
  const harness = String(
    flags.get("harness") ?? (!env["CLAUDE_CODE_OAUTH_TOKEN"] && env["ANTHROPIC_API_KEY"] ? "anthropic-api-key" : "anthropic-api"),
  );
  const reports: RunReport[] = [];
  for (let i = 0; i < repeat; i++) {
    reports.push(
      await playOne({
        mode,
        label: repeat > 1 ? `${base}-${i + 1}` : base,
        capUsd: Number(flags.get("cap") ?? (mode === "ai" ? 6 : 1)),
        rounds: Number(flags.get("rounds") ?? 3),
        edges: !flags.has("no-edges"),
        judge: !flags.has("no-judge"),
        harness,
        model: String(flags.get("model") ?? "claude-sonnet-5-5"),
        effort,
        scriptedPeople,
        quiet: flags.has("quiet"),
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
  return reports.every((r) => r.passed && r.goodProposal !== false) ? 0 : 1;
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
