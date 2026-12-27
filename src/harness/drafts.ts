import type { InstanceStore } from "../instance/store.js";
import type { InstanceConfig } from "../instance/config-core.js";
import { assertActionAllowed, GateViolation } from "../gates/gatekeeper.js";
import type { ApprovalRecord } from "../gates/approvals.js";
import type { Level } from "../autonomy/ladder.js";
import { DECLARED_READ_MAX_CHARS } from "../okf/limits.js";

/**
 * Draft requests — the schedule-request pattern generalized to artifacts.
 *
 * An agent whose whitelist permits `draft-write` may end a run (beat or
 * direction) with fenced blocks:
 *
 *   ```draft-request
 *   path: nag-prep/07-example.md
 *   ---
 *   <complete new file content — full replace, idempotent>
 *   ```
 *
 * The harness parses, gates (level + whitelist), path-jails to the
 * instance's drafts dir, writes via the store (rides the run's own flush /
 * commit on both tiers), and ledgers every application or denial. Model
 * proposes, deterministic code disposes — a promised write either lands in
 * the same run or its denial is ledgered; no acknowledged-but-unapplied
 * state can exist.
 *
 * Drafts are non-bundle artifacts: reversible via git, never validated as
 * concepts, never delivered externally. That risk class is why the action
 * is L3-reversible rather than human-gated.
 *
 * A write is a full replacement, so it is only safe over what the writer
 * could read (issues #23, #26). The harness shows a run at most
 * DECLARED_READ_MAX_CHARS of one file, and a draft may be four times that.
 * An agent given the first part of a long draft could only replace it by
 * dropping the rest unseen. So a replacement of an existing draft longer
 * than the harness shows is refused, and ledgered: the same number cuts
 * the read and guards the write. New files, and drafts the harness shows
 * whole, are written as before. The rule is the same on every harness: the
 * drafts dir sits beside the bundle, outside the working directory a
 * file-reading harness is given, so no run is known to have read more.
 */

export interface DraftRequest {
  /** Path relative to the instance's drafts dir, as the model wrote it. */
  path: string;
  content: string;
}

export const MAX_DRAFT_BYTES = 48 * 1024;
export const MAX_DRAFTS_PER_RUN = 4;
/** The longest existing draft a full replacement may replace: what one run is shown of one file. */
export const DRAFT_REPLACE_MAX_CHARS = DECLARED_READ_MAX_CHARS;

const BLOCK_RE = /```draft-request\s*\r?\npath:[ \t]*(.+?)[ \t]*\r?\n---\r?\n([\s\S]*?)```/g;

/**
 * Extract every `draft-request` block. Advisory model output: malformed
 * blocks are skipped, never a throw. The gate decides whether well-formed
 * requests apply.
 */
export function parseDraftRequests(text: string): DraftRequest[] {
  const out: DraftRequest[] = [];
  for (const m of text.matchAll(BLOCK_RE)) {
    const path = m[1]?.trim();
    const content = m[2] ?? "";
    if (path && content.trim().length > 0) out.push({ path, content: restoreFrontmatterFence(content) });
  }
  return out;
}

/**
 * The block's own `---` (under `path:`) and a file's opening frontmatter
 * fence look the same, and models sometimes write only one of them: the
 * content then starts with `type: ...` and closes its frontmatter with a
 * lone `---`. When everything above the first `---` line is YAML-shaped
 * (keys, indented or list lines) and it has a `type:` key, the opening
 * fence was folded into the separator: put it back.
 */
export function restoreFrontmatterFence(content: string): string {
  if (/^---\r?\n/.test(content)) return content;
  const lines = content.split(/\r?\n/);
  const close = lines.findIndex((l) => l.trim() === "---");
  if (close < 1 || close > 200) return content;
  const head = lines.slice(0, close);
  const yamlShaped = head.every((l) => l.trim() === "" || /^[A-Za-z_][\w-]*:(\s|$)/.test(l) || /^\s+\S/.test(l) || /^-\s/.test(l));
  if (!yamlShaped || !head.some((l) => /^type:\s*\S/.test(l))) return content;
  return `---\n${content}`;
}

