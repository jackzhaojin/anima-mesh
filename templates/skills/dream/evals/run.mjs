#!/usr/bin/env node
// The dream skill's eval runner (v3.2, 05-dream-skill-and-evals.md "Evals").
// Engine-only dev tooling: never installed into a brain. It does the
// bookkeeping around skill-creator's loop so the runs themselves stay plain
// subagent tasks:
//
//   node run.mjs prepare <N> [--runs 3] [--fixtures a,b] [--configs with_skill] [--force]
//                                                          an engine copy, fresh brains, the run manifest
//   node run.mjs carry <N> --from <M> [--config without_skill]
//                                                          reuse iteration M's runs of one config (the
//                                                          baseline never sees the skill, so it need not rerun)
//   node run.mjs collect <N>                               copy each dreamed brain to its run's outputs/
//   (the judgment grader subagents write grading.json from outputs/ and evals/keys/)
//   node run.mjs grade <N>                                 grade.mjs on every run: merges, recomputes the summary
//   node run.mjs summary <N>                               the bar, from every grading.json
//
// Every brain is a fresh copy of evals/fixtures/<name>/ in its own temp
// folder OUTSIDE the engine checkout. A with-skill brain gets the skill the
// way export-local installs it (SKILL.md, references/, scripts/, never
// evals/). Dreamers run against an engine COPY: the built CLI, package.json,
// the agent templates and real copies of its runtime dependency (no link
// back into this checkout). It holds no skill, no evals, no answer keys and
// no docs, so neither configuration can read the keys and the baseline
// never sees the skill. Results live in
// templates/skills/dream-workspace/iteration-<N>/ (git ignored), in the
// layout skill-creator's aggregate_benchmark reads.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const skill = path.resolve(here, "..");
const engine = path.resolve(skill, "..", "..", "..");
const workspace = path.resolve(skill, "..", "dream-workspace");
const evals = JSON.parse(readFileSync(path.join(here, "evals.json"), "utf8"));
const CONFIGS = ["with_skill", "without_skill"];

const [cmd, iterArg, ...rest] = process.argv.slice(2);
const flag = (name) => {
  const i = rest.indexOf(`--${name}`);
  return i === -1 ? undefined : rest[i + 1];
};
const iteration = Number(iterArg);
if (!["prepare", "carry", "collect", "grade", "summary"].includes(cmd) || !Number.isInteger(iteration) || iteration < 1) {
  console.error("usage: run.mjs prepare|carry|collect|grade|summary <iteration> [--runs 3] [--fixtures a,b] [--configs a,b] [--force] [--from M --config c]");
  process.exit(2);
}
const iterDir = path.join(workspace, `iteration-${iteration}`);
const manifestPath = path.join(iterDir, "manifest.json");

if (cmd === "prepare") {
  // A fresh iteration only: results of an earlier attempt never mix in.
  if (existsSync(iterDir)) {
    if (!rest.includes("--force")) {
      console.error(`${iterDir} exists - pick a new iteration number, or pass --force to start this one over`);
      process.exit(2);
    }
    rmSync(iterDir, { recursive: true, force: true });
  }
  const runs = Number(flag("runs") ?? 3);
  const only = flag("fixtures")?.split(",");
  const configs = flag("configs")?.split(",") ?? CONFIGS;
  if (configs.some((c) => !CONFIGS.includes(c))) {
    console.error(`--configs takes ${CONFIGS.join(" or ")}`);
    process.exit(2);
  }
  const evalsRoot = path.join(tmpdir(), "anima-mesh-dream-evals", `iteration-${iteration}`);
  rmSync(evalsRoot, { recursive: true, force: true });
  mkdirSync(evalsRoot, { recursive: true });
  // The engine the dreamers run: built fresh from this checkout, nothing else.
  const engineCopy = path.join(evalsRoot, "engine");
  const tsc = spawnSync(process.execPath, [path.join(engine, "node_modules", "typescript", "bin", "tsc"), "-p", path.join(engine, "tsconfig.build.json"), "--outDir", path.join(engineCopy, "dist")], { encoding: "utf8" });
  if (tsc.status !== 0) {
    console.error(`could not build the engine copy:\n${tsc.stdout}${tsc.stderr}`);
    process.exit(1);
  }
  cpSync(path.join(engine, "package.json"), path.join(engineCopy, "package.json"));
  for (const part of ["agents", "ops"]) cpSync(path.join(engine, "templates", part), path.join(engineCopy, "templates", part), { recursive: true });
  // The CLI's one static runtime dependency, copied (dereferenced), never linked.
  cpSync(path.join(engine, "node_modules", "yaml"), path.join(engineCopy, "node_modules", "yaml"), { recursive: true, dereference: true });
  const manifest = [];
  for (const e of evals.evals) {
    if (only && !only.includes(e.name)) continue;
    const evalDir = path.join(iterDir, `eval-${e.name}`);
    mkdirSync(evalDir, { recursive: true });
    writeFileSync(path.join(evalDir, "eval_metadata.json"), `${JSON.stringify({ eval_id: e.id, eval_name: e.name, prompt: e.prompt, assertions: e.expectations }, null, 2)}\n`);
    for (const config of configs) {
      for (let k = 1; k <= runs; k++) {
        // Its own temp folder: no dreamer can wander into a sibling run.
        const brain = path.join(mkdtempSync(path.join(evalsRoot, "run-")), "brain");
        cpSync(path.join(here, "fixtures", e.name), brain, { recursive: true });
        if (config === "with_skill") {
          const dest = path.join(brain, ".claude", "skills", "dream");
          for (const part of ["SKILL.md", "references", "scripts"]) cpSync(path.join(skill, part), path.join(dest, part), { recursive: true });
          writeFileSync(path.join(dest, ".anima-mesh-skill.json"), '{\n  "engine": "anima-mesh",\n  "version": "eval"\n}\n');
        }
        const prompt = e.prompt.replaceAll("{brain}", brain).replaceAll("{engine}", engineCopy);
        const runDir = path.join(evalDir, config, `run-${k}`);
        mkdirSync(runDir, { recursive: true });
        manifest.push({ fixture: e.name, config, run: k, brain, runDir, prompt, ...(config === "with_skill" ? { skill: path.join(brain, ".claude", "skills", "dream", "SKILL.md") } : {}) });
      }
    }
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`${manifest.length} run(s) prepared; manifest: ${manifestPath}`);
}

