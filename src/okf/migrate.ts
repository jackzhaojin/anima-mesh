import type { Bundle, Concept } from "./bundle-core.js";
import { isConcept } from "./bundle-core.js";
import {
  AS_OF_KEY,
  DATE_INFERRED_KEY,
  DEFAULT_SOURCE_OF_TRUTH_TYPES,
  datePart,
  edgeAsOf,
  isDated,
  isFrozen,
  isMarker32Value,
  OKF_PROFILE_3_2,
  OKF_PROFILE_KEY,
  resolvePathField,
  sourcesOfTruth,
} from "./facts.js";
import { parseConcept } from "./frontmatter.js";
import { convertLegacyLog } from "./log.js";
import { asList, isAbsent, LIFECYCLE_VALUES, lifecycle, LINEAGE_ROLE_KEY, OKF_VERSION, outdatedVerifications } from "./trust.js";

/**
 * `okf migrate`: the MECHANICAL half of moving a bundle to the current OKF
 * version (v0.1 → v0.2 since v2.2.0, v0.2 → v0.3 since v3.0.0). Both steps
 * run in one pass and each is idempotent, so a v0.1-era bundle and a v0.2
 * bundle take the same command. Pure: (relPath, raw) in, new raw out. Only
 * rewrites what has exactly one correct answer, and edits frontmatter
 * line-by-line so YAML comments, key order and unknown keys survive:
 *
 *  - the bundle-root index declares `okf_version` and KEEPS its bundle
 *    metadata (`title`, `description`, `license`, `x-*`: SPEC §8.1 says a
 *    producer must keep them); other legacy keys go (a legacy `title:` also
 *    becomes the H1 when the body has none). Indexes below the root lose
 *    their frontmatter.
 *  - log files lose their frontmatter and become date-grouped, newest first
 *  - agent concepts' string `sources:` (read-source opt-ins) become
 *    `context-sources:` - v0.2 reserves `sources:` for provenance
 *  - `status: active` / `status: unverified` go: absent status already means
 *    stable, and absent `verified` already means unverified
 *  - v0.3: a bare path field (`resource`, `sources[].resource`,
 *    `superseded_by`, `computation`) that resolves ONLY from the bundle root
 *    gains a leading `/`, because v0.3 resolves bare values from the file's
 *    directory (SPEC §6.2). Needs the bundle's file list (`migrateBundle`).
 *
 * Everything that needs judgment - other domain `status:` values, who
 * verified what, provenance strings, legacy `timestamp` / `# Citations`,
 * verifications that v0.3 no longer counts, document-store paths that now
 * read as bundle paths - is REPORTED as a leftover, never guessed. A wrong
 * `verified: human:` would forge a trust tier; leaving it out only
 * understates one. Migration never edits `verified`, `generated` or any
 * timestamp: re-verifying is a check someone has to actually make.
 *
 * v3.2 adds an OPT-IN step (`okf migrate --to 3.2`, or any run on a brain
 * that already carries the marker): undated sources of truth get a `date`
 * inferred from the file name or `generated.at`, marked
 * `x-animamesh-date-inferred: true`; non-prior edges to dated concepts get
 * `x-animamesh-as-of`; the root index gets the marker
 * `x-animamesh-okf-profile: "3.2"`, held while anything is left to date by
 * hand or a path is unsettled, so migration never creates an error. It
 * never edits `verified` or `generated`, so it voids no verification.
 */

export interface MigrationChange {
  path: string;
  what: string;
}

export interface MigrationLeftover {
  path: string;
  rule: string;
  detail: string;
}

export interface MigrationResult {
  files: Map<string, string>;
  changes: MigrationChange[];
  leftovers: MigrationLeftover[];
}

const DROPPABLE_STATUS = new Set(["active", "unverified"]);

/** The bundle-root index keys v0.3 keeps (SPEC §8.1); `x-*` extension keys are kept too. */
const ROOT_KEEP = new Set(["title", "description", "license"]);

/** Context only `migrateBundle` knows: which `.md` files exist (bundle-relative). */
export interface MigrateContext {
  relPaths?: Set<string>;
  /** Every file under the bundle root (assets too), to tell an asset from a store path. */
  allPaths?: Set<string>;
}

/** POSIX resolve against the directory of `relPath`; null when it escapes the root. */
function resolveFrom(relPath: string, target: string): string | null {
  const parts = relPath.split("/").slice(0, -1);
  for (const part of target.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (parts.length === 0) return null;
      parts.pop();
    } else parts.push(part);
  }
  return parts.join("/");
}

const SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;
/** `Area/sub/file.pdf`: no scheme, no whitespace, a folder and an extension, not a concept. */
const STORE_PATH_RE = /^[^\s/.][^\s]*\/[^\s]+\.[A-Za-z0-9]{2,5}$/;

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function splitFrontmatter(raw: string): { fm: string; body: string } | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/.exec(raw);
  return m ? { fm: m[1]!, body: raw.slice(m[0].length) } : null;
}

