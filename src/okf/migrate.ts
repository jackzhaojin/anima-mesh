import { parseConcept } from "./frontmatter.js";
import { convertLegacyLog } from "./log.js";
import { asList, isAbsent, LIFECYCLE_VALUES, lifecycle, OKF_VERSION, outdatedVerifications } from "./trust.js";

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

/** Leftovers that hold the version or block a clean `--check`: path work only. Trust and lifecycle judgments never block. */
export const BLOCKING_LEFTOVERS = new Set(["path-ambiguous", "path-root", "version-held", "parse"]);

/** Migrate a whole bundle (relPath → raw). Reserved files and concepts alike. */
export function migrateBundle(files: Map<string, string>, assets: Iterable<string> = []): MigrationResult {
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
  return { files: out, changes, leftovers };
}
