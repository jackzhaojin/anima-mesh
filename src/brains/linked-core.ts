import type { InstanceConfig } from "../instance/config-core.js";
import type { Bundle, Concept } from "../okf/bundle-core.js";
import { parseConcept } from "../okf/frontmatter.js";
import type { LinkedBrains, LinkedBrainView } from "../okf/lineage.js";
import { OKF_VERSION } from "../okf/trust.js";
import { readLinkedBrain } from "../sources/brains.js";
import type { SourceContext } from "../sources/types.js";
import { brainConfigProblems, type ExportedConcept } from "./core.js";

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
 * from its own file's folder, `/x` from the bundle root). The view's root
 * index is always a stand-in that declares the current version, even when
 * the other brain shares its real one, so the older root fallback is never
 * applied across a link: a bare root path in a pre-0.3 bundle reads as
 * "not shared (or does not exist)", which is the safe way to be wrong.
 *
 * Why a link was not read is said in this module's own words. The text a
 * failed read carries (an error message, the other side's config problem)
 * can name a path or an id the other brain never shared, so it is sorted
 * into one of a few fixed sentences and never passed through.
 */

/** The shared concepts of one linked brain, parsed the way a bundle on disk is. */
export function sharedBundle(id: string, concepts: readonly ExportedConcept[]): Bundle {
  const out: Concept[] = [];
  for (const { relPath, content } of concepts) {
    // The root index is replaced below: it only sets how paths are read.
    if (relPath === "index.md") continue;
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
  out.push({ path: `brain://${id}/index.md`, relPath: "index.md", frontmatter: { okf_version: OKF_VERSION }, body: "", missingFrontmatter: false });
  return { root: `brain://${id}`, concepts: out };
}

/** Why a link was not read, in a fixed sentence that carries nothing from the other brain. */
export function unreadReason(linkId: string, selfId: string, problem: string | undefined): string {
  const p = problem ?? "";
  // What this brain's own link says about its transports: its own config, safe to repeat.
  if (p.startsWith("not reachable on this tier")) return p;
  if (/declares no link to/.test(p)) return `'${linkId}' declares no link to '${selfId}' - a link is live only when both brains declare it`;
  if (p.startsWith("relationship mismatch")) return "the two brains declare relations that do not match - fix one side";
  if (p.startsWith("identity mismatch")) return `the brain at that location is not '${linkId}'`;
  if (/declares no identity/.test(p)) return "that brain declares no identity (brain.id)";
  if (/link config is invalid/.test(p)) return "that brain's link config is invalid";
  return "that brain could not be read this run";
}

/**
 * Read every link of `config` and return what lineage needs. Undefined for
 * a brain with no identity: it can neither link nor be linked, and a
 * `brain://` edge in it stays "outside the bundle". A link that cannot be
 * read is kept with the reason, so an edge into it can say why; a link map
 * that is itself invalid reads nothing (it fails closed), and every
 * `brain://` edge says so. Never throws: lineage of a local concept must
 * not depend on the state of another brain's checkout.
 */
export async function linkedBrains(config: InstanceConfig, ctx: SourceContext): Promise<LinkedBrains | undefined> {
  const self = config.brain;
  if (typeof self !== "object" || self === null || typeof self.id !== "string") return undefined;
  const views = new Map<string, LinkedBrainView>();
  if (brainConfigProblems(config).length > 0) {
    return { self: self.id, views, problem: "this brain's link config is invalid - run `anima-mesh validate`" };
  }
  for (const link of config.links ?? []) {
    if (link.id === self.id || views.has(link.id)) continue;
    try {
      const read = await readLinkedBrain(link, self, { ...ctx, config }, { maxConcepts: Number.MAX_SAFE_INTEGER });
      if (!read.view) {
        views.set(link.id, { problem: unreadReason(link.id, self.id, read.problem) });
        continue;
      }
      const shared = [...read.view.concepts];
      // Law flows down a containment link as constitutions, not as shared
      // concepts: a child's materialized copy cites `brain://<from>/constitution.md`.
      for (const c of read.view.constitutions ?? []) {
        if (c.from === link.id) {
          if (!shared.some((x) => x.relPath === "constitution.md")) shared.push({ relPath: "constitution.md", type: "constitution", content: c.content });
        } else if (c.from !== self.id && !views.has(c.from) && !(config.links ?? []).some((l) => l.id === c.from)) {
          // an ancestor further up, reached only through this parent
          views.set(c.from, { bundle: sharedBundle(c.from, [{ relPath: "constitution.md", type: "constitution", content: c.content }]) });
        }
      }
      views.set(link.id, { bundle: sharedBundle(link.id, shared) });
    } catch {
      views.set(link.id, { problem: unreadReason(link.id, self.id, undefined) });
    }
  }
  return { self: self.id, views };
}