if (cmd === "carry") {
  // The same fixtures, the same prompts, a config whose runs do not depend
  // on the skill: copy its graded runs (outputs, grading, timing) forward.
  const from = Number(flag("from"));
  const config = flag("config") ?? "without_skill";
  const fromManifest = path.join(workspace, `iteration-${from}`, "manifest.json");
  if (!Number.isInteger(from) || from < 1 || from === iteration || !existsSync(fromManifest) || !existsSync(manifestPath)) {
    console.error("carry: prepare this iteration first, and name an earlier one with --from <M>");
    process.exit(2);
  }
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (manifest.some((m) => m.config === config)) {
    console.error(`carry: this iteration already has ${config} runs`);
    process.exit(2);
  }
  for (const m of JSON.parse(readFileSync(fromManifest, "utf8")).filter((x) => x.config === config)) {
    const runDir = path.join(iterDir, `eval-${m.fixture}`, config, `run-${m.run}`);
    cpSync(m.runDir, runDir, { recursive: true });
    manifest.push({ ...m, runDir, brain: null, carried: from });
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`${manifest.filter((m) => m.carried === from).length} ${config} run(s) carried from iteration ${from}`);
}

if (cmd === "collect") {
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  for (const m of manifest) {
    if (m.carried) continue; // collected in the iteration it ran in
    const outputs = path.join(m.runDir, "outputs");
    rmSync(outputs, { recursive: true, force: true });
    cpSync(m.brain, outputs, { recursive: true, filter: (src) => !src.includes(`${path.sep}.claude${path.sep}skills`) });
    console.log(`${m.fixture}/${m.config}/run-${m.run}: collected`);
  }
}

// After the judgment grader: grade.mjs merges its deterministic assertions
// into grading.json and recomputes the summary aggregate_benchmark reads.
if (cmd === "grade") {
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  for (const m of manifest) {
    const r = spawnSync(process.execPath, [path.join(here, "grade.mjs"), m.runDir, "--fixture", m.fixture], { encoding: "utf8", env: { ...process.env, ANIMA_MESH_ENGINE: engine } });
    console.log(`${m.fixture}/${m.config}/run-${m.run}: ${(r.stdout || r.stderr).trim()}`);
  }
}

if (cmd === "summary") {
  // The bar (05, "What good means"): every deterministic assertion on every
  // with-skill run; judgment metrics as the mean over a fixture's runs.
  // The runs this iteration prepared (the manifest), never whatever else is on disk.
  const rows = [];
  for (const m of JSON.parse(readFileSync(manifestPath, "utf8"))) {
    const g = path.join(m.runDir, "grading.json");
    if (!existsSync(g)) continue;
    rows.push({ fixture: m.fixture, config: m.config, run: `run-${m.run}`, carried: m.carried, grading: JSON.parse(readFileSync(g, "utf8")) });
  }
  const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const lines = [`# Dream evals, iteration ${iteration}`, ""];
  for (const config of CONFIGS) {
    const mine = rows.filter((r) => r.config === config);
    const det = mine.flatMap((r) => r.grading.expectations.filter((x) => !x.judgment));
    const carried = [...new Set(mine.map((r) => r.carried).filter(Boolean))];
    lines.push(
      `## ${config}${carried.length ? ` (carried from iteration ${carried.join(", ")})` : ""}`,
      "",
      `${mine.length} run(s); deterministic assertions passed: ${det.filter((x) => x.passed).length}/${det.length}`,
      "",
    );
    for (const e of evals.evals) {
      const runs = mine.filter((r) => r.fixture === e.name);
      if (!runs.length) continue;
      const m = runs.map((r) => r.grading.metrics ?? {});
      const fails = runs.flatMap((r) => r.grading.expectations.filter((x) => !x.passed).map((x) => `${r.run}: ${x.text}`));
      const metric = (k) => {
        const v = mean(m.map((x) => x[k]).filter((x) => typeof x === "number"));
        return v === null ? "-" : Math.round(v * 100) / 100;
      };
      lines.push(
        `- **${e.name}** (${runs.length} runs): needles ${metric("needles")}/${metric("needlesTotal")}, invented ${metric("invented")}, ` +
          `citation support ${metric("supported")}/${metric("footnoted")}, amplify ${metric("amplifyFound")} found / ${metric("amplifyWrong")} wrong, ` +
          `pages ${metric("pages")}, readable ${m.filter((x) => x.readable === true).length}/${runs.length}` +
          (fails.length ? `\n  - failed: ${fails.join("; ")}` : ""),
      );
    }
    lines.push("");
  }
  const out = path.join(iterDir, "summary.md");
  writeFileSync(out, `${lines.join("\n")}\n`);
  console.log(lines.join("\n"));
}
