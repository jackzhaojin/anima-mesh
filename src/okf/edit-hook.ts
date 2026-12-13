import * as path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { loadBundle } from "./bundle.js";
import { checkConformance, V32_RULES, type ConformanceIssue } from "./conformance.js";
import { isMarked32, resolvePathField, typeList } from "./facts.js";
import { asList, LINEAGE_ROLE_KEY } from "./trust.js";
import { diskLinkChecker } from "./conformance-fs.js";
import { loadInstance, CONFIG_FILENAME } from "../instance/config.js";
import { brainIssues } from "../brains/core.js";
import { localModeIssues } from "../instance/local-mode.js";
import { appendEditSpan } from "../telemetry/files.js";

/**
 * The OKF edit check (v3.1.0): a Claude Code `PostToolUse` hook that runs
 * after the Edit and Write tools. When the file just edited is a Markdown
 * file inside an AnimaMesh brain's bundle, it validates the bundle and
 * reports the findings about that one file to the session (exit 2, so
 * Claude Code shows stderr to the model), which fixes them while the file
 * is still in hand. Everything else exits 0 in silence: a file outside a
 * bundle, input it cannot read, a clean file. An internal failure exits 1,
 * which Claude Code treats as a non-blocking error and never as a finding.
 *
 * It is a local, per-machine aid. `okf hook install` writes it into the
 * brain's `.claude/settings.local.json` with this machine's absolute paths
 * (node, the engine), so no committed file names a home folder and the hook
 * does not depend on what PATH a desktop app hands its hooks. Cloud agents
 * never run it: they write reports and drafts, never concepts.
 *
 * Laptop-only (node:fs, node:child_process): never import it from workers/.
 */

/** Claude Code tools whose `tool_input.file_path` names the file they changed. */
export const EDIT_HOOK_MATCHER = "Edit|MultiEdit|Write";
/** Seconds; Claude Code's default for a command hook is 600. */
export const EDIT_HOOK_TIMEOUT_S = 30;
/** The entry file every installed command runs; also how install and remove find their own entry. */
export const EDIT_HOOK_ENTRY = "okf-hook";
const MAX_LISTED = 20;

export interface EditHookIo {
  error: (s: string) => void;
}

export interface EditHookOptions {
  /** The engine's version, named in the message so a stale checkout is visible. */
  engineVersion?: string;
  /** Where the conventions are written down, named in the message. */
  docsPath?: string;
}

