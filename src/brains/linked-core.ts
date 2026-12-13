import type { InstanceConfig } from "../instance/config-core.js";
import type { Bundle, Concept } from "../okf/bundle-core.js";
import { parseConcept } from "../okf/frontmatter.js";
import type { LinkedBrains, LinkedBrainView } from "../okf/lineage.js";
import { OKF_VERSION } from "../okf/trust.js";
import { readLinkedBrain } from "../sources/brains.js";
import type { SourceContext } from "../sources/types.js";
import type { ExportedConcept } from "./core.js";

/**
 * What every linked brain shares with this one, in the shape cross-brain
 * lineage reads (v3.2.3, docs/lineage.md "Across brains"). Workers-safe.
 *
 * Everything comes through `readLinkedBrain`, the same call the `brains`
 * context source makes: the EXPORTER's config and markings decide what is
 * in a view, and the relationship is checked from both sides. A linked
 * brain's bundle is never loaded here, so nothing unshared can reach
 * lineage, not even as a path or a title.
 *
 * The export is read without its size cap: a shared concept past the cap
 * would otherwise read as "not shared". Only frontmatter and body text of
 * shared concepts are held, in memory, for the length of one command.
 *
 * Paths inside a view are read by the current OKF rules (a path resolves
 * from its own file's folder, `/x` from the bundle root). The export does
 * not say which OKF version the other bundle declares, so the older
 * root fallback is never applied across a link: a bare root path in a
 * pre-0.3 bundle reads as "not shared (or does not exist)", which is the
 * safe way to be wrong.
 */

/** The shared concepts of one linked brain, parsed the way a bundle on disk is. */
export function sharedBundle(id: string, concepts: readonly ExportedConcept[]): Bundle {
  const out: Concept[] = [];
  for (const { relPath, content } of concepts) {
    const at = `brain://${id}/${relPath}`;
    try {
      const parsed = parseConcept(content);
      out.push(
        parsed === null
          ? { path: at, relPath, frontmatter: {}, body: content, missingFrontmatter: true, chars: content.length }
          : { path: at, relPath, frontmatter: parsed.frontmatter, body: parsed.body, missingFrontmatter: false, chars: content.length },
      );
    } catch (err) {
      out.push({ path: at, relPath, frontmatter: {}, body: content, missingFrontmatter: false, parseError: String(err), chars: content.length });
    }
  }
  // The root index carries the version path rules are read by. A view
  // rarely holds one (an index is seldom shared), so it gets a stand-in.
  if (!out.some((c) => c.relPath === "index.md")) {
    out.push({ path: `brain://${id}/index.md`, relPath: "index.md", frontmatter: { okf_version: OKF_VERSION }, body: "", missingFrontmatter: false });
  }
  return { root: `brain://${id}`, concepts: out };
}

/**
 * Read every link of `config` and return what lineage needs. Undefined for
 * a brain with no identity: it can neither link nor be linked, and a
 * `brain://` edge in it stays "outside the bundle". A link that cannot be
 * read is kept with the reason, so an edge into it can say why.
 */
export async function linkedBrains(config: InstanceConfig, ctx: SourceContext): Promise<LinkedBrains | undefined> {
  if (!config.brain) return undefined;
  const views = new Map<string, LinkedBrainView>();
  for (const link of config.links ?? []) {
    if (link.id === config.brain.id || views.has(link.id)) continue;
    const read = await readLinkedBrain(link, config.brain, { ...ctx, config }, { maxConcepts: Number.MAX_SAFE_INTEGER });
    views.set(link.id, read.view ? { bundle: sharedBundle(link.id, read.view.concepts) } : { problem: read.problem ?? "not read" });
  }
  return { self: config.brain.id, views };
}
