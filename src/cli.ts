#!/usr/bin/env node
import * as path from "node:path";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { loadBundle } from "./okf/bundle.js";
import { isConcept } from "./okf/bundle-core.js";
import { checkConformance, formatReport, type ConformanceProfile } from "./okf/conformance.js";
import { diskLinkChecker } from "./okf/conformance-fs.js";
import "./providers/node-providers.js"; // register subprocess providers
import { loadInstance, CONFIG_FILENAME } from "./instance/config.js";
import { loadInstanceEnv } from "./instance/env.js";
import { GitHubInstanceStore } from "./instance/store-github.js";
import { githubToken } from "./instance/github-auth.js";
import { runAgent } from "./harness/run.js";
import { formatResults } from "./harness/verifiers.js";
import { ApprovalStore } from "./gates/approvals.js";
import { Ledger } from "./ledger/ledger.js";
import { scaffoldBrain } from "./init/scaffold.js";
import { loadAnswersFile, interactiveInterview, normalizeAnswers, agenticEnrich } from "./init/interview.js";
import { listAgentTemplates } from "./init/templates.js";
import { resolveProvider } from "./providers/index.js";
import { agentsFromBundle } from "./agents/concept.js";
import { deliverLatestReport } from "./channels/index.js";
import { heartbeat } from "./harness/heartbeat.js";
import { slackListenOnce } from "./harness/slack-listen.js";
import { buildAgentCard } from "./a2a/card.js";
import { exportLocalAgents } from "./local/agents.js";
import { listDefectDrafts, fileDefectDrafts } from "./defects/file.js";
import { inspectBrains, syncInherited } from "./brains/inspect.js";
import { brainIssues, assertMayDecide, BRAIN_KINDS } from "./brains/core.js";
import { connectGoogle } from "./connect/google.js";
import { buildOntology, formatOntology } from "./okf/ontology.js";
import { trustDigest, OKF_VERSION } from "./okf/trust.js";
import { BLOCKING_LEFTOVERS, migrateBundle } from "./okf/migrate.js";
import { checkUpgrade, formatUpgradeChecks } from "./okf/upgrade-check.js";
import { claimTiers, credit, formatClaimTiers, formatCredit } from "./okf/claims.js";
import { answersExit, claimsAnswers, formatClaimsAnswers } from "./okf/claims-answers.js";
import { checkClaimsFile, claimsPlan, formatClaimsCheck, formatClaimsPlan } from "./okf/claims-check.js";
import { formatTrace, portableId, writtenIn } from "./telemetry/otlp-core.js";
import { listTraceFiles, readAllSpans, readTraceFile, telemetryOn } from "./telemetry/files.js";
import { dreamCheck, dreamPlan, formatDreamCheck, formatDreamPlan } from "./okf/dream.js";
import { settleDaysOf } from "./okf/dream-timing.js";
import { typeList } from "./okf/facts.js";
import { OverlayStore } from "./instance/store-overlay.js";
import { FsInstanceStore } from "./instance/store-fs.js";
import { runAgentCore } from "./harness/run-core.js";
import { FakeProvider } from "./providers/index.js";
import { nodeSourceFs } from "./sources/local-files.js";
import { localBrainOpener } from "./brains/local.js";
import { linkedBrains } from "./brains/linked-core.js";
import { cpSync, mkdtempSync, rmSync, realpathSync, statSync } from "node:fs";
import { writeFileAtomic } from "./instance/atomic.js";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { flaggedJson, flaggedReport, formatFlagged, formatLineage, isFlagged, lineageIndex, lineageJson, upstream } from "./okf/lineage.js";
import { planIsoDates, isoDatePath } from "./okf/iso-dates.js";
import { addLogEntry } from "./okf/log.js";
import { dateStampFor } from "./harness/run-core.js";
import { mkdirSync, renameSync, rmdirSync } from "node:fs";
import type { BrainKind } from "./instance/config-core.js";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { assertNotLocal, localModeIssues } from "./instance/local-mode.js";
import { machineId } from "./instance/config.js";
import { sanitizeWriter } from "./instance/storage-core.js";
import { doctor, formatDoctor } from "./instance/doctor.js";
import { fileURLToPath } from "node:url";
import { EDIT_HOOK_MATCHER, editHookCommand, smokeTestEditHook, withEditHook, withoutEditHook } from "./okf/edit-hook.js";

/** This engine checkout (or built package): the folder above src/ or dist/. */
const ENGINE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * anima-mesh CLI — init / validate / run / gate / report.
 * Exported as main(argv) → exit code so the regression suite drives it
 * without subprocesses.
 */
