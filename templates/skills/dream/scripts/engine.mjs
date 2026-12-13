// Find the brain and the AnimaMesh engine, then run an engine command.
// Node only, no dependencies. Reads nothing secret and writes nothing:
// the engine path comes from the brain's config or the environment, so no
// committed file ever holds an absolute home path.
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

/** The brain root: the nearest folder at or above `start` holding animamesh.config.json. */
export function findBrain(start = process.cwd()) {
  let dir = path.resolve(start);
  for (;;) {
    if (existsSync(path.join(dir, "animamesh.config.json"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** An engine checkout: engine.localPath (relative to the brain), then ANIMA_MESH_ENGINE. */
export function findEngine(brainRoot) {
  const candidates = [];
  try {
    const cfg = JSON.parse(readFileSync(path.join(brainRoot, "animamesh.config.json"), "utf8"));
    const local = cfg && cfg.engine && cfg.engine.localPath;
    if (typeof local === "string" && local.trim()) candidates.push(path.resolve(brainRoot, local.trim()));
  } catch {
    // an unreadable config: fall through to the environment
  }
  if (process.env.ANIMA_MESH_ENGINE) candidates.push(path.resolve(process.env.ANIMA_MESH_ENGINE));
  for (const dir of candidates) {
    if (existsSync(path.join(dir, "dist", "cli.js")) || existsSync(path.join(dir, "node_modules", "tsx", "dist", "cli.mjs"))) return dir;
  }
  return null;
}

/** Run `anima-mesh <args>` with this node: the built CLI when there is one, else the engine's tsx. */
export function runEngine(engine, args) {
  const built = path.join(engine, "dist", "cli.js");
  const argv = existsSync(built) ? [built, ...args] : [path.join(engine, "node_modules", "tsx", "dist", "cli.mjs"), path.join(engine, "src", "cli.ts"), ...args];
  const r = spawnSync(process.execPath, argv, { stdio: "inherit" });
  return r.status ?? 1;
}

/** The shared entry point of plan.mjs and check.mjs. */
export function main(command, args) {
  const brain = findBrain();
  if (!brain) {
    console.error("Run this from inside a brain (a folder with animamesh.config.json, or below one).");
    return 2;
  }
  const engine = findEngine(brain);
  if (!engine) {
    console.error(
      [
        "Could not find the AnimaMesh engine. Either:",
        '  - set "engine": { "localPath": "<engine checkout, relative to this brain>" } in animamesh.config.json, or',
        "  - set ANIMA_MESH_ENGINE to the engine checkout, or",
        `  - run it by hand from an engine checkout: pnpm cli okf dream ${command} --instance <this brain> ${args.join(" ")}`.trimEnd(),
        "Without the engine, follow the references by hand; the check runs wherever the engine runs for this brain.",
      ].join("\n"),
    );
    return 3;
  }
  return runEngine(engine, ["okf", "dream", command, "--instance", brain, ...args]);
}
