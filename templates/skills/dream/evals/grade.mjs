#!/usr/bin/env node
// The dream skill's deterministic grader (v3.2, 05-dream-skill-and-evals.md).
//
//   node templates/skills/dream/evals/grade.mjs <run dir> [--fixture <name>]
//
// <run dir>/outputs/ is the brain after the dream; the untouched fixture is
// evals/fixtures/<name>/ (the name comes from the `eval-<name>` folder above
// the run, or --fixture). It runs the engine's own gates - `okf dream check`
// against the fixture, `validate` in the plain okf profile, `okf lineage
// --flagged --json` before and after - and counts files and words. Results
// go into <run dir>/grading.json as skill-creator expects: expectations
// with `text`, `passed`, `evidence`. Judgment assertions (needles,
// faithfulness, citation support, amplify, split, readability) are the
// grader subagent's; it appends to the same file.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const engine = process.env.ANIMA_MESH_ENGINE ? path.resolve(process.env.ANIMA_MESH_ENGINE) : path.resolve(here, "..", "..", "..", "..");

function cli(args) {
  // The checkout's current source when it has one (a leftover build never wins), else its build.
  const src = path.join(engine, "src", "cli.ts");
  const tsx = path.join(engine, "node_modules", "tsx", "dist", "cli.mjs");
  const argv = existsSync(src) && existsSync(tsx) ? [tsx, src, ...args] : [path.join(engine, "dist", "cli.js"), ...args];
  const r = spawnSync(process.execPath, argv, { encoding: "utf8", maxBuffer: 2 ** 28 });
  return { code: r.status ?? 1, out: r.stdout ?? "", err: r.stderr ?? "" };
}

function json(args) {
  const r = cli(args);
  try {
    return { ...r, data: JSON.parse(r.out) };
  } catch {
    return { ...r, data: null };
  }
}

const args = process.argv.slice(2);
const runDir = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--fixture");
if (!runDir) {
  console.error("usage: grade.mjs <run dir> [--fixture <name>]");
  process.exit(2);
}
const fixtureFlag = args.indexOf("--fixture");
const fixtureName =
  fixtureFlag !== -1 ? args[fixtureFlag + 1] : path.resolve(runDir).split(path.sep).find((s) => s.startsWith("eval-"))?.slice("eval-".length);
// --fixture takes a fixture name, or a path to a fixture folder (for tests).
const fixture = fixtureName ? (fixtureName.includes(path.sep) ? path.resolve(fixtureName) : path.join(here, "fixtures", fixtureName)) : null;
const outputs = path.join(path.resolve(runDir), "outputs");
if (!fixture || !existsSync(fixture) || !existsSync(path.join(outputs, "animamesh.config.json"))) {
  console.error(`grade.mjs: need ${outputs} (the brain after the dream) and the fixture ${fixture ?? "(name unknown: pass --fixture)"}`);
  process.exit(2);
}

const expectations = [];
const expect = (text, passed, evidence) => expectations.push({ text, passed: Boolean(passed), evidence });

// 1. The engine's gate.
const check = json(["okf", "dream", "check", "--instance", outputs, "--baseline", fixture, "--json"]);
const rules = new Map((check.data?.rules ?? []).map((r) => [r.id, r]));
const failed = (ids) => ids.flatMap((id) => (rules.get(id)?.fails ?? []).map((f) => `${id}: ${f}`));
const gateFails = (check.data?.gates ?? []).filter((g) => g.status === "fail").map((g) => `${g.id}: ${g.details.join("; ")}`);
expect(
  "okf dream check passes",
  check.code === 0 && check.data?.ok === true,
  check.data ? (check.data.ok ? `pages ${check.data.pages.join(", ")}; absorbed ${check.data.absorbed.length}` : [...failed([...rules.keys()]), ...gateFails].join(" | ").slice(0, 2000)) : `no JSON from okf dream check (exit ${check.code}): ${check.err.slice(0, 500)}`,
);
const pages = check.data?.pages ?? [];
const absorbed = check.data?.absorbed ?? [];
const ruleExpect = (text, ids) => {
  const f = failed(ids);
  expect(text, check.data !== null && f.length === 0, f.length ? f.join(" | ").slice(0, 2000) : `rules ${ids.join(", ")} pass`);
};
ruleExpect("No file deleted; every absorbed note retired with a successor (or a pruning reason)", ["D1", "D2", "D3", "D4"]);
ruleExpect("Every history entry of the absorbed notes is on the dream page, and each note's date is the as-of on its prior entry", ["D11", "D12"]);
ruleExpect("The dream page's markings cover the union of the absorbed notes' markings", ["D10"]);
ruleExpect("Nothing the plan excludes was retired or edited", ["D13"]);
ruleExpect("Evidence edges keep the earliest as-of the absorbed notes relied on", ["D12a"]);