/**
 * How many `draft-request` fences the text opens that the parser could not
 * read (no `path:` line right after the fence, no `---` under it, or no
 * content). The agent believes it wrote a file; the reader is told it did not.
 * A fence opens a block only where a line begins: one named in a sentence is
 * words.
 */
export function unreadableDraftBlocks(text: string): number {
  const opened = (text.match(/^[ \t]*```draft-request\b/gm) ?? []).length;
  return Math.max(0, opened - parseDraftRequests(text).length);
}

/** Remove draft-request blocks from text bound for a chat reply. */
export function stripDraftRequests(text: string): string {
  return text.replace(BLOCK_RE, "").replace(/\n{3,}/g, "\n\n");
}

/**
 * Jail check: the path must resolve to a plain file strictly inside the
 * drafts dir. Returns the reason a path is rejected, or null when clean.
 * Pure string logic (Workers-safe, no node:path).
 */
export function draftPathViolation(relPath: string): string | null {
  if (relPath.startsWith("/") || /^[A-Za-z]:[\\/]/.test(relPath)) return "absolute paths are not allowed";
  if (relPath.includes("\\")) return "backslashes are not allowed";
  const segments = relPath.split("/");
  if (segments.some((s) => s === "" || s === "." || s === "..")) {
    return "path may not contain empty, '.' or '..' segments";
  }
  if (!/\.md$/i.test(relPath)) return "drafts must be .md files";
  return null;
}

export interface ApplyDraftsOptions {
  store: InstanceStore;
  config: InstanceConfig;
  agent: { name: string; level: Level; whitelist: string[] };
  runId: string;
  gatedTypes: string[];
  approvals: Map<string, ApprovalRecord>;
  clock: () => string;
  text: string;
  progress: (note: string) => void;
  /** Filled with every request that was not applied and why, for a caller that answers a person. */
  refused?: Array<{ path: string; reason: string }>;
}

/** Paths (instance-relative) actually written this run. */
export async function applyDraftRequests(options: ApplyDraftsOptions): Promise<string[]> {
  const { store, config, agent, runId, clock, progress } = options;
  const requests = parseDraftRequests(options.text);
  // A block nobody could read wrote nothing, and its agent does not know: said and recorded like any other refusal.
  const unreadable = unreadableDraftBlocks(options.text);
  if (unreadable > 0) {
    const path = `${unreadable} draft-request block(s)`;
    const reason = "could not be read: a block is the fence, `path: <subpath>.md` on the next line, a line `---`, then the content";
    await store.appendLedger({ ts: clock(), runId, agent: agent.name, action: "draft-request-denied", type: "draft-write", detail: { paths: [], unreadable, reason } });
    progress(`run ${runId.slice(0, 8)}: ${path} ${reason}`);
    options.refused?.push({ path, reason });
  }
  if (requests.length === 0) return [];

  // One gate decision for the batch — the same call shape as every other
  // reversible action. A denial ledgers ALL requested paths and applies none.
  try {
    assertActionAllowed({
      agent: agent.name,
      level: agent.level,
      category: "reversible",
      actionType: "draft-write",
      gatedTypes: options.gatedTypes,
      approvals: { get: (id) => options.approvals.get(id) },
      whitelist: agent.whitelist,
    });
  } catch (err) {
    if (!(err instanceof GateViolation)) throw err;
    await store.appendLedger({
      ts: clock(),
      runId,
      agent: agent.name,
      action: "draft-request-denied",
      type: "draft-write",
      detail: { paths: requests.map((r) => r.path), reason: err.message },
    });
    progress(`run ${runId.slice(0, 8)}: draft-request denied — ${err.message}`);
    for (const r of requests) options.refused?.push({ path: r.path, reason: err.message });
    return [];
  }

  const written: string[] = [];
  // A path this run has already written holds what this run wrote: a later
  // block for it replaces that, and the last block wins.
  const writtenThisRun = new Set<string>();
  for (const req of requests.slice(0, MAX_DRAFTS_PER_RUN)) {
    // Models routinely write the drafts dir into the path ("drafts/x.md")
    // even when asked for a subpath — strip it rather than nest it.
    const sub = req.path.startsWith(`${config.drafts}/`) ? req.path.slice(config.drafts.length + 1) : req.path;
    const violation =
      draftPathViolation(sub) ??
      (req.content.length > MAX_DRAFT_BYTES ? `content exceeds ${MAX_DRAFT_BYTES} bytes` : null);
    if (violation) {
      await store.appendLedger({
        ts: clock(),
        runId,
        agent: agent.name,
        action: "draft-request-denied",
        type: "draft-write",
        detail: { paths: [req.path], reason: violation },
      });
      progress(`run ${runId.slice(0, 8)}: draft-request rejected (${req.path}) — ${violation}`);
      options.refused?.push({ path: req.path, reason: violation });
      continue;
    }
    const rel = `${config.drafts}/${sub}`;
    // Issues #23, #26: the harness shows no run this draft whole, so a full
    // replacement would drop the part its writer never read.
    const existing = await store.readOptional(rel);
    if (existing !== null && existing.length > DRAFT_REPLACE_MAX_CHARS && !writtenThisRun.has(rel)) {
      const reason =
        `the existing draft is ${existing.length} characters and the harness shows a run at most ${DRAFT_REPLACE_MAX_CHARS} of one file: ` +
        "a full replacement would drop the part that was not shown. Nothing was changed; continue in a new file";
      await store.appendLedger({
        ts: clock(),
        runId,
        agent: agent.name,
        action: "draft-request-denied",
        type: "draft-write",
        detail: { paths: [req.path], reason, existingChars: existing.length },
      });
      progress(`run ${runId.slice(0, 8)}: draft-request rejected (${req.path}) — ${reason}`);
      options.refused?.push({ path: req.path, reason });
      continue;
    }
    await store.writeFile(rel, req.content);
    await store.appendLedger({
      ts: clock(),
      runId,
      agent: agent.name,
      action: "draft-written",
      type: "draft-write",
      // What a replacement replaced is part of the record of the write.
      detail: { path: rel, bytes: req.content.length, ...(existing !== null ? { replacedChars: existing.length } : {}) },
    });
    progress(`run ${runId.slice(0, 8)}: draft written — ${rel}`);
    if (!writtenThisRun.has(rel)) written.push(rel);
    writtenThisRun.add(rel);
  }
  const overflow = requests.slice(MAX_DRAFTS_PER_RUN);
  if (overflow.length > 0) {
    await store.appendLedger({
      ts: clock(),
      runId,
      agent: agent.name,
      action: "draft-request-denied",
      type: "draft-write",
      detail: { paths: overflow.map((r) => r.path), reason: `over the ${MAX_DRAFTS_PER_RUN}-drafts-per-run cap` },
    });
    for (const r of overflow) options.refused?.push({ path: r.path, reason: `over the ${MAX_DRAFTS_PER_RUN}-drafts-per-run cap` });
  }
  return written;
}

/** Prompt advertisement — only offered when the whitelist would allow it. */
export function draftCapabilityLines(draftsDir: string): string[] {
  return [
    `- You may create or update working artifacts under \`${draftsDir}/\` (session prep, outlines,`,
    "  quiz sheets — never bundle concepts). End your output with one fenced block PER FILE",
    "  (full replacement content, ≤4 files per run, .md only). `path` is RELATIVE to the",
    `  drafts dir — write \`nag-prep/07-x.md\`, not \`${draftsDir}/nag-prep/07-x.md\`:`,
    "  ```draft-request",
    "  path: <subpath>.md",
    "  ---",
    "  <complete file content>",
    "  ```",
    "  The `---` under `path:` only separates the path from the content. A file with frontmatter",
    "  starts with its own `---` on the next line, so such a block has two `---` lines in a row.",
    "  The harness applies each through your whitelist gate, commits it with this run, and",
    "  records it in the ledger. Reference the draft's path in your report so readers find it.",
    `  A block replaces the whole file, and the harness shows at most ${DRAFT_REPLACE_MAX_CHARS} characters of one file. So`,
    "  replacing an existing draft longer than that is refused, whether or not it was shown to you: the part",
    "  past the cut would be lost. Keep a draft you maintain under that size, or continue it in a new file,",
    `  and never report a refused draft as updated. A file that is not there yet may be longer, up to ${MAX_DRAFT_BYTES / 1024} KB.`,
    "  A draft meant to become a bundle record or a deliverable carries frontmatter `sources:` with",
    "  `x-animamesh-role` on each entry, so it can be promoted with its lineage.",
  ];
}