export async function main(argv: string[], io: { log: (s: string) => void; error: (s: string) => void } = console): Promise<number> {
  const [command, ...rest] = argv;
  // `--help` anywhere prints the usage and does nothing else: no command
  // runs (and writes) because a flag it does not know was ignored.
  if (rest.includes("--help") || rest.includes("-h")) {
    io.log(usage());
    return 0;
  }
  try {
    switch (command) {
      case "init":
        return await cmdInit(rest, io);
      case "validate":
        return await cmdValidate(rest, io);
      case "run":
        return await cmdRun(rest, io);
      case "prompt":
        return await cmdPrompt(rest, io);
      case "gate":
        return await cmdGate(rest, io);
      case "report":
        return await cmdReport(rest, io);
      case "deliver":
        return await cmdDeliver(rest, io);
      case "heartbeat":
        return await cmdHeartbeat(rest, io);
      case "card":
        return await cmdCard(rest, io);
      case "export-local":
        return await cmdExportLocal(rest, io);
      case "defect":
        return await cmdDefect(rest, io);
      case "brains":
        return await cmdBrains(rest, io);
      case "connect":
        return await cmdConnect(rest, io);
      case "slack":
        return await cmdSlack(rest, io);
      case "ontology":
        return await cmdOntology(rest, io);
      case "okf":
        return await cmdOkf(rest, io);
      case "doctor":
        return await cmdDoctor(rest, io);
      case "templates":
        io.log(listAgentTemplates().join("\n"));
        return 0;
      case undefined:
      case "help":
      case "--help":
        io.log(usage());
        return command ? 0 : 2;
      default:
        io.error(`unknown command: ${command}\n\n${usage()}`);
        return 2;
    }
  } catch (err) {
    io.error(`error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

function usage(): string {
  return [
    "anima-mesh — the engine that animates a company-of-0 brain",
    "",
    "Usage:",
    "  anima-mesh init <dir> [--answers file.json] [--agentic [harness]]",
    "                        [--org NAME | --name NAME] [--principal NAME] [--principal-email EMAIL]",
    "                        [--kind person|org|team|group] [--brain-id ID] [--agents a,b,c]",
    "                        [--persona NAME] [--description TEXT]",
    "                        [--model MODEL] [--harness HARNESS] [--local]",
    "                        [--storage git|synced] [--provider onedrive|google-drive|dropbox] [--runner HOST]",
    "  anima-mesh validate <dir> [--profile okf|animamesh]",
    "  anima-mesh run <agent> [--instance dir | --instance github:owner/repo#ref]",
    "  anima-mesh prompt <agent> [--instance dir] [--section <heading>]",
    "                        the agent's exact prompt, rendered offline: fake model, no network, nothing written",
    "  anima-mesh gate list|approve <id>|deny <id> [--instance dir] [--by NAME] [--note TEXT]",
    "  anima-mesh report [--instance dir]",
    "  anima-mesh heartbeat [--instance dir] [--dry-run] [--no-deliver] [--force]",
    "  anima-mesh doctor [--instance dir]          storage health: conflict copies, unsyncable names,",
    "                        unreadable placeholders, junk that must not sync, ledger shards",
    "  anima-mesh deliver [--instance dir] [--agent NAME] [--channel c1,c2]",
    "  anima-mesh card [--instance dir] [--out FILE]",
    "  anima-mesh export-local [--instance dir] [--agents a,b | --all]",
    "  anima-mesh defect list|file <slug>|file --all [--instance dir]",
    "  anima-mesh brains [--instance dir]          who this brain is, its links, who can see what",
    "  anima-mesh brains sync [--instance dir]     materialize ancestor constitutions (child brains)",
    "  anima-mesh ontology [--instance dir]        type catalog, schemas, link types, cross-brain refs",
    `  anima-mesh okf trust [--instance dir]       OKF v${OKF_VERSION} trust tiers, lifecycle, stale + unattributed concepts`,
    "  anima-mesh okf migrate [--instance dir] [--to 3.2] [--write | --check]",
    `                        OKF v0.1/v0.2 -> v${OKF_VERSION} mechanical rewrite (dry run unless --write); lists what needs judgment;`,
    "                        --to 3.2 also dates sources of truth, adds edge as-of dates and sets the 3.2 marker",
    "  anima-mesh okf upgrade-check --since <git rev> | --baseline <folder> [--instance dir]",
    "                        an upgrade's validation gates: this bundle vs the bundle at <rev>, or vs a copy",
    "                        of the brain taken before the upgrade (no git needed) (exit 1 on FAIL)",
    "  anima-mesh okf lineage <bundle path> [--instance dir] [--depth n] [--json] [--strict] [--no-links]",
    "                        what a concept was made from (intent, evidence, prior, guidance) and what was built on it;",
    "                        flags \"upstream changed\", \"fact changed since cited\" and \"upstream changed via\" a successor;",
    "                        follows a brain://<id>/<path> source into what that linked brain shares (--no-links: this brain only)",
    "  anima-mesh okf lineage --flagged [--instance dir] [--json] [--strict] [--no-links]",
    "                        every flagged edge in the bundle, then what was built on them (--strict: exit 1 on a flag)",
    "  anima-mesh okf lineage --claims <bundle path> [--instance dir] [--json]",
    "                        each claim with its derived tier: stated, sourced, inferred (advisory); in a claims",
    "                        file with one section per claim, also its argument, limits, what it serves, who used it",
    "  anima-mesh okf trace <run or session id> | --list [--instance dir] [--json]",
    "                        a run's or a Claude Code session's spans from traces/ (telemetry: { traces: \"files\" })",
    "  anima-mesh okf credit <bundle path> [--instance dir] [--json]",
    "                        who contributed what to one output: footnotes, sources[].author, generated.by (no git)",
    "  anima-mesh okf dream plan [--instance dir] [--json] [--baseline-out <folder>] [--today yyyy-mm-dd]",
    "                        what a dream may fold (working and episodic notes, by folder), what it never touches,",
    "                        sizes; copies the bundle as the baseline for the check (writes nothing in the brain)",
    "  anima-mesh okf dream check [--instance dir] [--baseline <folder> | --since <rev>] [--dreamer <actor>] [--json]",
    "                        the gate before a dream's commit (default --since HEAD): nothing deleted, lineage kept,",
    "                        markings, dates and history carried, the log entry (exit 1 on any failure)",
    "  anima-mesh okf claims plan [--instance dir] [--json]",
    "                        the claims files and their shape: one section per claim, or the older footnoted sentences",
    "  anima-mesh okf claims check <bundle path> [--instance dir] [--since <rev> | --baseline <folder> | --shape] [--json]",
    "                        one claims file: every claim has evidence, an argument and what it serves, and nothing",
    "                        from the version before was lost (default --since HEAD in a git brain; --shape checks",
    "                        the shape alone, after a claim was changed on purpose; exit 1 on a failure)",
    "  anima-mesh okf claims report <bundle path> [--instance dir] [--json]",
    "                        the same report as `okf lineage --claims <bundle path>`",
    "  anima-mesh okf claims answers <request path> [<output path> ...] [--instance dir] [--json]",
    "                        a request point by point: the claims that answer each one (that the outputs took, when",
    "                        outputs are named), what a person left out on purpose, and what is open (exit 1 if any)",
    "  anima-mesh okf iso-dates [--instance dir] [--write]",
    "                        dated names yyyymmdd-slug -> yyyy-mm-dd-slug, links follow (dry run unless --write)",
    "  anima-mesh okf hook install|remove [--instance dir] [--dry-run]",
    "                        the OKF edit check: a Claude Code hook (this machine's .claude/settings.local.json)",
    "                        that reports problems in each concept Claude edits, to the session, as it edits",
    "  anima-mesh connect google [--instance dir] [--port N] [--no-open]",
    "                        one-time READ-ONLY Gmail + Calendar + Drive consent for the principal",
    "  anima-mesh slack listen [--instance dir] [--once] [--interval SECONDS] [--lookback MINUTES]",
    "                        answer @-mentions in Slack from the laptop tier (polls; no public endpoint)",
    "  anima-mesh templates",
  ].join("\n");
}

function flag(args: string[], name: string): string | undefined {
  const idx = args.indexOf(`--${name}`);
  if (idx === -1) return undefined;
  const val = args[idx + 1];
  return val && !val.startsWith("--") ? val : "";
}
function hasFlag(args: string[], name: string): boolean {
  return args.includes(`--${name}`);
}

async function cmdInit(args: string[], io: { log: (s: string) => void; error: (s: string) => void }): Promise<number> {
  const target = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1]?.startsWith("--") !== true);
  if (!target) {
    io.error("init: target directory required");
    return 2;
  }
  const answersFile = flag(args, "answers");
  let answers;
  if (answersFile) {
    answers = loadAnswersFile(answersFile);
  } else if ((flag(args, "org") !== undefined || flag(args, "name") !== undefined) && flag(args, "principal") !== undefined) {
    const kind = flag(args, "kind") || undefined;
    if (kind !== undefined && !BRAIN_KINDS.includes(kind as BrainKind)) {
      io.error(`init: --kind must be one of ${BRAIN_KINDS.join("|")}`);
      return 2;
    }
    answers = normalizeAnswers({
      orgName: (flag(args, "org") ?? flag(args, "name"))!,
      principalName: flag(args, "principal")!,
      principalEmail: flag(args, "principal-email") || undefined,
      brainKind: kind as BrainKind | undefined,
      brainId: flag(args, "brain-id") || undefined,
      personaName: flag(args, "persona") || undefined,
      description: flag(args, "description") || undefined,
      // No --agents: the scaffold picks the kind's default roster.
      agents: (flag(args, "agents") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
      defaultModel: flag(args, "model") || undefined,
      defaultHarness: flag(args, "harness") || undefined,
    });
  } else {
    answers = await interactiveInterview();
  }
  // Local mode (v2.3.6): nothing but the model call leaves the machine.
  if (hasFlag(args, "local")) answers = { ...answers, localOnly: true };
  // Synced storage (v2.3.7): OneDrive, SharePoint, Google Drive or Dropbox instead of git.
  const storage = flag(args, "storage");
  if (storage !== undefined && storage !== "git") {
    if (storage !== "synced") {
      io.error("init: --storage must be git or synced");
      return 2;
    }
    const provider = flag(args, "provider") || undefined;
    answers = {
      ...answers,
      storage: { kind: "synced" as const, ...(provider ? { provider: provider as "onedrive" } : {}), ...(flag(args, "runner") ? { runner: flag(args, "runner") } : {}) },
    };
  }

  if (hasFlag(args, "agentic")) {
    const harnessName = flag(args, "agentic") || "opencode";
    const provider = resolveProvider(harnessName);
    provider.assertConfigured();
    io.log(`agentic init: refining answers via ${provider.name}…`);
    answers = await agenticEnrich(answers, provider);
  }

  const result = await scaffoldBrain(target, answers);
  io.log(`scaffolded ${result.created.length} files into ${result.root}`);
  io.log(formatReport(result.conformance));
  return result.conformance.ok ? 0 : 1;
}

async function cmdValidate(args: string[], io: { log: (s: string) => void }): Promise<number> {
  const target = args.find((a) => !a.startsWith("--")) ?? ".";
  const profile = (flag(args, "profile") as ConformanceProfile) || "animamesh";
  const root = path.resolve(target);
  // Instance dir (has config) → validate its bundle; otherwise treat as a bundle dir.
  const instance = existsSync(path.join(root, CONFIG_FILENAME)) ? loadInstance(root) : undefined;
  const bundle = await loadBundle(instance?.bundleDir ?? root);
  const report = checkConformance(bundle, profile, {
    linkExists: diskLinkChecker,
    ...okfTypeOptions(instance?.config.okf, "sourceOfTruthTypes"),
    ...okfTypeOptions(instance?.config.okf, "outwardTypes"),
  });
  if (instance) {
    // Config-aware checks (v2.0.0): the link map, members, and share
    // markings only make sense against the instance config.
    report.issues.push(...brainIssues(bundle, instance.config));
    report.issues.push(...localModeIssues(instance.config));
    report.ok = !report.issues.some((i) => i.level === "error");
  }
  io.log(formatReport(report));
  return report.ok ? 0 : 1;
}

async function cmdRun(args: string[], io: { log: (s: string) => void }): Promise<number> {
  const agentName = args.find((a) => !a.startsWith("--"));
  if (!agentName) throw new Error("run: agent name required");
  const instanceRoot = flag(args, "instance") ?? ".";

  // github:owner/name#ref — run against a remote brain, zero local file
  // reads. Env (GITHUB_TOKEN, model keys) comes from any .env/.env.local in
  // the CURRENT directory plus process.env — run from the instance checkout
  // to pick up its keys.
  let report;
  if (instanceRoot.startsWith("github:")) {
    const spec = instanceRoot.slice("github:".length);
    const [repo, ref] = spec.split("#") as [string, string | undefined];
    if (!/^[^/]+\/[^/#]+$/.test(repo)) {
      throw new Error(`run: bad github instance '${instanceRoot}' — expected github:owner/name[#ref]`);
    }
    const env = loadInstanceEnv(process.cwd());
    const store = new GitHubInstanceStore({ repo, ref, token: await githubToken(env) });
    assertNotLocal(await store.loadConfig(), "running from a github: remote");
    report = await runAgent({
      store,
      agentName,
      providerCtx: { env },
      consumeWake: true,
      onProgress: (note) => io.log(`  ${note}`),
    });
  } else {
    report = await runAgent({
      instanceRoot,
      agentName,
      consumeWake: true,
      onProgress: (note) => io.log(`  ${note}`),
    });
  }
  io.log(`\nrun ${report.runId} — ${report.ok ? "OK" : "FAILED VERIFICATION"}`);
  io.log(formatResults(report.verifierResults));
  io.log(`report: ${report.reportPath}`);
  return report.ok ? 0 : 1;
}

async function cmdGate(args: string[], io: { log: (s: string) => void }): Promise<number> {
  const sub = args[0];
  const instanceRoot = flag(args, "instance") ?? ".";
  const instance = loadInstance(instanceRoot);
  const store = new ApprovalStore(instance.approvalsDir);

  if (sub === "list") {
    const records = store.list();
    if (records.length === 0) {
      io.log("no approval records");
      return 0;
    }
    for (const r of records) {
      io.log(`${r.status.toUpperCase().padEnd(8)} ${r.id}  ${r.actionType}  ${r.summary}  (by ${r.requestedBy} @ ${r.requestedAt})`);
    }
    return 0;
  }
  if (sub === "approve" || sub === "deny") {
    const id = args[1];
    if (!id) throw new Error(`gate ${sub}: approval id required`);
    // Without --by, the decider is the principal: with members declared,
    // that is the member whose email is the principal's.
    const principalEmail = instance.config.identity?.principal.email?.toLowerCase();
    const principalMember = principalEmail
      ? instance.config.identity?.members?.find((m) => m.email?.toLowerCase() === principalEmail)
      : undefined;
    const by = flag(args, "by") ?? principalMember?.id ?? "principal";
    // Multi-player: with members declared, the decider must be an owner or
    // approver member - checked in code before the record changes.
    const member = assertMayDecide(instance.config, by);
    const record = store.decide(id, sub === "approve" ? "approved" : "denied", member?.id ?? by, flag(args, "note"));
    io.log(`${record.status}: ${record.id} (${record.actionType}) by ${record.decidedBy}`);
    return 0;
  }
  throw new Error("gate: expected list|approve <id>|deny <id>");
}

async function cmdReport(args: string[], io: { log: (s: string) => void }): Promise<number> {
  const instanceRoot = flag(args, "instance") ?? ".";
  const instance = loadInstance(instanceRoot);
  const bundle = await loadBundle(instance.bundleDir);

  io.log(`# Instance status — ${instance.root}`);

  const agents = agentsFromBundle(bundle);
  io.log(`\n## Agents (${agents.length})`);
  for (const a of agents) {
    io.log(`- ${a.name} [${a.level}] ${a.harness}/${a.model}${a.commercial ? " (commercial, dual-gated)" : ""}`);
  }

  const pending = new ApprovalStore(instance.approvalsDir).list("pending");
  io.log(`\n## Pending approvals (${pending.length})`);
  for (const p of pending) io.log(`- ${p.id}: ${p.actionType} — ${p.summary}`);

  const ledger = new Ledger(instance.ledgerFile, { writer: instance.ledgerWriter });
  const entries = ledger.read().slice(-10);
  io.log(`\n## Last ${entries.length} ledger entries`);
  for (const e of entries) io.log(`- ${e.ts} ${e.agent} ${e.action} (${e.type})`);

  if (existsSync(instance.reportsDir)) {
    const reports = readdirSync(instance.reportsDir).filter((f) => f.endsWith(".md")).sort().slice(-5);
    io.log(`\n## Latest reports`);
    for (const r of reports) {
      const firstLine = readFileSync(path.join(instance.reportsDir, r), "utf8").split("\n").find((l) => l.startsWith("# ") || l.startsWith("## "));
      io.log(`- ${r}${firstLine ? ` — ${firstLine.replace(/^#+\s*/, "")}` : ""}`);
    }
  }
  return 0;
}

async function cmdDeliver(args: string[], io: { log: (s: string) => void }): Promise<number> {
  const instanceRoot = flag(args, "instance") ?? ".";
  const results = await deliverLatestReport(instanceRoot, {
    agent: flag(args, "agent") || undefined,
    channels: flag(args, "channel") ? flag(args, "channel")!.split(",").map((s) => s.trim()) : undefined,
    log: io.log,
  });
  for (const r of results) io.log(`${r.ok ? "✓" : "✗"} ${r.channel}: ${r.detail}`);
  return results.every((r) => r.ok) ? 0 : 1;
}

async function cmdSlack(args: string[], io: { log: (s: string) => void }): Promise<number> {
  if (args[0] !== "listen") throw new Error("slack: expected `slack listen`");
  const instanceRoot = flag(args, "instance") ?? ".";
  const lookbackMinutes = flag(args, "lookback") ? Number(flag(args, "lookback")) : undefined;
  const intervalS = flag(args, "interval") ? Number(flag(args, "interval")) : 30;
  const pass = async (): Promise<void> => {
    const r = await slackListenOnce({ instanceRoot, lookbackMinutes, log: (n) => io.log(`  ${n}`) });
    if (r.answered || r.failed || r.denied) io.log(`slack: ${r.answered} answered, ${r.failed} failed, ${r.denied} denied`);
  };
  if (hasFlag(args, "once")) {
    await pass();
    return 0;
  }
  io.log(`slack: listening every ${intervalS}s (Ctrl-C to stop)`);
  for (;;) {
    try {
      await pass();
    } catch (err) {
      io.log(`slack: pass failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    await new Promise((r) => setTimeout(r, intervalS * 1000));
  }
}

async function cmdHeartbeat(args: string[], io: { log: (s: string) => void }): Promise<number> {
  const instanceRoot = flag(args, "instance") ?? ".";
  const dryRun = hasFlag(args, "dry-run");
  // A synced brain has one runner (v2.3.7): two machines beating the same
  // folder would both run every due agent before sync caught up.
  const runner = loadInstance(instanceRoot).config.storage?.runner;
  if (runner && !dryRun && !hasFlag(args, "force") && sanitizeWriter(runner) !== machineId()) {
    io.log(
      `heartbeat: this brain's runner is "${runner}" and this machine is "${machineId()}". ` +
        `Run the beat there, change storage.runner, or pass --force (only when the runner is off).`,
    );
    return 2;
  }
  const result = await heartbeat({ instanceRoot, dryRun, onProgress: (n) => io.log(`  ${n}`) });

  io.log(`due: ${result.due.length ? result.due.map((d) => `${d.agent} (${d.reason})`).join(", ") : "none"}`);
  for (const s of result.skipped) io.log(`  skip ${s.agent}: ${s.reason}`);
  if (dryRun) return 0;

  for (const run of result.runs) {
    io.log(`${run.ok ? "✓" : "✗"} ${run.agent} run ${run.runId.slice(0, 8)} → ${run.reportPath}`);
  }
  for (const failure of result.failures) {
    io.log(`✗ ${failure.agent} FAILED: ${failure.error.slice(0, 300)}`);
  }

  // Deliver the hub's brief when configured and freshly produced.
  const instance = loadInstance(instanceRoot);
  const deliverAgent = instance.config.delivery?.deliverAgent;
  const channels = instance.config.delivery?.channels ?? [];
  if (!hasFlag(args, "no-deliver") && deliverAgent && channels.length > 0 && result.runs.some((r) => r.agent === deliverAgent && r.ok)) {
    const results = await deliverLatestReport(instanceRoot, { log: io.log });
    for (const r of results) io.log(`${r.ok ? "✓" : "✗"} delivered via ${r.channel}: ${r.detail}`);
  }
  return result.ok ? 0 : 1;
}

async function cmdCard(args: string[], io: { log: (s: string) => void }): Promise<number> {
  const instanceRoot = flag(args, "instance") ?? ".";
  const card = await buildAgentCard(instanceRoot);
  const json = JSON.stringify(card, null, 2);
  const out = flag(args, "out");
  if (out) {
    writeFileSync(out, json + "\n", "utf8");
    io.log(`agent card written to ${out}`);
  } else {
    io.log(json);
  }
  return 0;
}

async function cmdExportLocal(args: string[], io: { log: (s: string) => void }): Promise<number> {
  const instanceRoot = flag(args, "instance") ?? ".";
  const agentsFlag = flag(args, "agents");
  const result = await exportLocalAgents(instanceRoot, {
    names: agentsFlag ? agentsFlag.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
    all: hasFlag(args, "all"),
  });
  for (const rel of result.written) io.log(`wrote ${rel}`);
  for (const s of result.skipped) io.log(`skipped ${s.name}: ${s.reason}`);
  for (const rel of result.skills.installed) io.log(`installed skill ${rel}`);
  for (const r of result.skills.refused) io.log(`refused skill ${r.name}: ${r.reason}`);
  if (result.skills.linked) io.log("linked .agents/skills -> ../.claude/skills (Codex finds the skills there)");
  if (result.skills.linkError) io.log(`could not link .agents/skills (${result.skills.linkError}); Codex users can copy .claude/skills there`);
  io.log(
    result.written.length > 0
      ? "local agents exported — regenerate after editing bundle agent files or identity config"
      : "nothing exported",
  );
  return 0;
}

async function cmdDefect(args: string[], io: { log: (s: string) => void; error: (s: string) => void }): Promise<number> {
  // Positionals = tokens that neither are flags nor follow a flag — so
  // `defect file <slug> --instance <dir>` never reads <dir> as a slug.
  const positional = args.filter((a, i) => !a.startsWith("--") && args[i - 1]?.startsWith("--") !== true);
  const sub = positional[0];
  const instanceRoot = flag(args, "instance") ?? ".";
  if (sub === "list" || sub === undefined) {
    const drafts = listDefectDrafts(instanceRoot);
    if (drafts.length === 0) {
      io.log("no defect drafts");
      return 0;
    }
    for (const d of drafts) {
      const status = d.filedUrl ? `filed ${d.filedUrl}` : d.leaked.length > 0 ? `LEAKY (${d.leaked.join(", ")})` : "unfiled";
      io.log(`${d.slug} — ${d.title} [${status}]`);
    }
    return 0;
  }
  if (sub === "file") {
    const slugs = positional.slice(1);
    const all = hasFlag(args, "all");
    if (!all && slugs.length === 0) {
      io.error("defect file: name a draft slug or pass --all");
      return 2;
    }
    // Local, deliberate step: env token first, else the founder's gh session.
    let token = process.env.GITHUB_DEFECTS_TOKEN ?? process.env.GITHUB_TOKEN;
    if (!token) {
      try {
        token = execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim();
      } catch {
        /* gh absent/unauthenticated */
      }
    }
    if (!token) {
      io.error("defect file: no credential — set GITHUB_DEFECTS_TOKEN, GITHUB_TOKEN, or authenticate `gh`");
      return 1;
    }
    const result = await fileDefectDrafts({ instanceRoot, slugs: all ? undefined : slugs, all, token });
    for (const f of result.filed) io.log(`filed ${f.slug} → ${f.url}${f.duplicate ? " (already open — deduped)" : ""}`);
    for (const s of result.skipped) io.log(`skipped ${s.slug}: ${s.reason}`);
    return 0;
  }
  io.error(`defect: unknown subcommand '${sub}' (use list|file)`);
  return 2;
}

async function cmdBrains(args: string[], io: { log: (s: string) => void; error: (s: string) => void }): Promise<number> {
  const positional = args.filter((a, i) => !a.startsWith("--") && args[i - 1]?.startsWith("--") !== true);
  const sub = positional[0];
  const instanceRoot = path.resolve(flag(args, "instance") ?? ".");
  const env = loadInstanceEnv(instanceRoot);
  if (sub === undefined || sub === "show" || sub === "check") {
    const result = await inspectBrains(instanceRoot, env);
    io.log(result.text);
    return result.ok ? 0 : 1;
  }
  if (sub === "sync") {
    const result = await syncInherited(instanceRoot, env);
    if (result.note) io.log(result.note);
    for (const rel of result.written) io.log(`wrote bundle/${rel}`);
    for (const rel of result.unchanged) io.log(`current bundle/${rel}`);
    return 0;
  }
  io.error(`brains: unknown subcommand '${sub}' (use show|sync)`);
  return 2;
}

async function cmdOntology(args: string[], io: { log: (s: string) => void }): Promise<number> {
  const target = path.resolve(flag(args, "instance") ?? args.find((a) => !a.startsWith("--")) ?? ".");
  const instance = existsSync(path.join(target, CONFIG_FILENAME)) ? loadInstance(target) : undefined;
  const bundle = await loadBundle(instance?.bundleDir ?? target);
  const brain = instance?.config.brain;
  io.log(formatOntology(buildOntology(bundle), brain ? `${brain.id} (${brain.kind})` : path.basename(target)));
  return 0;
}

/** `okf` flags that take a value: the token after one is never a positional argument. */
const OKF_VALUE_FLAGS = new Set(["--instance", "--depth", "--since", "--baseline", "--baseline-out", "--to", "--profile", "--dreamer"]);

async function cmdOkf(args: string[], io: { log: (s: string) => void; error: (s: string) => void }): Promise<number> {
  const positional = args.filter((a, i) => !a.startsWith("--") && !OKF_VALUE_FLAGS.has(args[i - 1] ?? ""));
  const sub = positional[0];
  if (sub === "hook") return cmdOkfHook(positional[1], args, io);
  const target = path.resolve(flag(args, "instance") ?? (sub === "lineage" || sub === "credit" || sub === "trace" || sub === "dream" || sub === "claims" ? undefined : positional[1]) ?? ".");
  const instance = existsSync(path.join(target, CONFIG_FILENAME)) ? loadInstance(target) : undefined;
  const bundleDir = instance?.bundleDir ?? target;
  if (sub === "lineage") {
    // v3.2: one concept's tree, or --flagged for the whole bundle (02, R22).
    // --strict exits 1 on a direct flag: on the named concept's own edges,
    // or anywhere in the bundle with --flagged; the ripple never counts.
    const rel = positional[1]?.replace(/^\/+/, "").replace(/^bundle\//, "");
    if (hasFlag(args, "claims")) {
      // v3.2: each claim of one file with its derived tier (advisory).
      if (!rel || hasFlag(args, "flagged")) {
        io.error("okf lineage --claims: name one concept by its bundle path, e.g. `okf lineage --claims offers/2026-12-quote.md`");
        return 2;
      }
      const bundle = await loadBundle(bundleDir);
      const results = claimTiers(bundle, rel);
      if (!results) {
        io.error(`okf lineage --claims: no concept at ${rel} - check the bundle path`);
        return 2;
      }
      const title = bundle.concepts.find((c) => c.relPath === rel)?.frontmatter.title;
      io.log(hasFlag(args, "json") ? JSON.stringify({ schema: "anima-mesh/claims@1", path: rel, claims: results }, null, 2) : formatClaimTiers(rel, typeof title === "string" ? title : undefined, results));
      return 0;
    }
    const all = hasFlag(args, "flagged");
    if (all === Boolean(rel)) {
      io.error(
        all
          ? "okf lineage: --flagged reports the whole bundle - drop the path, or drop --flagged to see one concept"
          : "okf lineage: name a concept by its bundle path, e.g. `okf lineage decisions/2026/2026-06-08-x.md`, or pass --flagged for the whole bundle",
      );
      return 2;
    }
    const bundle = await loadBundle(bundleDir);
    // v3.2.3: read what each linked brain shares with this one, so a
    // brain:// source is followed like a local one. Only the exporter's own
    // export view is read (brains/linked-core.ts); --no-links skips it.
    const linked =
      instance && !hasFlag(args, "no-links")
        ? await linkedBrains(instance.config, { env: loadInstanceEnv(instance.root), config: instance.config, openLocalBrain: localBrainOpener(instance.root) })
        : undefined;
    const index = lineageIndex(bundle, linked);
    const json = hasFlag(args, "json");
    const strict = hasFlag(args, "strict");
    if (all) {
      const report = flaggedReport(bundle, index);
      io.log(json ? JSON.stringify(flaggedJson(report), null, 2) : formatFlagged(report));
      return strict && report.counts.flaggedEdges > 0 ? 1 : 0;
    }
    const depth = Number(flag(args, "depth") ?? 3);
    const d = Number.isFinite(depth) && depth > 0 ? depth : 3;
    const concept = bundle.concepts.find((c) => c.relPath === rel);
    if (!concept && (strict || json)) {
      io.error(`okf lineage: no concept at ${rel} - check the bundle path`);
      return 2;
    }
    // v3.2: the sessions and runs that wrote it, from the brain's trace files (telemetry on).
    const written = instance && concept ? writtenIn(readAllSpans(instance.root, instance.config), path.relative(instance.root, path.join(bundleDir, rel!)).split(path.sep).join("/")) : [];
    if (json) io.log(JSON.stringify({ ...lineageJson(bundle, rel!, d, index), ...(written.length ? { writtenIn: written } : {}) }, null, 2));
    else {
      io.log(formatLineage(bundle, rel!, d, index));
      if (written.length) {
        io.log(["", "written in:", ...written.slice(0, 10).map((w) => `  ${w.at.slice(0, 16).replace("T", " ")}  ${w.kind} ${w.id} (${w.what})`), ...(written.length > 10 ? [`  ... and ${written.length - 10} more`] : [])].join("\n"));
      }
    }
    if (!concept) return 0;
    return strict && upstream(bundle, concept, index).some(isFlagged) ? 1 : 0;
  }
  if (sub === "trust") {
    const bundle = await loadBundle(bundleDir);
    const d = trustDigest(bundle);
    const lines = [
      `OKF v${OKF_VERSION} trust - ${d.total} concept(s)`,
      `  tiers:     ${d.tiers["human-reviewed"]} human-reviewed · ${d.tiers["machine-confirmed"]} machine-confirmed · ${d.tiers.unverified} unverified`,
      `  lifecycle: ${d.lifecycle.stable} stable · ${d.lifecycle.draft} draft · ${d.lifecycle.deprecated} deprecated` +
        (d.lifecycle.unknown ? ` · ${d.lifecycle.unknown} unknown status (not current)` : ""),
      `  provenance: ${d.total - d.unattributed.length} attributed (sources or generated) · ${d.unattributed.length} unattributed`,
    ];
    const show = (label: string, cs: { relPath: string }[]) => {
      if (cs.length) lines.push("", `${label} (${cs.length}):`, ...cs.map((c) => `  ${c.relPath}`));
    };
    show("stale (past stale_after)", d.stale);
    show("draft", d.drafts);
    show("deprecated", d.deprecated);
    show("unknown status (v0.3: not stable)", d.unknownStatus);
    show("verified only before the last change (no longer counts)", d.verifiedBeforeChange);
    io.log(lines.join("\n"));
    return 0;
  }
  if (sub === "upgrade-check") {
    const root = instance?.root ?? target;
    const gates = async (before: Awaited<ReturnType<typeof loadBundle>>, label: string) => {
      const after = await loadBundle(bundleDir);
      const { files, assets } = readBundleFiles(bundleDir);
      const types = typeList(instance?.config.okf?.sourceOfTruthTypes);
      return checkUpgrade(before, after, {
        migrate: migrateBundle(files, assets, types ? { sourceOfTruthTypes: types } : {}),
        // v3.2: a `--to 3.2` dry run, so U0 can say why the marker is held.
        migrate32: migrateBundle(files, assets, { to: "3.2", ...(types ? { sourceOfTruthTypes: types } : {}) }),
        conformance: checkConformance(after, "animamesh", {
          linkExists: diskLinkChecker,
          ...(types ? { sourceOfTruthTypes: types } : {}),
          ...okfTypeOptions(instance?.config.okf, "outwardTypes"),
        }),
        baselineLabel: label,
      });
    };
    const base = await withBaseline("okf upgrade-check", args, root, bundleDir, io, { required: true });
    if (typeof base === "number") return base;
    try {
      const checks = await gates(base.bundle, base.label);
      io.log(formatUpgradeChecks(checks, base.shown, { folder: base.folder }));
      return checks.some((c) => c.status === "fail") ? 1 : 0;
    } finally {
      base.cleanup();
    }
  }
  if (sub === "dream") return cmdOkfDream(positional[1], args, instance, bundleDir, target, io);
  if (sub === "claims") {
    // v3.2.4: the code half of the claims skill (docs/lineage.md). The plan
    // says which claims files are in which shape; the check says a rewritten
    // one is whole and lost nothing. Writing and judging arguments is not code.
    const action = positional[1];
    const root = instance?.root ?? target;
    if ((action === "plan" || action === "check" || action === "report" || action === "answers") && !existsSync(path.join(bundleDir, "index.md"))) {
      io.error(`okf claims ${action}: ${target} is not a brain or an OKF bundle (no ${CONFIG_FILENAME}, no index.md) - pass --instance <brain>`);
      return 2;
    }
    if (action === "plan") {
      const plan = claimsPlan(await loadBundle(bundleDir));
      io.log(hasFlag(args, "json") ? JSON.stringify({ schema: "anima-mesh/claims-plan@1", ...plan }, null, 2) : formatClaimsPlan(plan));
      return 0;
    }
    if (action === "check") {
      const rel = positional[2]?.replace(/^\/+/, "").replace(/^bundle\//, "");
      if (!rel) {
        io.error("okf claims check: name one claims file by its bundle path, e.g. `okf claims check crm/proof-points.md`");
        return 2;
      }
      // The version before: what the caller names, else HEAD in a git brain.
      // A brain without git and without --baseline checks the shape alone.
      // --shape: no comparison with a version before (K1 to K3 and K10 run),
      // for a claim changed on purpose: a corrected number is not a loss.
      const shapeOnly = hasFlag(args, "shape");
      const named = flag(args, "since") !== undefined || flag(args, "baseline") !== undefined;
      if (shapeOnly && named) {
        io.error("okf claims check: --shape checks the shape alone - drop it, or drop --since/--baseline");
        return 2;
      }
      // HEAD is the default only when it holds this bundle: a brain that sits
      // untracked inside some other repository has no version before there.
      const bundleRel = path.relative(root, bundleDir).split(path.sep).join("/") || ".";
      const inGit = !named && !shapeOnly && spawnSync("git", ["-C", root, "cat-file", "-e", `HEAD:./${bundleRel === "." ? "" : `${bundleRel}/`}index.md`]).status === 0;
      const base = named || inGit ? await withBaseline("okf claims check", args, root, bundleDir, io, { required: true, ...(inGit ? { defaultSince: "HEAD" } : {}) }) : null;
      if (typeof base === "number") return base;
      try {
        const result = checkClaimsFile(await loadBundle(bundleDir), rel, base?.bundle ?? null);
        if (!result) {
          io.error(`okf claims check: no concept at ${rel} - check the bundle path`);
          return 2;
        }
        io.log(hasFlag(args, "json") ? JSON.stringify({ schema: "anima-mesh/claims-check@1", ...result, against: base?.shown ?? null }, null, 2) : formatClaimsCheck(result, base?.shown ?? null));
        return result.rules.some((r) => r.status === "fail") ? 1 : 0;
      } finally {
        base?.cleanup();
      }
    }
    if (action === "report") {
      // The same report as `okf lineage --claims <path>`, under the name the skill uses.
      const rel = positional[2]?.replace(/^\/+/, "").replace(/^bundle\//, "");
      const bundle = rel ? await loadBundle(bundleDir) : null;
      const results = rel && bundle ? claimTiers(bundle, rel) : null;
      if (!rel || !bundle || !results) {
        io.error(rel ? `okf claims report: no concept at ${rel} - check the bundle path` : "okf claims report: name one claims file by its bundle path, e.g. `okf claims report crm/proof-points.md`");
        return 2;
      }
      const title = bundle.concepts.find((c) => c.relPath === rel)?.frontmatter.title;
      io.log(hasFlag(args, "json") ? JSON.stringify({ schema: "anima-mesh/claims@1", path: rel, claims: results }, null, 2) : formatClaimTiers(rel, typeof title === "string" ? title : undefined, results));
      return 0;
    }
    if (action === "answers") {
      // v3.3: the request read from its own side, before an output leaves.
      // No numbered points is not a pass: exit 2, as for anything it could not check.
      const [request, ...outputs] = positional.slice(2).map((p) => p.replace(/^\/+/, "").replace(/^bundle\//, ""));
      if (!request) {
        io.error("okf claims answers: name the request by its bundle path, and the output that answers it, e.g. `okf claims answers pursuits/rfp.md pursuits/proposal.md`");
        return 2;
      }
      const bundle = await loadBundle(bundleDir);
      // An output that is there and cannot be read as a concept has answered nothing: said, never passed over.
      const missing = [request, ...outputs].filter((p) => !bundle.concepts.some((c) => c.relPath === p && isConcept(c)));
      const result = missing.length ? null : claimsAnswers(bundle, request, outputs);
      if (!result) {
        io.error(`okf claims answers: no concept at ${missing.join(", ") || request} - check the bundle path, and that its front matter parses and has a type`);
        return 2;
      }
      io.log(hasFlag(args, "json") ? JSON.stringify({ schema: "anima-mesh/claims-answers@1", ...result }, null, 2) : formatClaimsAnswers(result));
      return answersExit(result);
    }
    io.error("okf claims: say `plan`, `check <bundle path>`, `report <bundle path>` or `answers <request path> [<output path> ...]`, e.g. `okf claims plan --instance <brain>`");
    return 2;
  }
  if (sub === "trace") {
    // v3.2: one run's or session's trace from `traces/` (telemetry on).
    if (!instance) {
      io.error("okf trace: no brain here - pass --instance <brain>");
      return 2;
    }
    const files = listTraceFiles(instance.root, instance.config);
    if (hasFlag(args, "list")) {
      if (!files.length) io.log(telemetryOn(instance.config) ? "no traces yet" : 'telemetry is off: set "telemetry": { "traces": "files" } in animamesh.config.json');
      for (const f of files) io.log(`${f.kind} ${f.id}`);
      return 0;
    }
    const id = positional[1];
    if (!id) {
      io.error("okf trace: name a run id or a session id (`okf trace <id> --instance <brain>`), or pass --list");
      return 2;
    }
    const want = portableId(id);
    // An exact id wins; otherwise a unique prefix (ids are long uuids).
    const exact = files.filter((f) => f.id === want);
    const match = exact.length ? exact : files.filter((f) => f.id.startsWith(want));
    if (match.length !== 1) {
      io.error(match.length ? `okf trace: ${match.length} traces start with ${id}: ${match.map((m) => m.id).join(", ")}` : `okf trace: no trace for ${id}${telemetryOn(instance.config) ? "" : " (telemetry is off)"}`);
      return 2;
    }
    const spans = readTraceFile(match[0]!.file);
    io.log(hasFlag(args, "json") ? JSON.stringify({ schema: "anima-mesh/trace@1", kind: match[0]!.kind, id: match[0]!.id, spans }, null, 2) : formatTrace(`${match[0]!.kind} ${match[0]!.id}`, spans));
    return 0;
  }
  if (sub === "credit") {
    // v3.2: who contributed what to one output, from the bundle alone (never git).
    const rel = positional[1]?.replace(/^\/+/, "").replace(/^bundle\//, "");
    if (!rel) {
      io.error("okf credit: name an output by its bundle path, e.g. `okf credit offers/2026-12-quote.md --instance <brain>`");
      return 2;
    }
    const rows = credit(await loadBundle(bundleDir), rel);
    if (!rows) {
      io.error(`okf credit: no concept at ${rel} - check the bundle path`);
      return 2;
    }
    io.log(hasFlag(args, "json") ? JSON.stringify({ schema: "anima-mesh/credit@1", path: rel, contributors: rows }, null, 2) : formatCredit(rel, rows));
    return 0;
  }
  if (sub === "migrate") {
    // v3.2: `--to 3.2` opts a brain into dated sources of truth (02, R8);
    // once it carries the marker, every migrate run includes that step.
    const to = flag(args, "to");
    if (to !== undefined && to !== "3.2") {
      io.error("okf migrate: --to takes 3.2, the opt-in step for dated sources of truth (plain `okf migrate` does the OKF v0.3 step)");
      return 2;
    }
    const { files, assets } = readBundleFiles(bundleDir);
    const result = migrateBundle(files, assets, {
      ...(to === "3.2" ? { to: "3.2" as const } : {}),
      ...okfTypeOptions(instance?.config.okf, "sourceOfTruthTypes"),
    });
    const write = hasFlag(args, "write");
    for (const c of result.changes) io.log(`${write ? "changed" : "would change"} ${c.path}: ${c.what}`);
    // Atomic, like every other engine write: a sync client sees the old file or the new one.
    if (write) for (const [rel, text] of result.files) writeFileAtomic(path.join(bundleDir, rel), text);
    if (result.leftovers.length) {
      io.log(`\nneeds judgment (${result.leftovers.length}) - the mechanical pass never guesses trust or provenance:`);
      for (const l of result.leftovers) io.log(`  [${l.rule}] ${l.path}: ${l.detail}`);
    }
    io.log(
      `\n${result.files.size} file(s) ${write ? "rewritten" : "would be rewritten (dry run - pass --write)"}; ` +
        `${result.leftovers.length} leftover(s). Then: anima-mesh validate${instance ? ` ${target}` : ""}`,
    );
    // --check: a CI / pre-upgrade gate - non-zero while anything is pending.
    // Trust and lifecycle judgments (re-check or accept a tier drop) never
    // block: only pending rewrites and unsettled paths do.
    if (hasFlag(args, "check") && !write && (result.files.size > 0 || result.leftovers.some((l) => BLOCKING_LEFTOVERS.has(l.rule)))) return 1;
    return 0;
  }
  if (sub === "iso-dates") {
    // The whole instance, not just the bundle: reports, agent artifacts and
    // the repo's own docs link to dated memory too. The ledger is append-only
    // and never touched; lockfiles and secrets are never read; `local-only/`
    // (frozen local material the engine never reads) stays as it was.
    const root = instance?.root ?? target;
    const SKIP_DIRS = new Set([".git", "node_modules", ".wrangler", "dist", ".playwright-cli", ".playwright-mcp", "local-only"]);
    const TEXT_EXT = /\.(md|markdown|json|ya?ml|txt|ts|js|mjs|html|svg|toml|csv)$/i;
    const SKIP_FILE = /(^\.env|\.jsonl$|^package-lock\.json$|^pnpm-lock\.yaml$|^yarn\.lock$|^\.DS_Store$)/;
    const paths: string[] = [];
    const texts = new Map<string, string>();
    const walk = (dir: string, rel: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, e.name);
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) {
          if (!SKIP_DIRS.has(e.name)) walk(abs, r);
        } else if (e.isFile() && !SKIP_FILE.test(e.name)) {
          paths.push(r);
          if (TEXT_EXT.test(e.name)) texts.set(r, readFileSync(abs, "utf8"));
        }
      }
    };
    walk(root, "");
    const plan = planIsoDates(paths, texts);
    const write = hasFlag(args, "write");
    if (plan.clashes.length) {
      io.error(`iso-dates: ${plan.clashes.length} name clash(es) - nothing changed:`);
      for (const c of plan.clashes) io.error(`  ${c.from} -> ${c.to} (already exists)`);
      return 1;
    }
    for (const r of plan.renames) io.log(`${write ? "renamed" : "would rename"} ${r.from} -> ${r.to}`);
    for (const [p, n] of plan.counts) io.log(`${write ? "rewrote" : "would rewrite"} ${n} reference(s) in ${isoDatePath(p)}`);
    const refs = [...plan.counts.values()].reduce((a, b) => a + b, 0);
    if (write && plan.renames.length) {
      for (const r of plan.renames) {
        mkdirSync(path.dirname(path.join(root, r.to)), { recursive: true });
        renameSync(path.join(root, r.from), path.join(root, r.to));
      }
      for (const [p, text] of plan.rewrites) writeFileAtomic(path.join(root, isoDatePath(p)), text);
      // Old dated folders are empty now; remove them deepest first.
      const oldDirs = new Set<string>();
      for (const r of plan.renames) {
        const segs = r.from.split("/").slice(0, -1);
        for (let i = segs.length; i > 0; i--) oldDirs.add(segs.slice(0, i).join("/"));
      }
      for (const d of [...oldDirs].sort((a, b) => b.length - a.length)) {
        const abs = path.join(root, d);
        if (existsSync(abs) && readdirSync(abs).length === 0) rmdirSync(abs);
      }
      const logPath = path.join(instance?.bundleDir ?? bundleDir, "log.md");
      if (existsSync(logPath)) {
        const entry =
          `### Dated names to ISO 8601\n\n` +
          `${plan.renames.length} file(s) renamed from \`yyyymmdd-slug\` to \`yyyy-mm-dd-slug\` by ` +
          `\`anima-mesh okf iso-dates\`, so names read like the \`date:\` metadata and these headings. ` +
          `${refs} reference(s) in ${plan.counts.size} file(s) followed, including links in older ` +
          `entries of this log: a mechanical link fix, not a change to what they record.`;
        const [heading, para] = entry.split("\n\n") as [string, string];
        const wrapped: string[] = [];
        for (const word of para.split(" ")) {
          const last = wrapped.length - 1;
          if (last >= 0 && wrapped[last]!.length + word.length < 76) wrapped[last] += ` ${word}`;
          else wrapped.push(word);
        }
        writeFileAtomic(logPath, addLogEntry(readFileSync(logPath, "utf8"), dateStampFor(new Date()), `${heading}\n\n${wrapped.join("\n")}`));
      }
    }
    if (plan.unresolved.length) {
      io.log(`\nstill mentions a compact dated name with no file here (${plan.unresolved.length}) - fix by hand:`);
      for (const u of plan.unresolved) io.log(`  ${u.path}: ${u.name}`);
    }
    io.log(
      `\n${plan.renames.length} file(s) ${write ? "renamed" : "would be renamed"}, ${refs} reference(s) in ` +
        `${plan.counts.size} file(s)${write ? "" : " (dry run - pass --write)"}. Then: anima-mesh validate${instance ? ` ${target}` : ""}`,
    );
    return 0;
  }
  io.error("okf: use `okf trust`, `okf migrate [--write]`, `okf lineage <path>`, `okf dream plan|check` or `okf iso-dates [--write]`");
  return 2;
}

interface Baseline {
  bundle: Awaited<ReturnType<typeof loadBundle>>;
  /** For the report header. */
  shown: string;
  label: string;
  folder: boolean;
  cleanup: () => void;
}

/**
 * The bundle before a change, for upgrade-check (v3.0.1) and dream check
 * (v3.2): `--baseline <folder>`, a copy taken before (no git needed; never
 * the brain itself, a folder inside it or around it), or `--since <rev>`,
 * read from git without touching the working tree. Returns an exit code on
 * a usage error.
 */
async function withBaseline(
  cmd: string,
  args: string[],
  root: string,
  bundleDir: string,
  io: { log: (s: string) => void; error: (s: string) => void },
  opts: { required: boolean; defaultSince?: string },
): Promise<Baseline | number> {
  const baseline = flag(args, "baseline");
  const since = flag(args, "since") ?? (baseline === undefined ? opts.defaultSince : undefined);
  const bundleRel = path.relative(root, bundleDir).split(path.sep).join("/") || ".";
  if (flag(args, "since") !== undefined && baseline !== undefined) {
    io.error(`${cmd}: pass --since <git rev> or --baseline <folder>, not both`);
    return 2;
  }
  if (baseline !== undefined) {
    if (!baseline || baseline.startsWith("-")) {
      io.error(`${cmd}: --baseline takes a folder: the copy of the brain (or of its bundle) taken before the change`);
      return 2;
    }
    const baseAbs = path.resolve(baseline);
    if (!existsSync(baseAbs) || !statSync(baseAbs).isDirectory()) {
      io.error(`${cmd}: ${baseAbs} is not a folder`);
      return 2;
    }
    if (insideOrAround(baseAbs, root)) {
      io.error(`${cmd}: ${baseAbs} is the brain itself, a folder inside it or a folder around it - pass the copy taken before the change, in a folder of its own`);
      return 2;
    }
    const baseBundle = [path.join(baseAbs, bundleRel), baseAbs].find((d) => existsSync(path.join(d, "index.md")));
    if (!baseBundle) {
      io.error(`${cmd}: no bundle in ${baseAbs} - pass a copy of the brain folder (with ${bundleRel}/index.md) or of its bundle (with index.md)`);
      return 2;
    }
    return { bundle: await loadBundle(baseBundle), shown: baseAbs, label: `the copy in ${baseAbs}`, folder: true, cleanup: () => {} };
  }
  if (!since) {
    io.error(
      `${cmd}: name the baseline with --since <git rev> (the commit before the change) or, ` +
        `for a brain without git, --baseline <folder> (a copy of the brain taken before the change)`,
    );
    return 2;
  }
  if (since.startsWith("-")) {
    io.error(`${cmd}: --since takes a commit (a sha, tag or branch), not an option`);
    return 2;
  }
  const repo = spawnSync("git", ["-C", root, "rev-parse", "--git-dir"]);
  if (repo.error || repo.status !== 0) {
    io.error(`${cmd}: ${root} is not in a git repository - for a brain without git (a synced folder), compare with a copy of the brain taken before the change: --baseline <folder>`);
    return 2;
  }
  const resolved = spawnSync("git", ["-C", root, "rev-parse", "--verify", "--quiet", "--end-of-options", `${since}^{commit}`]);
  if (resolved.status !== 0) {
    io.error(`${cmd}: ${since} is not a commit in ${root}`);
    return 2;
  }
  const sha = resolved.stdout.toString().trim();
  const tmp = mkdtempSync(path.join(tmpdir(), "anima-mesh-baseline-"));
  const cleanup = () => rmSync(tmp, { recursive: true, force: true });
  // The baseline bundle, read from git without touching the working tree.
  const archive = spawnSync("git", ["-C", root, "archive", "--format=tar", sha, "--", bundleRel], { maxBuffer: 2 ** 31 });
  if (archive.status !== 0) {
    cleanup();
    io.error(`${cmd}: cannot read ${bundleRel} at ${since}: ${archive.stderr.toString().trim()}`);
    return 2;
  }
  const untar = spawnSync("tar", ["-x", "-C", tmp], { input: archive.stdout });
  if (untar.status !== 0) {
    cleanup();
    io.error(`${cmd}: cannot unpack the baseline: ${untar.stderr.toString().trim()}`);
    return 2;
  }
  let bundle: Baseline["bundle"];
  try {
    bundle = await loadBundle(path.join(tmp, bundleRel));
  } catch (err) {
    cleanup(); // the caller's finally never sees a baseline that failed to load
    throw err;
  }
  return { bundle, shown: `${since} (${sha.slice(0, 12)})`, label: `${since} = ${sha.slice(0, 12)}`, folder: false, cleanup };
}

/** True when `folder` is `root`, inside it, or around it (both resolved through symlinks when they exist). */
function insideOrAround(folder: string, root: string): boolean {
  // A folder that does not exist yet resolves through its nearest existing
  // parent, so a symlinked temp root (/var -> /private/var) still compares.
  const real = (p: string): string => {
    let dir = path.resolve(p);
    const rest: string[] = [];
    while (!existsSync(dir) && path.dirname(dir) !== dir) {
      rest.unshift(path.basename(dir));
      dir = path.dirname(dir);
    }
    return path.join(existsSync(dir) ? realpathSync(dir) : dir, ...rest);
  };
  const within = (child: string, parent: string) => {
    const r = path.relative(parent, child);
    return r === "" || (!r.startsWith("..") && !path.isAbsolute(r));
  };
  const a = real(folder);
  const b = real(root);
  return within(a, b) || within(b, a);
}

/**
 * `okf dream plan|check` (v3.2.0, docs/dreaming.md): the code half of
 * dreaming. The plan guides the dream skill and copies the bundle as the
 * baseline; the check gates the commit.
 */
async function cmdOkfDream(
  action: string | undefined,
  args: string[],
  instance: ReturnType<typeof loadInstance> | undefined,
  bundleDir: string,
  target: string,
  io: { log: (s: string) => void; error: (s: string) => void },
): Promise<number> {
  const root = instance?.root ?? target;
  const types = typeList(instance?.config.okf?.sourceOfTruthTypes);
  // Only a brain or a bundle: a plan copies the whole bundle folder, so a
  // stray run in some other folder must never copy that folder.
  if ((action === "plan" || action === "check") && !existsSync(path.join(bundleDir, "index.md"))) {
    io.error(`okf dream ${action}: ${target} is not a brain or an OKF bundle (no ${CONFIG_FILENAME}, no index.md) - pass --instance <brain>`);
    return 2;
  }
  if (action === "plan") {
    const bundle = await loadBundle(bundleDir);
    // v3.2.2: the plan labels each folder by when it settled, as of today
    // (this machine's date unless --today says otherwise).
    const today = flag(args, "today") ?? dateStampFor(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || new Date(`${today}T00:00:00Z`).toISOString().slice(0, 10) !== today) {
      io.error("okf dream plan: --today takes a date, yyyy-mm-dd");
      return 2;
    }
    const settle = settleDaysOf(instance?.config);
    if (settle.problem) io.error(`okf dream plan: ${settle.problem}`);
    const plan = dreamPlan(bundle, {
      ...(types ? { sourceOfTruthTypes: types } : {}),
      today,
      settleDays: settle.days,
      bundleDir: instance?.config.bundle ?? path.basename(bundleDir),
    });
    const out = flag(args, "baseline-out");
    if (out !== undefined && (!out || out.startsWith("-"))) {
      io.error("okf dream plan: --baseline-out takes a folder outside the brain");
      return 2;
    }
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
    const id = instance?.config.brain?.id ?? path.basename(root);
    const base = path.resolve(out ?? path.join(tmpdir(), `anima-mesh-dream-${id}-${stamp}`));
    if (insideOrAround(base, root)) {
      io.error(`okf dream plan: ${base} is the brain itself, a folder inside it or a folder around it - the baseline goes outside the brain`);
      return 2;
    }
    let dest = base;
    if (out !== undefined) {
      if (existsSync(dest) && readdirSync(dest).length) {
        io.error(`okf dream plan: ${dest} exists and is not empty - pick another --baseline-out`);
        return 2;
      }
      mkdirSync(dest, { recursive: true });
    } else {
      // The default claims a fresh folder (mkdir fails on an existing one), so
      // two plans in one minute, or two brains with one folder name, never
      // share a baseline.
      for (let n = 2; ; n++) {
        try {
          mkdirSync(dest);
          break;
        } catch (err) {
          if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
          dest = `${base}-${n}`;
        }
      }
    }
    cpSync(bundleDir, dest, { recursive: true });
    io.log(hasFlag(args, "json") ? JSON.stringify({ schema: "anima-mesh/dream-plan@1", ...plan, baseline: dest }, null, 2) : formatDreamPlan(plan, dest));
    return 0;
  }
  if (action === "check") {
    const base = await withBaseline("okf dream check", args, root, bundleDir, io, { required: true, defaultSince: "HEAD" });
    if (typeof base === "number") return base;
    try {
      const dreamer = flag(args, "dreamer");
      const result = dreamCheck(base.bundle, await loadBundle(bundleDir), { ...(types ? { sourceOfTruthTypes: types } : {}), ...(dreamer ? { dreamer } : {}) });
      io.log(hasFlag(args, "json") ? JSON.stringify({ schema: "anima-mesh/dream-check@1", ...result }, null, 2) : formatDreamCheck(result, base.shown));
      return result.ok ? 0 : 1;
    } finally {
      base.cleanup();
    }
  }
  io.error("okf dream: say `plan` or `check`, e.g. `okf dream plan --instance <brain>`");
  return 2;
}

/** Every file under a bundle: `.md` texts for migrate, other files as asset paths. */
function readBundleFiles(bundleDir: string): { files: Map<string, string>; assets: string[] } {
  const files = new Map<string, string>();
  const assets: string[] = [];
  const walk = (dir: string, rel: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith(".") || e.name === "node_modules") continue;
      const abs = path.join(dir, e.name);
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(abs, r);
      else if (e.isFile() && e.name.endsWith(".md")) files.set(r, readFileSync(abs, "utf8"));
      else if (e.isFile()) assets.push(r);
    }
  };
  walk(bundleDir, "");
  return { files, assets };
}

/**
 * `anima-mesh prompt <agent>` (v3.0.1): the exact prompt an agent would get,
 * for checking what agents see after a change (an upgrade, a focus edit)
 * without a real run. Offline by construction: the fake provider answers,
 * no credentials are loaded, network calls fail (sources say so honestly),
 * and every write lands in an in-memory overlay. The capability lines
 * describe the fake harness, not the agent's real one.
 */
async function cmdPrompt(args: string[], io: { log: (s: string) => void; error: (s: string) => void }): Promise<number> {
  const agentName = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--instance" && args[i - 1] !== "--section");
  if (!agentName) {
    io.error("prompt: agent name required");
    return 2;
  }
  const instanceRoot = path.resolve(flag(args, "instance") ?? ".");
  const store = new OverlayStore(new FsInstanceStore(instanceRoot));
  const provider = new FakeProvider(() => ({ text: "(prompt render - no model was called)" }));
  const offline = (async () => {
    throw new Error("offline: anima-mesh prompt makes no network calls");
  }) as typeof fetch;
  const realFetch = globalThis.fetch;
  globalThis.fetch = offline;
  try {
    await runAgentCore({
      store,
      agentName,
      provider,
      providerCtx: { env: {}, fetchImpl: offline },
      sourceFs: nodeSourceFs,
      openLocalBrain: localBrainOpener(instanceRoot),
      runId: "prompt-render",
    });
  } catch (err) {
    // A verifier may object to the fake answer; the prompt is what we came for.
    if (!provider.calls.length) throw err;
  } finally {
    globalThis.fetch = realFetch;
  }
  const prompt = provider.calls[0]?.prompt;
  if (!prompt) {
    io.error("prompt: the harness built no prompt");
    return 1;
  }
  const section = flag(args, "section");
  if (!section) {
    io.log(prompt);
    return 0;
  }
  const lines = prompt.split("\n");
  const start = lines.findIndex((l) => /^#{1,6}\s/.test(l) && l.toLowerCase().includes(section.toLowerCase()));
  if (start < 0) {
    io.error(`prompt: no heading containing "${section}"`);
    return 1;
  }
  const level = /^#+/.exec(lines[start]!)![0].length;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const m = /^(#+)\s/.exec(lines[i]!);
    if (m && m[1]!.length <= level) {
      end = i;
      break;
    }
  }
  io.log(lines.slice(start, end).join("\n").trimEnd());
  return 0;
}

async function cmdConnect(args: string[], io: { log: (s: string) => void; error: (s: string) => void }): Promise<number> {
  const positional = args.filter((a, i) => !a.startsWith("--") && args[i - 1]?.startsWith("--") !== true);
  if (positional[0] !== "google") {
    io.error("connect: the only connector is `google` (read-only Gmail + Calendar + Drive for the principal)");
    return 2;
  }
  const port = flag(args, "port");
  const result = await connectGoogle({
    instanceRoot: flag(args, "instance") ?? ".",
    port: port ? Number(port) : 0,
    openBrowser: !hasFlag(args, "no-open"),
    log: io.log,
  });
  io.log(`connected${result.account ? ` ${result.account}` : ""} - scopes: ${result.scopes.join(", ")}`);
  io.log(`GOOGLE_READ_REFRESH_TOKEN stored in ${result.envFile} (mode 600; value not shown). For the cloud tier, load it with wrangler secret put.`);
  return 0;
}

/** `{ sourceOfTruthTypes }` or `{ outwardTypes }` from the brain's config, when it is a list. */
function okfTypeOptions(okf: unknown, key: "sourceOfTruthTypes" | "outwardTypes"): Partial<Record<typeof key, string[]>> {
  const list = typeof okf === "object" && okf !== null ? typeList((okf as Record<string, unknown>)[key]) : null;
  return list ? { [key]: list } : {};
}

// Entry point when invoked as a binary (not imported by tests).
const invokedDirectly = process.argv[1] && /cli\.(ts|js)$/.test(process.argv[1]);
if (invokedDirectly) {
  // Exit only once stdout and stderr have drained: on a pipe their writes
  // are asynchronous, and process.exit() right after a large write (a
  // `--json` report) would cut it off. An empty write's callback runs after
  // everything queued before it.
  const exitAfterFlush = (code: number) => {
    let pending = 2;
    const done = () => {
      if (--pending === 0) process.exit(code);
    };
    process.stdout.write("", done);
    process.stderr.write("", done);
  };
  main(process.argv.slice(2)).then(exitAfterFlush, (err) => {
    console.error(err);
    exitAfterFlush(1);
  });
}

/**
 * `okf hook install|remove` (v3.1.0): the OKF edit check, a Claude Code hook
 * in the brain's `.claude/settings.local.json` that names this machine's node
 * and this engine checkout. Per machine by design; see src/okf/edit-hook.ts.
 */
async function cmdOkfHook(action: string | undefined, args: string[], io: { log: (s: string) => void; error: (s: string) => void }): Promise<number> {
  if (action !== "install" && action !== "remove") {
    io.error("okf hook: say `install` or `remove`, e.g. `okf hook install --instance <the brain>`");
    return 2;
  }
  const root = path.resolve(flag(args, "instance") || ".");
  if (!existsSync(path.join(root, CONFIG_FILENAME))) {
    io.error(`okf hook: no ${CONFIG_FILENAME} in ${root}: pass --instance <the brain's folder>`);
    return 2;
  }
  const settingsPath = path.join(root, ".claude", "settings.local.json");
  const before = existsSync(settingsPath) ? readFileSync(settingsPath, "utf8") : undefined;
  if (action === "remove") {
    if (before === undefined) {
      io.log(`no ${settingsPath}: nothing to remove`);
      return 0;
    }
    let result;
    try {
      result = withoutEditHook(before);
    } catch (err) {
      io.error(`okf hook: ${settingsPath} is not settings JSON Claude Code can read (${err instanceof Error ? err.message : String(err)}); nothing changed`);
      return 1;
    }
    if (result.removed === 0) {
      io.log(`no OKF edit check in ${settingsPath}: nothing to remove`);
      return 0;
    }
    writeFileAtomic(settingsPath, result.text);
    io.log(`removed the OKF edit check from ${settingsPath}`);
    return 0;
  }
  let command: string;
  let next: string;
  try {
    command = editHookCommand(ENGINE_DIR);
    next = withEditHook(before, command);
  } catch (err) {
    io.error(`okf hook: ${err instanceof Error ? err.message : String(err)}; nothing changed`);
    return 1;
  }
  if (hasFlag(args, "dry-run")) {
    io.log(`would write ${settingsPath}:\n${next}`);
    return 0;
  }
  writeFileAtomic(settingsPath, next);
  io.log(`installed the OKF edit check for this machine in ${settingsPath}`);
  io.log(`  after Claude Code's ${EDIT_HOOK_MATCHER.split("|").join(", ")} tools it runs: ${command}`);
  io.log("  it reports problems in the concept just edited to the session; Claude Code reloads settings files, so open sessions pick it up");
  if (existsSync(path.join(root, ".git"))) {
    const ignored = spawnSync("git", ["-C", root, "check-ignore", "-q", ".claude/settings.local.json"]);
    if (ignored.status === 1) io.log("  WARN: .claude/settings.local.json is not git-ignored here; add it to .gitignore (it names this machine's paths)");
  }
  const instance = loadInstance(root);
  const probe = path.join(instance.bundleDir, "index.md");
  if (existsSync(probe)) {
    const smoke = smokeTestEditHook(command, probe, root);
    if (!smoke.ran) io.log(`  smoke test: ${smoke.note}`);
    else if (smoke.status === 0) io.log(`  smoke test: OK (an edit of ${path.relative(root, probe).split(path.sep).join("/")} checked in ${smoke.ms} ms)`);
    else if (smoke.status === 2) io.log(`  smoke test: the hook ran and found problems in the root index:\n${smoke.stderr}`);
    else {
      io.error(`  smoke test FAILED (exit ${smoke.status ?? "none"}${smoke.note ? `, ${smoke.note}` : ""}):\n${smoke.stderr}`);
      return 1;
    }
  }
  return 0;
}

async function cmdDoctor(args: string[], io: { log: (s: string) => void }): Promise<number> {
  const result = await doctor(flag(args, "instance") ?? ".");
  io.log(formatDoctor(result));
  return result.ok ? 0 : 1;
}