/** The nearest folder at or above `fileAbs`'s folder that holds an instance config, or null. */
export function findInstanceRoot(fileAbs: string): string | null {
  let dir = path.dirname(fileAbs);
  for (;;) {
    if (existsSync(path.join(dir, CONFIG_FILENAME))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/**
 * Run the check for one hook event (the JSON Claude Code writes to stdin).
 * Returns the exit code: 0 nothing to say, 2 findings (written to `io`), 1
 * the check itself failed.
 */
export async function runEditHook(stdinText: string, io: EditHookIo, opts: EditHookOptions = {}): Promise<number> {
  let input: { cwd?: unknown; session_id?: unknown; tool_name?: unknown; tool_use_id?: unknown; tool_input?: { file_path?: unknown } };
  try {
    input = JSON.parse(stdinText) as typeof input;
  } catch {
    return 0;
  }
  const raw = input?.tool_input?.file_path;
  if (typeof raw !== "string" || !/\.md$/i.test(raw)) return 0;
  const cwd = typeof input.cwd === "string" ? input.cwd : process.cwd();
  const fileAbs = path.resolve(cwd, raw);
  const root = findInstanceRoot(fileAbs);
  if (!root) return 0;
  try {
    const instance = loadInstance(root);
    const rel = path.relative(instance.bundleDir, fileAbs);
    if (!rel || rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) return 0;
    if (!existsSync(fileAbs)) return 0;
    const relPath = rel.split(path.sep).join("/");
    // v3.2: with telemetry on, one span per edit (session, tool, file, time;
    // never content). A failure here never blocks the edit or changes what
    // the check says.
    if (typeof input.session_id === "string" && input.session_id) {
      try {
        appendEditSpan(instance.root, instance.config, {
          sessionId: input.session_id,
          tool: typeof input.tool_name === "string" && input.tool_name ? input.tool_name : "Edit",
          fileAbs,
          ...(typeof input.tool_use_id === "string" ? { toolUseId: input.tool_use_id } : {}),
        });
      } catch {
        /* telemetry is best effort */
      }
    }
    const bundle = await loadBundle(instance.bundleDir);
    const report = checkConformance(bundle, "animamesh", {
      linkExists: diskLinkChecker,
      ...(typeList(instance.config.okf?.sourceOfTruthTypes) ? { sourceOfTruthTypes: typeList(instance.config.okf?.sourceOfTruthTypes)! } : {}),
      ...(typeList(instance.config.okf?.outwardTypes) ? { outwardTypes: typeList(instance.config.okf?.outwardTypes)! } : {}),
    });
    // v3.2.0: a brain that has not opted in (no 3.2 marker on its root
    // index) never hears a v3.2 rule here, so an engine commit leaves its
    // hook output exactly as it was. `validate` still shows them.
    const marked = isMarked32(bundle);
    // Citing a note as `evidence` makes it a source of truth that needs a
    // date: say so here, on the file that just made it one, not only on the
    // cited file nobody is editing.
    const edited = bundle.concepts.find((c) => c.relPath === relPath);
    const cited = new Set<string>();
    for (const s of asList(edited?.frontmatter.sources)) {
      const e = typeof s === "object" && s !== null ? (s as Record<string, unknown>) : null;
      if (!e || e[LINEAGE_ROLE_KEY] !== "evidence" || typeof e.resource !== "string") continue;
      const t = resolvePathField(bundle, relPath, e.resource);
      if (t && t !== relPath) cited.add(t);
    }
    const viaCitation: ConformanceIssue[] = report.issues
      .filter((i) => i.rule === "animamesh/undated-truth" && i.path !== undefined && cited.has(i.path))
      .map((i) => ({ ...i, path: relPath, message: `${i.path}, which this file cites as evidence, has no as-of: ${i.message}` }));
    const issues: ConformanceIssue[] = [...report.issues, ...viaCitation, ...brainIssues(bundle, instance.config), ...localModeIssues(instance.config)]
      .filter((i) => (i as { path?: string }).path === relPath)
      .filter((i) => marked || !V32_RULES.has(i.rule))
      .sort((a, b) => (a.level === b.level ? 0 : a.level === "error" ? -1 : 1));
    if (issues.length === 0) return 0;
    io.error(formatEditHookFindings(relPath, issues, opts));
    return 2;
  } catch (err) {
    io.error(`anima-mesh OKF check could not run on ${fileAbs}: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

export function formatEditHookFindings(relPath: string, issues: ConformanceIssue[], opts: EditHookOptions = {}): string {
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const errors = issues.filter((i) => i.level === "error").length;
  const lines = [
    `OKF check${opts.engineVersion ? ` (anima-mesh v${opts.engineVersion})` : ""}: ${relPath} has ` +
      `${count(errors, "error")} and ${count(issues.length - errors, "warning")}:`,
  ];
  for (const i of issues.slice(0, MAX_LISTED)) lines.push(`  [${i.level}] ${i.rule}: ${i.message}`);
  if (issues.length > MAX_LISTED) lines.push(`  ... and ${issues.length - MAX_LISTED} more (run validate on the brain for all of them)`);
  lines.push(`Fix ${relPath} now, before you move on${opts.docsPath ? `. The conventions: ${opts.docsPath}` : ""}.`);
  return lines.join("\n");
}

// ── the command line Claude Code runs ─────────────────────────────────────

const shQuote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * The hook's command line for this platform. On macOS and Linux Claude Code
 * runs it with `sh -c`: the absolute node path, single-quoted, so neither
 * PATH nor a space in a folder name matters. On Windows it runs in Git Bash,
 * or PowerShell when Git Bash is missing: a bare `node` and single-quoted
 * forward-slash paths read the same in both (a quoted program name would
 * need `&` in PowerShell and is a syntax error in bash).
 */
export function hookCommandLine(nodePath: string, args: string[], platform: NodeJS.Platform = process.platform): string {
  if (platform === "win32") {
    const bad = args.find((a) => a.includes("'"));
    if (bad) throw new Error(`a path with a single quote cannot be written into a Windows hook command: ${bad}`);
    return ["node", ...args.map((a) => `'${a.replace(/\\/g, "/")}'`)].join(" ");
  }
  return [nodePath, ...args].map(shQuote).join(" ");
}

/** tsx's command-line entry inside an engine checkout, from its package.json; null when tsx is not installed. */
export function tsxCli(engineDir: string): string | null {
  const pkgPath = path.join(engineDir, "node_modules", "tsx", "package.json");
  if (!existsSync(pkgPath)) return null;
  const bin = (JSON.parse(readFileSync(pkgPath, "utf8")) as { bin?: string | Record<string, string> }).bin;
  const rel = typeof bin === "string" ? bin : bin?.tsx;
  return rel ? path.join(path.dirname(pkgPath), rel) : null;
}

/** The full hook command for an engine checkout (TypeScript via tsx) or a built engine (dist/). */
export function editHookCommand(engineDir: string, platform: NodeJS.Platform = process.platform, nodePath = process.execPath): string {
  const src = path.join(engineDir, "src", `${EDIT_HOOK_ENTRY}.ts`);
  const dist = path.join(engineDir, "dist", `${EDIT_HOOK_ENTRY}.js`);
  if (existsSync(src)) {
    const tsx = tsxCli(engineDir);
    if (!tsx) throw new Error(`tsx is not installed in ${engineDir}: run pnpm install there first`);
    return hookCommandLine(nodePath, [tsx, src], platform);
  }
  if (existsSync(dist)) return hookCommandLine(nodePath, [dist], platform);
  throw new Error(`${engineDir} has no ${EDIT_HOOK_ENTRY} entry (src/${EDIT_HOOK_ENTRY}.ts or dist/${EDIT_HOOK_ENTRY}.js): is it engine v3.1.0 or later?`);
}

// ── settings.local.json ───────────────────────────────────────────────────

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/** True for a hook command this engine installed (it runs the okf-hook entry). */
export function isEditHookCommand(command: unknown): boolean {
  return typeof command === "string" && new RegExp(`[\\\\/]${EDIT_HOOK_ENTRY}\\.(ts|js)\\b`).test(command);
}

function parseSettings(text: string | undefined): Json {
  if (text === undefined || text.trim() === "") return {};
  const parsed: unknown = JSON.parse(text);
  if (!isObject(parsed)) throw new Error("the file is not a JSON object");
  if (parsed.hooks !== undefined && !isObject(parsed.hooks)) throw new Error("its `hooks` is not an object");
  return parsed;
}

/** Remove this engine's hook entries in place; returns how many it removed. Other hooks are left as they were. */
function stripEditHook(settings: Json): number {
  const hooks = settings.hooks;
  if (!isObject(hooks) || !Array.isArray(hooks.PostToolUse)) return 0;
  let removed = 0;
  const kept: unknown[] = [];
  for (const group of hooks.PostToolUse as unknown[]) {
    if (!isObject(group) || !Array.isArray(group.hooks)) {
      kept.push(group);
      continue;
    }
    const inner = (group.hooks as unknown[]).filter((h) => !(isObject(h) && isEditHookCommand(h.command)));
    removed += group.hooks.length - inner.length;
    if (inner.length > 0) kept.push({ ...group, hooks: inner });
    else if (group.hooks.length === 0) kept.push(group);
  }
  if (kept.length > 0) hooks.PostToolUse = kept;
  else delete hooks.PostToolUse;
  if (Object.keys(hooks).length === 0) delete settings.hooks;
  return removed;
}

const render = (settings: Json) => `${JSON.stringify(settings, null, 2)}\n`;

/** The settings text with this engine's edit check installed exactly once (any earlier one replaced). Throws on unreadable settings. */
export function withEditHook(settingsText: string | undefined, command: string): string {
  const settings = parseSettings(settingsText);
  stripEditHook(settings);
  const hooks = (settings.hooks ?? (settings.hooks = {})) as Json;
  const groups = Array.isArray(hooks.PostToolUse) ? (hooks.PostToolUse as unknown[]) : (hooks.PostToolUse = []);
  (groups as unknown[]).push({
    matcher: EDIT_HOOK_MATCHER,
    hooks: [{ type: "command", command, timeout: EDIT_HOOK_TIMEOUT_S }],
  });
  return render(settings);
}

/** The settings text without this engine's edit check. Throws on unreadable settings. */
export function withoutEditHook(settingsText: string): { text: string; removed: number } {
  const settings = parseSettings(settingsText);
  const removed = stripEditHook(settings);
  return { text: render(settings), removed };
}

/** The installed hook commands in a settings text (for `okf hook status`-style reporting and tests). */
export function editHookCommands(settingsText: string | undefined): string[] {
  let settings: Json;
  try {
    settings = parseSettings(settingsText);
  } catch {
    return [];
  }
  const hooks = settings.hooks;
  if (!isObject(hooks) || !Array.isArray(hooks.PostToolUse)) return [];
  const out: string[] = [];
  for (const group of hooks.PostToolUse as unknown[]) {
    if (!isObject(group) || !Array.isArray(group.hooks)) continue;
    for (const h of group.hooks as unknown[]) if (isObject(h) && isEditHookCommand(h.command)) out.push(h.command as string);
  }
  return out;
}

// ── proving an install ────────────────────────────────────────────────────

export interface SmokeResult {
  ran: boolean;
  status: number | null;
  stderr: string;
  ms: number;
  note?: string;
}

/**
 * Run the installed command the way Claude Code does on macOS and Linux
 * (`sh -c`, the hook event on stdin) for an edit of `fileAbs`. On Windows
 * the shell Claude Code picks cannot be reproduced here, so it does not run.
 */
export function smokeTestEditHook(command: string, fileAbs: string, cwd: string, platform: NodeJS.Platform = process.platform): SmokeResult {
  if (platform === "win32") return { ran: false, status: null, stderr: "", ms: 0, note: "not run on Windows: make one edit in Claude Code to see it work" };
  const event = {
    hook_event_name: "PostToolUse",
    tool_name: "Edit",
    cwd,
    tool_input: { file_path: fileAbs },
  };
  const started = Date.now();
  const r = spawnSync("/bin/sh", ["-c", command], { input: JSON.stringify(event), encoding: "utf8", timeout: EDIT_HOOK_TIMEOUT_S * 1000, cwd });
  return { ran: true, status: r.status, stderr: (r.stderr ?? "").trim(), ms: Date.now() - started, ...(r.error ? { note: r.error.message } : {}) };
}
