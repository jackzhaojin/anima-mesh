import { existsSync } from "node:fs";
import * as path from "node:path";
import type { LinkChecker } from "./conformance.js";

/**
 * Disk-fidelity R4 link checker for filesystem bundles: resolves against
 * the concept's absolute path, so links to assets (non-.md files) are
 * checked too. A target outside the bundle root is external (SPEC §6,
 * v0.3): it passes unchecked, because a consumer must not read outside the
 * bundle from the local file system. Node-only.
 */
export const diskLinkChecker: LinkChecker = (concept, target) => {
  const root = concept.path.slice(0, concept.path.length - concept.relPath.length);
  const abs = path.resolve(path.dirname(concept.path), target);
  const rel = path.relative(root, abs);
  if (rel.startsWith("..") || path.isAbsolute(rel)) return true;
  return existsSync(abs);
};
