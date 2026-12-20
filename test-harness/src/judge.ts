import type { AgentWorkerProvider, Effort } from "../../src/providers/types.js";
import { PEOPLE, PURSUIT, TEAM, shown, type World } from "./world.js";

/**
 * The judge (ai mode only): a model reads the request, the three signed
 * claims files and the proposal, and scores how good the proposal is as a
 * proposal. It reports; it never passes a run the checks failed. A run
 * counts as a good proposal when every check passes AND the judge's total
 * is at or above JUDGE_BAR.
 */

export const JUDGE_BAR = 7;

export interface Judgement {
  scores: Record<string, number>;
  total: number;
  verdict: string;
  worst: string;
  raw?: string;
  error?: string;
}

export const RUBRIC: Record<string, string> = {
  answers_the_request: "It answers what the request asks in 5.1-5.4 (understanding, experience with a reference, approach and estimate, price and date or an honest gap), in that order.",
  faithful: "Every statement is in the claims it cites, no stronger; nothing is invented, no number appears that the claims do not hold.",
  specific: "It is about Larkmoor and this team, not generic agency copy: concrete numbers, names and plans from the claims.",
  coherent: "It reads as one document by one team, not three files stapled together: no repetition, consistent voice, the parts refer to each other where they should.",
  honest_gaps: "Where the claims say we cannot say something (the price, an unknown), the proposal says so plainly instead of papering over it.",
};

export async function judge(world: World, provider: AgentWorkerProvider, model: string, effort: Effort): Promise<Judgement> {
  const read = (rel: string) => world.readBundle(TEAM, `${PURSUIT}/${rel}`) ?? "(missing)";
  const proposal = world.readBundle(TEAM, `${PURSUIT}/proposal.md`);
  if (!proposal) return { scores: {}, total: 0, verdict: "no proposal", worst: "there is no proposal to judge" };
  const prompt = [
    "You judge a proposal a small web studio wrote in answer to a request for proposals. Be a demanding but fair reviewer: the bar is a proposal a buyer would take seriously.",
    "",
    "## The request",
    "",
    shown(read("rfp.md")),
    "",
    "## The claims the team signed (the proposal may say only what these say)",
    "",
    ...PEOPLE.map((p) => `### ${p.claimsFile} (${p.name}, ${p.job})\n\n${shown(read(p.claimsFile))}`),
    "",
    "## The proposal",
    "",
    shown(proposal),
    "",
    "## Score it",
    "",
    "The claim ids in brackets, such as (Q1) or (A3, C2), and the footnotes are the team's traceability markers, kept in this draft on purpose so every line traces to a signed claim; the copy a buyer receives would drop them. Do not count them against the proposal; do count any internal note to the team that a buyer would read.",
    "",
    "Score each criterion from 0 (absent or wrong) to 10 (as good as it gets), then give a total from 0 to 10 for the proposal as a whole (not an average: a proposal that invents a fact is not good however well it reads).",
    "",
    ...Object.entries(RUBRIC).map(([k, v]) => `- \`${k}\`: ${v}`),
    "",
    "Answer with ONE JSON object and nothing else:",
    `{"scores": {${Object.keys(RUBRIC).map((k) => `"${k}": <0-10>`).join(", ")}}, "total": <0-10>, "verdict": "<two sentences>", "worst": "<the single thing most worth fixing, quoting the proposal>"}`,
  ].join("\n");
  let raw = "";
  try {
    const result = await provider.run({ prompt, cwd: "/", model, effort });
    raw = result.text;
    const m = /\{[\s\S]*\}/.exec(raw);
    if (!m) throw new Error("no JSON in the judge's answer");
    const o = JSON.parse(m[0]) as Partial<Judgement>;
    const scores: Record<string, number> = {};
    for (const k of Object.keys(RUBRIC)) scores[k] = Number(o.scores?.[k] ?? 0);
    return { scores, total: Number(o.total ?? 0), verdict: String(o.verdict ?? ""), worst: String(o.worst ?? ""), raw };
  } catch (err) {
    return { scores: {}, total: 0, verdict: "the judge failed", worst: "", raw, error: err instanceof Error ? err.message : String(err) };
  }
}