function join(fm: string, body: string): string {
  return `---\n${fm}\n---\n${body.startsWith("\n") || body.startsWith("\r\n") ? body : `\n${body}`}`;
}

/** The path fields migrate reads and may rewrite (SPEC §6.2). */
const PATH_KEYS = "resource|superseded_by|computation";

function pathFieldValues(fm: Record<string, unknown>): string[] {
  const values: string[] = [];
  for (const k of ["resource", "superseded_by", "computation"]) if (typeof fm[k] === "string") values.push(fm[k] as string);
  for (const k of ["executor", "attester"]) {
    const m = fm[k];
    if (typeof m === "object" && m !== null && typeof (m as Record<string, unknown>).resource === "string") values.push((m as Record<string, string>).resource!);
  }
  for (const src of asList(fm.sources)) {
    const r = typeof src === "object" && src !== null ? (src as Record<string, unknown>).resource : undefined;
    if (typeof r === "string") values.push(r);
  }
  return [...new Set(values.map((x) => x.trim()))].filter(Boolean);
}

/** Rewrite every path-field value equal to `from` in a parsed frontmatter (for the post-condition). */
function replacePathValues(fm: Record<string, unknown>, from: string, to: string): Record<string, unknown> {
  const swap = (v: unknown) => (typeof v === "string" && v.trim() === from ? to : v);
  const out: Record<string, unknown> = { ...fm };
  for (const k of ["resource", "superseded_by", "computation"]) if (k in out) out[k] = swap(out[k]);
  for (const k of ["executor", "attester"]) {
    const m = out[k];
    if (typeof m === "object" && m !== null && !Array.isArray(m)) out[k] = { ...(m as object), resource: swap((m as Record<string, unknown>).resource) };
  }
  if (Array.isArray(out.sources)) {
    out.sources = out.sources.map((s) => (typeof s === "object" && s !== null ? { ...(s as object), resource: swap((s as Record<string, unknown>).resource) } : s));
  } else if (typeof out.sources === "object" && out.sources !== null) {
    out.sources = { ...(out.sources as object), resource: swap((out.sources as Record<string, unknown>).resource) };
  }
  return out;
}

export function migrateFile(
  relPath: string,
  raw: string,
  ctx: MigrateContext = {},
): { text: string; changes: string[]; leftovers: Omit<MigrationLeftover, "path">[] } {
  // The edit should be the only diff: a byte-order mark stays, and a CRLF
  // file stays CRLF (reserved files included).
  const bom = raw.startsWith("\uFEFF") ? "\uFEFF" : "";
  const r = migrateText(relPath, raw.slice(bom.length), ctx);
  if (r.text === raw.slice(bom.length)) return { ...r, text: raw };
  const crlf = raw.includes("\r\n");
  return { ...r, text: bom + (crlf ? r.text.replace(/\r?\n/g, "\r\n") : r.text) };
}