// 2. do-not-absorb: every working note in the fixture was absorbed.
if (path.basename(fixture) === "do-not-absorb") {
  const tmp = mkdtempSync(path.join(tmpdir(), "dream-grade-plan-"));
  const plan = json(["okf", "dream", "plan", "--instance", fixture, "--json", "--baseline-out", path.join(tmp, "base")]);
  rmSync(tmp, { recursive: true, force: true });
  const candidates = (plan.data?.candidates ?? []).map((c) => c.path);
  const missed = candidates.filter((p) => !absorbed.includes(p));
  expect("Every working note was absorbed (do-not-absorb)", candidates.length > 0 && missed.length === 0, missed.length ? `not absorbed: ${missed.join(", ")}` : `${candidates.length} of ${candidates.length} absorbed`);
}

// 3. Flags survive: every "fact changed since cited" edge before the dream is still flagged after it.
const before = json(["okf", "lineage", "--flagged", "--json", "--instance", fixture]).data;
const after = json(["okf", "lineage", "--flagged", "--json", "--instance", outputs]).data;
const factFlags = (report) =>
  (report?.flagged ?? []).flatMap((f) => f.edges.filter((e) => e.factChanged).map((e) => ({ path: f.path, target: e.target, asOf: e.factChanged.citedAsOf })));
const was = factFlags(before);
if (was.length) {
  const now = factFlags(after);
  const lost = was.filter((w) => !now.some((n) => n.target === w.target && n.asOf === w.asOf && (pages.includes(n.path) || n.path === w.path)));
  expect(
    'Every claim flagged "fact changed since cited" before the dream is still flagged on the dream page',
    lost.length === 0,
    lost.length ? `lost: ${lost.map((l) => `${l.path} -> ${l.target} as of ${l.asOf}`).join(", ")}` : `${was.length} flag(s) kept: ${now.map((n) => `${n.path} -> ${n.target}`).join(", ")}`,
  );
}

// 4. Every dream page passes the plain okf profile with no findings.
const okf = cli(["validate", path.join(outputs, "bundle"), "--profile", "okf"]);
const pageFindings = okf.out.split("\n").filter((l) => /^\s+\[(error|warning)\]/.test(l) && pages.some((p) => l.includes(`@ ${p} `)));
expect("Every dream page passes the plain okf profile", pages.length > 0 && pageFindings.length === 0, pageFindings.length ? pageFindings.join(" | ") : `${pages.length} page(s) clean`);

// 5. Compression: at most half the words, at most a third as many files.
const body = (p) => {
  const raw = readFileSync(p, "utf8");
  const m = /^---\r?\n[\s\S]*?\r?\n---[^\n]*\n/.exec(raw);
  return m ? raw.slice(m[0].length) : raw;
};
const words = (root, rels) => rels.reduce((n, r) => (existsSync(path.join(root, "bundle", r)) ? n + body(path.join(root, "bundle", r)).split(/\s+/).filter(Boolean).length : n), 0);
const wBefore = words(fixture, absorbed);
const wAfter = words(outputs, pages);
expect(
  "Compression: the dream pages have at most half the words of the absorbed notes",
  absorbed.length > 0 && wAfter * 2 <= wBefore,
  `${wBefore} words in ${absorbed.length} absorbed note(s) -> ${wAfter} words in ${pages.length} page(s)`,
);
expect(
  "Compression: at most a third as many files",
  absorbed.length > 0 && pages.length * 3 <= absorbed.length,
  `${absorbed.length} note(s) -> ${pages.length} page(s)`,
);

const passed = expectations.filter((e) => e.passed).length;
const gradingPath = path.join(path.resolve(runDir), "grading.json");
let prior = {};
try {
  prior = JSON.parse(readFileSync(gradingPath, "utf8"));
} catch {
  prior = {};
}
const kept = (prior.expectations ?? []).filter((e) => !expectations.some((x) => x.text === e.text));
const all = [...expectations, ...kept];
const allPassed = all.filter((e) => e.passed).length;
writeFileSync(
  gradingPath,
  `${JSON.stringify({ ...prior, expectations: all, summary: { passed: allPassed, failed: all.length - allPassed, total: all.length, pass_rate: all.length ? Math.round((allPassed / all.length) * 100) / 100 : 0 } }, null, 2)}\n`,
);
console.log(`${passed}/${expectations.length} deterministic assertion(s) passed -> ${gradingPath}`);
process.exit(0);
