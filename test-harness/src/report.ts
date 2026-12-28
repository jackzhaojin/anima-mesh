import { copyFileSync, existsSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import type { Check } from "./checks.js";
import type { Judgement } from "./judge.js";
import { JUDGE_BAR } from "./judge.js";
import { paidFrom } from "./provider.js";
import type { Run, RunRecord } from "./run.js";
import { saveJson } from "./run.js";
import { PURSUIT, TEAM } from "./world.js";

/**
 * What a run leaves behind, in its folder under test-harness/runs/:
 *   report.md      the verdict, every check, spend, the judge's score
 *   report.json    the same as data (summary and series read it)
 *   transcript.md  every situation, decision, agent turn and contribution
 *   proposal.md    the proposal as it ended up in the team brain (if any)
 *   brains/        the four brains as the run left them
 * Credentials are never written: the options carry no env, and the
 * transcript holds only what people and agents said.
 */

export interface RunReport {
  label: string;
  mode: string;
  /** What reached the model in ai mode, and so who paid (not in reports from before v3.3.3). */
  harness?: string;
  passed: boolean;
  goodProposal: boolean | null;
  checks: Check[];
  judge?: Judgement;
  spend: { usd: number; calls: number; byWho: ReturnType<Run["meter"]["byWho"]> };
  counts: {
    agentTurns: number;
    contributionsAccepted: number;
    contributionsRefused: number;
    revisions: number;
    rounds: Record<string, number>;
  };
  startedAt: string;
  finishedAt?: string;
  seconds: number;
  aborted?: string;
}

export function buildReport(run: Run, checks: Check[], judgement?: Judgement): RunReport {
  const r = run.record;
  const passed = checks.every((c) => c.ok);
  const rounds: Record<string, number> = {};
  for (const t of r.agentTurns) {
    const k = `${t.brain === TEAM ? "editor" : t.brain}`;
    rounds[k] = (rounds[k] ?? 0) + 1;
  }
  return {
    label: r.options.label,
    mode: r.options.mode,
    ...(r.options.mode === "ai" ? { harness: r.options.harness } : {}),
    passed,
    goodProposal: r.options.mode === "ai" ? passed && !!judgement && !judgement.error && judgement.total >= JUDGE_BAR : null,
    checks,
    ...(judgement ? { judge: judgement } : {}),
    spend: { usd: run.meter.usd, calls: run.meter.calls.length, byWho: run.meter.byWho() },
    counts: {
      agentTurns: r.agentTurns.length,
      contributionsAccepted: r.contributions.filter((c) => c.ok).length,
      contributionsRefused: r.contributions.filter((c) => !c.ok).length,
      revisions: r.revisions.length,
      rounds,
    },
    startedAt: r.startedAt,
    ...(r.finishedAt ? { finishedAt: r.finishedAt } : {}),
    seconds: r.finishedAt ? Math.round((Date.parse(r.finishedAt) - Date.parse(r.startedAt)) / 1000) : 0,
    ...(r.aborted ? { aborted: r.aborted } : {}),
  };
}

/** What a run's calls came to. On a plan the dollars are a measure of size: nobody was charged them. */
function spent(rep: RunReport): string {
  const calls = `${rep.spend.calls} model call(s)`;
  const usd = `$${rep.spend.usd.toFixed(3)}`;
  const from = paidFrom(rep.harness);
  if (from === "plan") return `${calls} through ${rep.harness}, paid from the plan's usage limits (${usd} at API prices).`;
  if (from === "credits") return `${calls} through ${rep.harness}, ${usd} of API credits.`;
  return `${usd} in ${calls}.`;
}

export function reportMarkdown(rep: RunReport): string {
  const lines: string[] = [];
  const verdict = !rep.passed ? "FAILED" : rep.judge?.error ? "PASSED checks, not judged (the judge failed)" : rep.goodProposal === false ? "PASSED checks, proposal below the judge's bar" : "PASSED";
  lines.push(`# Run ${rep.label}: ${verdict}`, "");
  lines.push(`Mode ${rep.mode}. ${rep.counts.agentTurns} agent turn(s), ${rep.counts.contributionsAccepted} contribution(s) accepted, ${rep.counts.contributionsRefused} refused, ${rep.counts.revisions} revision(s). ${rep.seconds} s. ${spent(rep)}`, "");
  if (rep.aborted) lines.push(`**Aborted:** ${rep.aborted}`, "");
  lines.push(`## Checks: ${rep.checks.filter((c) => c.ok).length} of ${rep.checks.length} pass`, "");
  for (const c of rep.checks) {
    lines.push(`- ${c.ok ? "PASS" : "**FAIL**"} \`${c.id}\` ${c.title}`);
    for (const d of c.details.slice(0, 8)) lines.push(`  - ${d}`);
    if (c.details.length > 8) lines.push(`  - ... ${c.details.length - 8} more`);
  }
  lines.push("");
  if (rep.judge) {
    const j = rep.judge;
    lines.push(j.error ? "## Judge: no score" : `## Judge: ${j.total}/10 (bar ${JUDGE_BAR})`, "");
    if (j.error) lines.push(`The judge failed: ${j.error}`, "");
    for (const [k, v] of Object.entries(j.scores)) lines.push(`- ${k}: ${v}`);
    lines.push("", j.verdict, "", `Most worth fixing: ${j.worst}`, "");
  }
  lines.push("## Spend by who", "", `| who | calls | input tokens | output tokens | $${paidFrom(rep.harness) === "plan" ? " at API prices" : ""} |`, "|---|---|---|---|---|");
  for (const [who, s] of Object.entries(rep.spend.byWho)) lines.push(`| ${who} | ${s.calls} | ${s.inputTokens} | ${s.outputTokens} | ${s.usd.toFixed(3)} |`);
  lines.push("", "Agent turns by brain: " + Object.entries(rep.counts.rounds).map(([k, v]) => `${k} ${v}`).join(", "), "");
  return lines.join("\n");
}

export function transcriptMarkdown(r: RunRecord): string {
  const out: string[] = [`# Transcript: ${r.options.label}`, ""];
  let phase = "";
  for (const e of r.transcript) {
    if (e.phase !== phase) {
      phase = e.phase;
      out.push(`## ${phase}`, "");
    }
    const head = `**${e.at.slice(5, 16).replace("T", " ")} ${e.who}** (${e.kind})`;
    const text = e.kind === "situation" ? e.text.slice(0, 2500) + (e.text.length > 2500 ? "\n\n(... cut for the transcript)" : "") : e.text;
    out.push(head, "", text.split("\n").map((l) => `> ${l}`).join("\n"), "");
  }
  return out.join("\n");
}

export function saveReport(run: Run, rep: RunReport): void {
  const dir = run.opts.runDir;
  run.emit({
    phase: "done",
    who: "harness",
    kind: "event",
    text: rep.passed ? "all checks pass" : "some checks failed",
    data: {
      final: true,
      passed: rep.passed,
      goodProposal: rep.goodProposal,
      checks: rep.checks.map((c) => ({ id: c.id, title: c.title, ok: c.ok, detail: c.details[0] ?? "" })),
      ...(rep.judge && !rep.judge.error ? { judge: { total: rep.judge.total, verdict: rep.judge.verdict } } : {}),
    },
  });
  saveJson(path.join(dir, "report.json"), rep);
  saveJson(path.join(dir, "record.json"), run.record);
  writeFileSync(path.join(dir, "report.md"), reportMarkdown(rep), "utf8");
  writeFileSync(path.join(dir, "transcript.md"), transcriptMarkdown(run.record), "utf8");
  const proposal = run.world.bundlePath(TEAM, `${PURSUIT}/proposal.md`);
  if (existsSync(proposal)) copyFileSync(proposal, path.join(dir, "proposal.md"));
}

/** One line per run, for a series. */
export function seriesLine(rep: RunReport): string {
  const failed = rep.checks.filter((c) => !c.ok).map((c) => c.id);
  return `| ${rep.label} | ${rep.passed ? "pass" : "FAIL"} | ${rep.judge ? (rep.judge.error ? "failed" : rep.judge.total) : "-"} | ${rep.goodProposal === null || rep.judge?.error ? "-" : rep.goodProposal ? "yes" : "no"} | $${rep.spend.usd.toFixed(2)}${paidFrom(rep.harness) === "plan" ? " (plan)" : ""} | ${rep.seconds}s | ${failed.join(", ") || "-"} |`;
}

export const SERIES_HEAD = "| run | checks | judge | good proposal | spend | time | failed checks |\n|---|---|---|---|---|---|---|";