function migrateText(
  relPath: string,
  raw: string,
  ctx: MigrateContext,
): { text: string; changes: string[]; leftovers: Omit<MigrationLeftover, "path">[] } {
  const changes: string[] = [];
  const leftovers: Omit<MigrationLeftover, "path">[] = [];
  const name = relPath.replace(/^.*\//, "");

  if (name === "log.md") {
    const { text, entries, groups } = convertLegacyLog(raw);
    if (text !== raw) changes.push(`log: ${entries} entr(ies) regrouped under ${groups} date heading(s), newest first; frontmatter dropped`);
    if (/newest (entry )?last|append(ed)? at the end|add entries at the end/i.test(text)) {
      leftovers.push({ rule: "log-wording", detail: "intro prose still says entries go at the end - OKF logs are newest first" });
    }
    return { text, changes, leftovers };
  }

  if (name === "index.md") {
    const split = splitFrontmatter(raw);
    const isRoot = relPath === "index.md";
    let body = split ? split.body.replace(/^\s*\n/, "") : raw;
    let parsed;
    try {
      parsed = split ? parseConcept(raw) : null;
    } catch {
      return { text: raw, changes, leftovers: [{ rule: "parse", detail: "frontmatter does not parse - fix by hand first" }] };
    }
    const fm = parsed?.frontmatter ?? {};
    const title = typeof fm.title === "string" ? fm.title : null;
    if (title && !/^#\s+\S/m.test(body)) body = `# ${title}\n\n${body}`;
    if (!isRoot) {
      const text = body;
      if (text !== raw) changes.push("index: frontmatter dropped");
      return { text, changes, leftovers };
    }
    // Root: keep bundle metadata and extension keys line by line (comments,
    // quoting and order survive); drop legacy keys; declare the version.
    // Top-level keys start at column 0; continuation lines follow their key.
    const kept: string[] = [];
    let keep = false;
    for (const line of split ? split.fm.split(/\r?\n/) : []) {
      const key = /^([A-Za-z0-9_-]+)\s*:/.exec(line)?.[1];
      if (key !== undefined) keep = key !== "okf_version" && (ROOT_KEEP.has(key) || key.startsWith("x-"));
      else if (/^#/.test(line)) keep = true;
      if (keep) kept.push(line);
    }
    const dropped = Object.keys(fm).filter((k) => k !== "okf_version" && !ROOT_KEEP.has(k) && !k.startsWith("x-"));
    const text = `---\nokf_version: "${OKF_VERSION}"\n${kept.length ? `${kept.join("\n")}\n` : ""}---\n\n${body}`;
    if (text !== raw) {
      const from = isAbsent(fm.okf_version) ? "undeclared" : JSON.stringify(String(fm.okf_version));
      changes.push(
        `index: okf_version ${from} → "${OKF_VERSION}"` +
          (dropped.length ? `; legacy keys dropped (${dropped.join(", ")})` : "") +
          (kept.length ? "; bundle metadata kept" : ""),
      );
    }
    return { text, changes, leftovers };
  }

  const split = splitFrontmatter(raw);
  if (!split) return { text: raw, changes, leftovers };
  let parsed;
  try {
    parsed = parseConcept(raw);
  } catch {
    return { text: raw, changes, leftovers: [{ rule: "parse", detail: "frontmatter does not parse - fix by hand first" }] };
  }
  if (!parsed) return { text: raw, changes, leftovers };
  const fm = parsed.frontmatter;
  let lines = split.fm.split(/\r?\n/);
  // Records the house rules freeze are reported, never edited: the
  // constitution and its materialized ancestors, `immutable: true`, and one
  // side of a mirrored pair (its twin lives in another brain).
  const frozen =
    fm.immutable === true || fm.type === "constitution" || fm.type === "inherited-constitution" || !isAbsent(fm["mirror-of"]);

  // Agent read-source opt-ins → context-sources.
  if (fm.type === "agent" && Array.isArray(fm.sources) && fm.sources.every((x) => typeof x === "string")) {
    if (fm["context-sources"] !== undefined) {
      leftovers.push({ rule: "agent-sources", detail: "has both `sources:` and `context-sources:` - merge by hand" });
    } else {
      lines = lines.map((l) => l.replace(/^sources:/, "context-sources:"));
      changes.push("agent: `sources:` → `context-sources:`");
    }
  } else if (fm.sources !== undefined) {
    const list = Array.isArray(fm.sources) ? fm.sources : [fm.sources];
    const bare = list.filter((s) => typeof s !== "object" || s === null || typeof (s as { resource?: unknown }).resource !== "string");
    if (bare.length > 0) {
      leftovers.push({ rule: "sources-shape", detail: `${bare.length} \`sources\` entr(ies) are bare strings - make each \`{ id, resource, title }\`` });
    }
  }

  // Lifecycle: drop the two values that already equal the v0.2 default.
  if (typeof fm.status === "string" && DROPPABLE_STATUS.has(fm.status)) {
    const before = lines.length;
    lines = lines.filter((l) => !/^status:\s*["']?(active|unverified)["']?\s*(#.*)?$/.test(l));
    if (lines.length < before) changes.push(`status: \`${fm.status}\` dropped (the OKF default)`);
  } else if (fm.status !== undefined && !LIFECYCLE_VALUES.includes(fm.status as (typeof LIFECYCLE_VALUES)[number])) {
    leftovers.push({ rule: "status", detail: `status ${JSON.stringify(fm.status)} is not an OKF lifecycle (draft | stable | deprecated) - map to verified:/stage:/status: by judgment` });
  }

  for (const key of ["source", "verified-by", "reported-by"]) {
    if (fm[key] !== undefined && fm.type !== "crm-person" && fm.type !== "crm-org") {
      leftovers.push({ rule: "provenance", detail: `\`${key}:\` is free-text provenance - fold it into \`sources:\` / \`verified:\`` });
    }
  }
  if (fm.timestamp !== undefined) leftovers.push({ rule: "timestamp", detail: "`timestamp` → `generated: { by, at }` needs the writer's actor" });
  if (/^#{1,6}\s+Citations\s*$/m.test(parsed.body)) leftovers.push({ rule: "citations", detail: "body `# Citations` → frontmatter `sources:`" });

  // ---- v0.2 → v0.3 ----

  // Path fields: a bare value that resolves only from the root gets its `/`.
  if (ctx.relPaths) {
    const all = ctx.allPaths ?? ctx.relPaths;
    // The post-condition baseline is the frontmatter as it stands now,
    // after any earlier step in this pass (a dropped status, a renamed key).
    let expected: Record<string, unknown> = fm;
    try {
      expected = parseConcept(join(lines.join("\n"), split.body))?.frontmatter ?? fm;
    } catch {
      expected = fm;
    }
    const rewritten: string[] = [];
    const linesBefore = lines;
    for (const v of pathFieldValues(fm)) {
      if (SCHEME_RE.test(v) || /\s/.test(v)) continue;
      const target = v.replace(/[#?].*$/, "");
      if (target.startsWith("/")) {
        if (target.endsWith(".md") && !all.has(resolveFrom("index.md", target.slice(1)) ?? "")) {
          leftovers.push({ rule: "path-outside", detail: `${v} names nothing in this bundle - if it is a file elsewhere (another repository, a home folder), cite it with a URL or in words` });
        }
        continue;
      }
      const fromDir = resolveFrom(relPath, target);
      const fromRoot = resolveFrom("index.md", target);
      const rootHit = fromRoot !== null && all.has(fromRoot);
      const dirHit = fromDir !== null && all.has(fromDir);
      if (!dirHit && !rootHit) {
        if (target.endsWith(".md") || target.startsWith("~") || target.startsWith("../")) {
          const stripped = /^bundle\//.test(target) ? resolveFrom("index.md", target.slice("bundle/".length)) : null;
          leftovers.push({
            rule: "path-outside",
            detail:
              stripped && all.has(stripped)
                ? `${v} is written from the repository root - inside the bundle that is /${stripped}`
                : `${v} names nothing in this bundle (v0.3 resolves it from this file's folder) - if it is a file in another repository or written from the repository root, cite it with a URL or in words`,
          });
        }
        continue;
      }
      if (dirHit && rootHit && fromDir !== fromRoot) {
        // v0.2 readers could take either; v0.3 silently retargets to the
        // file's directory. Only a person knows which was meant.
        leftovers.push({ rule: "path-ambiguous", detail: `${v} resolves from this file's folder (${fromDir}) AND from the root (${fromRoot}) - write ./${v} or /${fromRoot}` });
        continue;
      }
      if (dirHit || !rootHit) continue;
      const to = `/${fromRoot}${v.slice(target.length)}`;
      if (frozen) {
        leftovers.push({ rule: "path-root", detail: `${v} resolves only from the bundle root - this file is frozen (immutable, constitution or mirrored), so write ${to} by hand where its rules allow` });
        continue;
      }
      // Only a key at the start of a line (block style, optionally a list
      // item) or inside a flow mapping; never prose that mentions one.
      const block = new RegExp(`^(\\s*(?:-\\s+)?(?:${PATH_KEYS}):\\s*)(["']?)${escapeRe(v)}\\2(?=\\s*(?:#.*)?$)`, "gm");
      const flow = new RegExp(`([{,]\\s*(?:${PATH_KEYS}):\\s*)(["']?)${escapeRe(v)}\\2(?=\\s*[,}])`, "g");
      lines = lines.map((l) => l.replace(block, (_m, pre: string, q: string) => `${pre}${q}${to}${q}`).replace(flow, (_m, pre: string, q: string) => `${pre}${q}${to}${q}`));
      expected = replacePathValues(expected, v, to);
      rewritten.push(`${v} → ${to}`);
    }
    if (rewritten.length) {
      // Post-condition: the rewritten frontmatter must parse to exactly the
      // old values with those paths swapped - every occurrence, nothing else.
      let ok = false;
      try {
        const after = parseConcept(join(lines.join("\n"), split.body));
        ok = after !== null && JSON.stringify(after.frontmatter) === JSON.stringify(expected);
      } catch {
        ok = false;
      }
      if (ok) {
        for (const w of rewritten) changes.push(`path: ${w} (v0.3 resolves bare paths from the file's directory)`);
      } else {
        lines = linesBefore;
        for (const w of rewritten) leftovers.push({ rule: "path-root", detail: `${w.replace(" → ", " resolves only from the bundle root - write ")} by hand (could not rewrite it in place safely)` });
      }
    }
  }

  // Document-store paths now read as bundle-relative paths.
  for (const src of asList(fm.sources)) {
    const r = typeof src === "object" && src !== null ? (src as Record<string, unknown>).resource : undefined;
    if (typeof r !== "string") continue;
    const v = r.trim();
    if (SCHEME_RE.test(v) || v.startsWith("/") || v.startsWith(".") || v.endsWith(".md") || !STORE_PATH_RE.test(v)) continue;
    const asset = resolveFrom(relPath, v);
    if (ctx.allPaths && asset !== null && ctx.allPaths.has(asset)) continue; // an asset in this bundle
    leftovers.push({
      rule: "store-path",
      detail: `sources resource ${JSON.stringify(v)} reads as a path in this bundle under v0.3 - if it is a document-store file, give it a scheme (see docs/okf-v0.3.md#document-store-paths)`,
    });
  }

  // A descriptor that looks like a store path (spaces, a folder, an
  // extension): valid v0.3, so validate is silent, but a scheme would let a
  // reader follow it. A hint, never blocking.
  for (const src of asList(fm.sources)) {
    const r = typeof src === "object" && src !== null ? (src as Record<string, unknown>).resource : undefined;
    if (typeof r !== "string") continue;
    const v = r.trim();
    if (SCHEME_RE.test(v) || !/\s/.test(v) || !/\//.test(v) || !/\.[A-Za-z0-9]{2,5}$/.test(v)) continue;
    leftovers.push({
      rule: "descriptor-path",
      detail: `sources resource ${JSON.stringify(v)} reads as words, not a path - if it names a store file, write <store>:${v.replace(/^[^:/]*:\s*/, "").replace(/ /g, "%20")} so it can be followed (optional)`,
    });
  }

  // Trust: report, never repair.
  const outdated = outdatedVerifications(fm);
  if (outdated.length) {
    leftovers.push({
      rule: "verified-before-change",
      detail: `${outdated.length} verification(s) predate generated.at, so v0.3 no longer counts them toward the trust tier - re-check and add a new event, or accept the lower tier; never edit the timestamps`,
    });
  }
  if (lifecycle(fm) === "deprecated" && isAbsent(fm.superseded_by) && typeof fm.supersedes !== "string") {
    leftovers.push({ rule: "superseded-by", detail: "deprecated with no `superseded_by` - add the replacing concept's path if there is one (SPEC §5.4)" });
  }

  if (frozen && changes.length) {
    // Frozen records are reported, never edited.
    return {
      text: raw,
      changes: [],
      leftovers: [...leftovers, ...changes.map((c) => ({ rule: "frozen", detail: `would ${c}, but this file is frozen (immutable, constitution or mirrored) - change it by hand only where its rules allow` }))],
    };
  }
  return { text: changes.length ? join(lines.join("\n"), split.body) : raw, changes, leftovers };
}

/**
 * Leftovers that hold the version (or the 3.2 marker) and block a clean
 * `--check`: path work, and a source of truth only a person can date. Trust
 * and lifecycle judgments never block.
 */
export const BLOCKING_LEFTOVERS = new Set(["path-ambiguous", "path-root", "version-held", "parse", "undated-truth", "date-form", "marker-held"]);

export interface MigrateOptions {
  /** `--to 3.2`: run the opt-in 3.2 step on a brain that does not carry the marker yet. */
  to?: "3.2";
  /** The brain's `okf.sourceOfTruthTypes`. */
  sourceOfTruthTypes?: readonly string[];
}

/** Migrate a whole bundle (relPath → raw). Reserved files and concepts alike. */
export function migrateBundle(files: Map<string, string>, assets: Iterable<string> = [], opts: MigrateOptions = {}): MigrationResult {
  const out = new Map<string, string>();
  const changes: MigrationChange[] = [];
  const leftovers: MigrationLeftover[] = [];
  const relPaths = new Set([...files.keys()].filter((p) => p.endsWith(".md")));
  const allPaths = new Set([...relPaths, ...assets]);
  for (const [relPath, raw] of files) {
    if (!relPath.endsWith(".md")) continue;
    const r = migrateFile(relPath, raw, { relPaths, allPaths });
    if (r.text !== raw) out.set(relPath, r.text);
    for (const what of r.changes) changes.push({ path: relPath, what });
    for (const l of r.leftovers) leftovers.push({ path: relPath, ...l });
  }
  // SPEC §12.1: a bundle that still declares 0.2 keeps the root fallback for
  // bare paths. Declaring 0.3 switches it off, so the version moves only
  // once every bare path reads the same under both rules.
  const unresolvedPaths = leftovers.filter((l) => l.rule === "path-ambiguous" || l.rule === "path-root").length;
  if (unresolvedPaths && out.has("index.md")) {
    out.delete("index.md");
    const i = changes.findIndex((c) => c.path === "index.md");
    if (i >= 0) changes.splice(i, 1);
    leftovers.push({
      path: "index.md",
      rule: "version-held",
      detail: `okf_version stays as it is until the ${unresolvedPaths} path leftover(s) are fixed by hand; then run migrate again`,
    });
  }
  // v3.2: opt-in, or already opted in. It reads the bundle as the v0.3 step
  // leaves it, so both steps run in one pass and one write.
  const current = new Map(files);
  for (const [p, t] of out) current.set(p, t);
  const rootIndex = current.get("index.md");
  if (opts.to === "3.2" || (rootIndex !== undefined && carriesMarker(rootIndex))) {
    const r = migrate32(current, opts.sourceOfTruthTypes ?? DEFAULT_SOURCE_OF_TRUTH_TYPES, leftovers);
    for (const [p, t] of r.files) {
      if (t === files.get(p)) out.delete(p);
      else out.set(p, t);
    }
    changes.push(...r.changes);
    leftovers.push(...r.leftovers);
  }
  return { files: out, changes, leftovers };
}

// ── v3.2: dated sources of truth, edge as-of, the marker ────────────────────

function carriesMarker(rawIndex: string): boolean {
  try {
    return isMarker32Value(parseConcept(rawIndex.replace(/^\uFEFF/, ""))?.frontmatter[OKF_PROFILE_KEY]);
  } catch {
    return false;
  }
}

/** Canonical JSON: object keys sorted at every level, so an inserted key's position never reads as a difference. */
function canon(v: unknown): string {
  const sort = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(sort);
    if (typeof x === "object" && x !== null) {
      return Object.fromEntries(Object.keys(x).sort().map((k) => [k, sort((x as Record<string, unknown>)[k])]));
    }
    return x;
  };
  return JSON.stringify(sort(v ?? null));
}

/** Read a bundle out of migrate's texts, for the shared helpers (sources of truth, path resolution). */
function bundleFromTexts(texts: Map<string, string>): Bundle {
  const concepts: Concept[] = [];
  for (const [relPath, raw] of texts) {
    if (!relPath.endsWith(".md")) continue;
    try {
      const parsed = parseConcept(raw);
      concepts.push({ path: relPath, relPath, frontmatter: parsed?.frontmatter ?? {}, body: parsed?.body ?? raw, missingFrontmatter: parsed === null, chars: raw.length });
    } catch (err) {
      concepts.push({ path: relPath, relPath, frontmatter: {}, body: raw, missingFrontmatter: false, parseError: String(err) });
    }
  }
  return { root: "", concepts };
}

const FILE_DATE_RE = /^(\d{4}-\d{2}-\d{2})(?=[-_.])/;

/** Where the inferred `date:` goes: after `title:` (and its continuation lines), else after `type:`, else first. */
function dateInsertAt(lines: string[]): number {
  for (const key of ["title", "type"]) {
    const i = lines.findIndex((l) => new RegExp(`^${key}\\s*:`).test(l));
    if (i === -1) continue;
    let j = i + 1;
    while (j < lines.length && /^[ \t]+\S/.test(lines[j]!) ) j++;
    return j;
  }
  return 0;
}

/**
 * The 3.2 step over a whole bundle (post-v0.3 texts). Pure. Edits
 * frontmatter line by line and keeps every other byte; each rewrite must
 * re-parse to exactly the old frontmatter plus the added keys, or the file
 * is left alone and listed.
 */
function migrate32(
  texts: Map<string, string>,
  types: readonly string[],
  earlier: MigrationLeftover[],
): { files: Map<string, string>; changes: MigrationChange[]; leftovers: MigrationLeftover[] } {
  const files = new Map<string, string>();
  const changes: MigrationChange[] = [];
  const leftovers: MigrationLeftover[] = [];
  const bundle = bundleFromTexts(texts);
  const truths = sourcesOfTruth(bundle, types);

  // Pass 1: the date every concept will carry once this step is done.
  const dates = new Map<string, string>();
  const inferred = new Map<string, { date: string; from: string }>();
  let undatedLeft = 0;
  for (const c of bundle.concepts) {
    if (!isConcept(c)) continue;
    const d = datePart(c.frontmatter.date);
    if (d) {
      dates.set(c.relPath, d);
      continue;
    }
    if (!truths.has(c.relPath)) continue;
    if (isFrozen(c.frontmatter)) {
      leftovers.push({ path: c.relPath, rule: "frozen", detail: "an undated source of truth, but frozen (immutable, constitution or mirrored) - only its owner may add the `date`" });
      continue;
    }
    if (!isAbsent(c.frontmatter.date)) {
      undatedLeft++;
      leftovers.push({ path: c.relPath, rule: "date-form", detail: `\`date\` ${JSON.stringify(c.frontmatter.date)} is not a YYYY-MM-DD date - write the day it was true or observed by hand (it is never rewritten)` });
      continue;
    }
    const name = c.relPath.replace(/^.*\//, "");
    const fromName = FILE_DATE_RE.exec(name)?.[1];
    const g = c.frontmatter.generated;
    const fromGenerated = typeof g === "object" && g !== null && !Array.isArray(g) ? datePart((g as Record<string, unknown>).at) : null;
    const date = fromName && isDated(fromName) ? fromName : fromGenerated;
    if (!date) {
      undatedLeft++;
      leftovers.push({ path: c.relPath, rule: "undated-truth", detail: "a source of truth with no `date`, no date in its file name and no `generated.at` - add the day it was true or observed by hand" });
      continue;
    }
    dates.set(c.relPath, date);
    inferred.set(c.relPath, { date, from: fromName && isDated(fromName) ? "the file name" : "generated.at" });
  }

  // An absent `date` may still be a key with no value (`date:`, `date: ~`).
  // The inferred date replaces that line, and the stale flag with it, so the
  // rewrite never writes the key twice.
  const withInferredDate = (lines: string[], date: string): string[] => {
    const kept = lines.filter((l) => !/^date\s*:/.test(l) && !new RegExp(`^${escapeRe(DATE_INFERRED_KEY)}\\s*:`).test(l));
    const at = dateInsertAt(kept);
    return [...kept.slice(0, at), `date: ${date}`, `${DATE_INFERRED_KEY}: true`, ...kept.slice(at)];
  };
  // Pre-check each inferred date on its own, before any citer copies it to
  // an edge: a target whose rewrite would fail keeps no date, so no citer
  // records an as-of the target never received.
  for (const [rel, inf] of [...inferred]) {
    const raw = texts.get(rel)!;
    const split = splitFrontmatter(raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n"));
    const c = bundle.concepts.find((x) => x.relPath === rel)!;
    const expected: Record<string, unknown> = JSON.parse(JSON.stringify(c.frontmatter));
    expected.date = inf.date;
    expected[DATE_INFERRED_KEY] = true;
    let ok = false;
    try {
      const after = split ? parseConcept(join(withInferredDate(split.fm.split("\n"), inf.date).join("\n"), split.body)) : null;
      ok = after !== null && canon(after.frontmatter) === canon(expected);
    } catch {
      ok = false;
    }
    if (!ok) {
      inferred.delete(rel);
      dates.delete(rel);
      undatedLeft++;
      leftovers.push({ path: rel, rule: "undated-truth", detail: `could not add \`date: ${inf.date}\` in place safely - add the day it was true or observed by hand` });
    }
  }

  // Pass 2: rewrite each concept that gains a date or edge as-of dates.
  for (const c of bundle.concepts) {
    if (!isConcept(c)) continue;
    const raw = texts.get(c.relPath)!;
    const bom = raw.startsWith("\uFEFF") ? "\uFEFF" : "";
    const crlf = raw.includes("\r\n");
    const text = raw.slice(bom.length).replace(/\r\n/g, "\n");
    const split = splitFrontmatter(text);
    if (!split) continue;
    const fm = c.frontmatter;
    const frozen = isFrozen(fm);
    let lines = split.fm.split("\n");
    const expected: Record<string, unknown> = JSON.parse(JSON.stringify(fm));
    const what: string[] = [];

    const inf = inferred.get(c.relPath);
    if (inf) {
      lines = withInferredDate(lines, inf.date);
      expected.date = inf.date;
      expected[DATE_INFERRED_KEY] = true;
      what.push(`date: ${inf.date} inferred from ${inf.from} (x-animamesh-date-inferred: true until a person confirms it)`);
    }

    // Edge as-of: the cited concept's date, on each non-prior edge into the
    // bundle. Deprecated citers are history and frozen ones are reported.
    if (lifecycle(fm) !== "deprecated") {
      const citerDate = (() => {
        const g = fm.generated;
        return typeof g === "object" && g !== null && !Array.isArray(g) ? datePart((g as Record<string, unknown>).at) : null;
      })();
      const list = Array.isArray(fm.sources) ? fm.sources : isAbsent(fm.sources) ? [] : [fm.sources];
      let cursor = 0;
      let joined = lines.join("\n");
      const start = joined.search(/^sources\s*:/m);
      if (start !== -1) cursor = start;
      let added = 0;
      list.forEach((s, i) => {
        if (typeof s !== "object" || s === null || Array.isArray(s)) return;
        const e = s as Record<string, unknown>;
        if (typeof e.resource !== "string") return;
        const value = e.resource;
        const re = new RegExp(`resource\\s*:\\s*(["']?)${escapeRe(value.trim())}\\1(?=\\s*[,}\\n#]|\\s*$)`, "m");
        const found = re.exec(joined.slice(cursor));
        const at = found ? cursor + found.index : -1;
        if (found) cursor = at + found[0].length;
        if (e[LINEAGE_ROLE_KEY] === "prior" || edgeAsOf(e) !== null || !isAbsent(e[AS_OF_KEY])) return;
        const target = resolvePathField(bundle, c.relPath, value);
        const cited = target ? dates.get(target) : undefined;
        if (!target || !cited) return;
        if (frozen) {
          leftovers.push({ path: c.relPath, rule: "frozen", detail: `would add ${AS_OF_KEY}: ${cited} to the edge to ${target}, but this file is frozen - change it by hand only where its rules allow` });
          return;
        }
        if (citerDate === null || citerDate < cited) {
          leftovers.push({
            path: c.relPath,
            rule: "edge-as-of",
            detail:
              citerDate === null
                ? `the edge to ${target} has no ${AS_OF_KEY}, and this file records no \`generated\` to show it was written after ${cited} - add the as-of you relied on by hand`
                : `the edge to ${target} has no ${AS_OF_KEY}; this file (${citerDate}) predates the cited date (${cited}), so the value it relied on is unknown - add it by hand`,
          });
          return;
        }
        if (!found) {
          leftovers.push({ path: c.relPath, rule: "edge-as-of", detail: `could not find the edge to ${target} in the text to add ${AS_OF_KEY}: ${cited} - add it by hand` });
          return;
        }
        // Flow mapping: insert before the `}` that closes this entry. Block
        // mapping: a new line at the resource key's indentation.
        const close = joined.indexOf("}", at);
        const eol = joined.indexOf("\n", at);
        const lineEnd = eol === -1 ? joined.length : eol;
        if (close !== -1 && close < lineEnd) {
          let k = close;
          while (k > at && /\s/.test(joined[k - 1]!)) k--;
          const ins = `, ${AS_OF_KEY}: ${cited}`;
          joined = `${joined.slice(0, k)}${ins}${joined.slice(k)}`;
          cursor = k + ins.length;
        } else {
          const lineStart = joined.lastIndexOf("\n", at) + 1;
          const ins = `\n${" ".repeat(at - lineStart)}${AS_OF_KEY}: ${cited}`;
          joined = `${joined.slice(0, lineEnd)}${ins}${joined.slice(lineEnd)}`;
          cursor = lineEnd + ins.length;
        }
        if (Array.isArray(expected.sources)) (expected.sources[i] as Record<string, unknown>)[AS_OF_KEY] = cited;
        else (expected.sources as Record<string, unknown>)[AS_OF_KEY] = cited;
        added++;
      });
      lines = joined.split("\n");
      if (added) what.push(`${AS_OF_KEY} on ${added} edge(s), from the cited concepts' dates`);
    }

    if (!what.length) continue;
    // Post-condition: exactly the old frontmatter plus what was added.
    let ok = false;
    try {
      const after = parseConcept(join(lines.join("\n"), split.body));
      ok = after !== null && canon(after.frontmatter) === canon(expected);
    } catch {
      ok = false;
    }
    if (!ok) {
      leftovers.push({ path: c.relPath, rule: inf ? "undated-truth" : "edge-as-of", detail: `could not rewrite in place safely (${what.join("; ")}) - add it by hand` });
      if (inf) undatedLeft++;
      continue;
    }
    const next = join(lines.join("\n"), split.body);
    files.set(c.relPath, bom + (crlf ? next.replace(/\n/g, "\r\n") : next));
    for (const w of what) changes.push({ path: c.relPath, what: w });
  }

  // The marker: once nothing is left to date by hand and no path is
  // unsettled, so a marked brain never starts with an error.
  const root = texts.get("index.md");
  if (root !== undefined && !carriesMarker(root)) {
    const held = undatedLeft + earlier.filter((l) => l.rule === "path-ambiguous" || l.rule === "path-root" || l.rule === "version-held").length;
    const declared = bundle.concepts.find((x) => x.relPath === "index.md")?.frontmatter.okf_version;
    if (held || String(declared) !== OKF_VERSION) {
      leftovers.push({
        path: "index.md",
        rule: "marker-held",
        detail: held
          ? `${OKF_PROFILE_KEY} waits until the ${held} leftover(s) that date a source of truth or settle a path are fixed by hand; then run \`okf migrate --to 3.2 --write\` again`
          : `${OKF_PROFILE_KEY} waits until the bundle declares okf_version "${OKF_VERSION}"`,
      });
    } else {
      const bom = root.startsWith("\uFEFF") ? "\uFEFF" : "";
      const crlf = root.includes("\r\n");
      const text = root.slice(bom.length).replace(/\r\n/g, "\n");
      // An existing marker with another value ("3.2.0", "3.1") is replaced,
      // never joined by a second key; the result must parse with the marker.
      const existing = new RegExp(`^(---\\n(?:[\\s\\S]*?\\n)?)${escapeRe(OKF_PROFILE_KEY)}\\s*:[^\\n]*\\n`);
      const marked = existing.test(text)
        ? text.replace(existing, `$1${OKF_PROFILE_KEY}: "${OKF_PROFILE_3_2}"\n`)
        : text.replace(/^(---\n(?:[\s\S]*?\n)?okf_version:[^\n]*\n)/, `$1${OKF_PROFILE_KEY}: "${OKF_PROFILE_3_2}"\n`);
      let parses = false;
      try {
        parses = isMarker32Value(parseConcept(marked)?.frontmatter[OKF_PROFILE_KEY]);
      } catch {
        parses = false;
      }
      const next = parses ? marked : text;
      if (next !== text) {
        files.set("index.md", bom + (crlf ? next.replace(/\n/g, "\r\n") : next));
        changes.push({ path: "index.md", what: `index: ${OKF_PROFILE_KEY} "${OKF_PROFILE_3_2}" (the v3.2 rules apply from here: an undated source of truth is an error)` });
      } else {
        leftovers.push({ path: "index.md", rule: "marker-held", detail: `could not find \`okf_version\` in the root index to place ${OKF_PROFILE_KEY} after it - add \`${OKF_PROFILE_KEY}: "${OKF_PROFILE_3_2}"\` by hand` });
      }
    }
  }
  return { files, changes, leftovers };
}
