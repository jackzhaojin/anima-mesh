import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { templatesDir } from "../init/templates.js";

/**
 * Engine skills in every brain (v3.2.0, docs/local-agents.md). The engine
 * ships skills in `templates/skills/<name>/` (the `dream` skill first);
 * `export-local` and `init` copy each into the brain's
 * `.claude/skills/<name>/`, so a brain carries them wherever it runs - git
 * or a synced folder, local mode, any machine with Claude Code or Codex.
 *
 *  - Only `SKILL.md`, `references/` and `scripts/` are copied; `evals/`
 *    (answer keys, fixtures) and any `*-workspace` folder never reach a
 *    brain.
 *  - A stamp file `.anima-mesh-skill.json` (`{ engine, version }`, never a
 *    path) marks a folder the engine owns. Only stamped folders are
 *    replaced; a same-named folder without a stamp is the brain's own
 *    skill, left untouched and reported.
 *  - `.agents/skills -> ../.claude/skills` (for Codex) is created only when
 *    `.agents/skills` is absent.
 *  - Nothing written holds an absolute path: skill scripts find the engine
 *    from `engine.localPath` in the brain's config, then
 *    `ANIMA_MESH_ENGINE`.
 */

export const SKILL_STAMP = ".anima-mesh-skill.json";
const COPIED = ["SKILL.md", "references", "scripts"] as const;

export interface SkillInstallResult {
  /** Instance-relative skill folders written. */
  installed: string[];
  /** Same-named folders the brain owns, left untouched. */
  refused: { name: string; reason: string }[];
  /** True when this run created `.agents/skills`. */
  linked: boolean;
  /** Why the link could not be made, when it could not. */
  linkError?: string;
}

/** The engine's skill sources: `templates/skills/<name>/` folders that hold a SKILL.md. */
export function engineSkillNames(skillsDir: string = path.join(templatesDir(), "skills")): string[] {
  if (!existsSync(skillsDir)) return [];
  return readdirSync(skillsDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.endsWith("-workspace") && existsSync(path.join(skillsDir, e.name, "SKILL.md")))
    .map((e) => e.name)
    .sort();
}

/** The engine's own version, for the stamp. */
export function engineVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(path.join(templatesDir(), "..", "package.json"), "utf8")) as { version?: string };
    return pkg.version ?? "unknown";
  } catch {
    return "unknown";
  }
}

export function installEngineSkills(
  instanceRoot: string,
  opts: { skillsDir?: string; version?: string } = {},
): SkillInstallResult {
  const skillsDir = opts.skillsDir ?? path.join(templatesDir(), "skills");
  const version = opts.version ?? engineVersion();
  const result: SkillInstallResult = { installed: [], refused: [], linked: false };
  const names = engineSkillNames(skillsDir);
  if (!names.length) return result;
  const destRoot = path.join(instanceRoot, ".claude", "skills");
  for (const name of names) {
    const dest = path.join(destRoot, name);
    if (existsSync(dest)) {
      if (!existsSync(path.join(dest, SKILL_STAMP))) {
        result.refused.push({ name, reason: `.claude/skills/${name} has no ${SKILL_STAMP}, so it is the brain's own skill; left untouched (rename it to get the engine's ${name})` });
        continue;
      }
      rmSync(dest, { recursive: true, force: true });
    }
    mkdirSync(dest, { recursive: true });
    for (const part of COPIED) {
      const from = path.join(skillsDir, name, part);
      if (existsSync(from)) cpSync(from, path.join(dest, part), { recursive: true });
    }
    writeFileSync(path.join(dest, SKILL_STAMP), `${JSON.stringify({ engine: "anima-mesh", version }, null, 2)}\n`, "utf8");
    result.installed.push(`.claude/skills/${name}`);
  }
  const link = path.join(instanceRoot, ".agents", "skills");
  let present = false;
  try {
    lstatSync(link);
    present = true;
  } catch {
    present = false;
  }
  if (!present) {
    try {
      mkdirSync(path.dirname(link), { recursive: true });
      symlinkSync(path.join("..", ".claude", "skills"), link, "dir");
      result.linked = true;
    } catch (err) {
      result.linkError = err instanceof Error ? err.message : String(err);
    }
  }
  return result;
}
