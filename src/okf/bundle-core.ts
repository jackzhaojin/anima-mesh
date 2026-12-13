import type { Frontmatter } from "./frontmatter.js";

/**
 * Bundle types + pure helpers — Workers-safe (no node built-ins). Disk
 * loading lives in bundle.ts; remote loading in instance/store-github.ts.
 */
export interface Concept {
  /** Absolute path on disk (fs bundles); equals relPath for remote bundles. */
  path: string;
  /** Path relative to the bundle root, POSIX separators. */
  relPath: string;
  frontmatter: Frontmatter;
  body: string;
  /** True when the file had no frontmatter block at all. */
  missingFrontmatter: boolean;
  /** Set when the frontmatter block existed but failed to parse. */
  parseError?: string;
  /** The file's length in characters as read (v3.2: the read cap an agent's declared read is cut at counts these). */
  chars?: number;
}

export interface Bundle {
  root: string;
  concepts: Concept[];
}

/**
 * SPEC §3.2 (v0.3): a concept is a non-reserved `.md` whose frontmatter
 * parses and declares a non-empty `type`. Anything else in the tree is
 * skipped by every consumer (trust, schemas, sharing).
 */
export function isConcept(c: Concept): boolean {
  if (c.missingFrontmatter || c.parseError) return false;
  const name = c.relPath.replace(/^.*\//, "");
  if (name === "index.md" || name === "log.md") return false;
  return typeof c.frontmatter.type === "string" && c.frontmatter.type.trim() !== "";
}

export function getConcept(bundle: Bundle, relPath: string): Concept | undefined {
  return bundle.concepts.find((c) => c.relPath === relPath);
}

export function conceptsByType(bundle: Bundle, type: string): Concept[] {
  return bundle.concepts.filter((c) => c.frontmatter.type === type);
}
