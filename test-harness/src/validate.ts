import { loadBundle } from "../../src/okf/bundle.js";
import { checkConformance, type ConformanceIssue } from "../../src/okf/conformance.js";
import { diskLinkChecker } from "../../src/okf/conformance-fs.js";
import { brainIssues } from "../../src/brains/core.js";
import { loadInstance } from "../../src/instance/config.js";

/** `anima-mesh validate <brain>`, in process: the same checks, as data. */
export async function validateBrain(dir: string): Promise<{ errors: ConformanceIssue[]; warnings: ConformanceIssue[] }> {
  const instance = loadInstance(dir);
  const bundle = await loadBundle(instance.bundleDir);
  const okf = instance.config.okf as { outwardTypes?: string[]; sourceOfTruthTypes?: string[] } | undefined;
  const report = checkConformance(bundle, "animamesh", {
    linkExists: diskLinkChecker,
    ...(okf?.outwardTypes ? { outwardTypes: okf.outwardTypes } : {}),
    ...(okf?.sourceOfTruthTypes ? { sourceOfTruthTypes: okf.sourceOfTruthTypes } : {}),
  });
  const issues = [...report.issues, ...brainIssues(bundle, instance.config)];
  return {
    errors: issues.filter((i) => i.level === "error"),
    warnings: issues.filter((i) => i.level !== "error"),
  };
}

export const issueKey = (i: ConformanceIssue): string => `${i.rule}@${i.path ?? ""}:${i.message}`;
