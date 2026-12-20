import { successors } from "../okf/facts.js";
import { DECLARED_READ_MAX_CHARS } from "../okf/limits.js";
import { ENGINE_VERSION } from "../version.js";
import { dreamPlan } from "../okf/dream.js";
import { settleDaysOf } from "../okf/dream-timing.js";
import { findAgent, agentsFromBundle, assertActivatable, effectiveCognition, type AgentConcept } from "../agents/concept.js";
import { loadGatedTypes, assertActionAllowed, GateViolation } from "../gates/gatekeeper.js";
import { parseScheduleRequest, mutateSchedule, scheduleFromBundle } from "./schedule.js";
import { applyDraftRequests, draftCapabilityLines } from "./drafts.js";
import { applyDefectReports } from "./defects.js";
import { continueRequestedReads, stripReadRequests, readRequestCapabilityLines } from "./read-requests.js";
import type { ProviderImage } from "../providers/types.js";
import { defectCapabilityLines } from "../defects/report-core.js";
import { loadFocus, focusContextSection, focusRecordsSection, briefFormatLines } from "./focus.js";
import { REFUSED_DRAFTS_HEADING } from "../channels/brief-core.js";
import { isLocalMode } from "../instance/local-mode.js";
import {
  resolveProvider,
  providerCapabilities,
  type AgentWorkerProvider,
  type ApiProviderContext,
  type ProviderCapabilities,
} from "../providers/index.js";
import type { InstanceStore } from "../instance/store.js";
import type { InstanceConfig } from "../instance/config-core.js";
import { sourceSections } from "../sources/registry.js";
import { OKF_VERSION, isReservedFile, trustDigest } from "../okf/trust.js";
import type { Bundle, Concept } from "../okf/bundle-core.js";
import type { SourceContext } from "../sources/types.js";
import type { LocalBrainOpener, SourceFs } from "../sources/types.js";
import {
  verifyConformanceBundle,
  verifyExpectedOutputsStore,
  verifyGateAssertionsStore,
  verifyLedgerCompletenessStore,
  allOk,
  type VerifierResult,
} from "./verifiers-core.js";

/**
 * One heartbeat run: wake → assemble context from the bundle → model
 * judgment via the provider chokepoint → harness writes the artifact →
 * deterministic verifiers. The agent's correctness is judged ONLY by what
 * changed in the instance (the one seam); its internals are not a surface.
 *
 * Deterministic code here is confined to D5's four jobs: trigger plumbing,
 * gate enforcement, ledger appends, and verifiers. Everything between
 * wake-up and gate is the model's judgment.
 *
 * Workers-safe core: all instance I/O goes through the InstanceStore seam;
 * the store is REQUIRED here. The filesystem-default convenience wrapper
 * (and Node provider registration) lives in run.ts.
 */
export interface RunCoreOptions {
  /** The storage seam — a local directory or a git host over HTTPS. */
  store: InstanceStore;
  agentName: string;
  /** Test seam: inject a provider (e.g. FakeProvider) instead of resolving the concept's harness. */
  provider?: AgentWorkerProvider;
  /**
   * Env/fetch context for API providers (Worker secrets in the cloud).
   * Defaults to the store's instance env (.env/.env.local on fs stores).
   */
  providerCtx?: ApiProviderContext;
  /**
   * Local-read capability for sources — injected by the Node wrappers
   * (run.ts / heartbeat.ts); Workers leave it unset so sources fall back to
   * their fetch-based access paths.
   */
  sourceFs?: SourceFs;
  msGraphToken?: SourceContext["msGraphToken"];
  /**
   * Node tier: opens linked brains' local checkouts for the 'brains'
   * source. Workers leave it unset - links are then read over their repos.
   */
  openLocalBrain?: LocalBrainOpener;
  /**
   * "per-run" (default): flush the store after verifiers — a no-op on fs.
   * "caller": the caller batches several runs into one flush (cloud beat).
   */
  flushPolicy?: "per-run" | "caller";
  /**
   * IANA timezone for the report datestamp. Default: the runtime's local
   * date. Workers run in UTC and MUST pass the instance timezone, or briefs
   * date-drift after 8 PM local (the 2026-07-06 datestamp lesson, ported).
   */
  timeZone?: string;
  runId?: string;
  now?: Date;
  onProgress?: (note: string) => void;
  /**
   * Lines from the triggering beat, appended to the prompt as their own
   * section (e.g. the cloud scheduler's "these DUE agents could not run on
   * this tier — surface it"). The hub's brief is the only surface the
   * principal reads; a scheduler fact that never reaches a prompt
   * effectively never happened.
   */
  beatNotes?: string[];
  /**
   * Honor a pending one-shot wake for this agent: remove it from
   * `ops/schedule.md` (ledgered `wake-consumed`) once the run is attempted.
   * The beat consumes its own wakes after the fact and leaves this off;
   * manual runs (`anima-mesh run`) turn it on. Without it, a wake for a
   * laptop-tier agent (which no cloud beat can honor) outlives the very
   * local run it asked for, and the hub nags "run it locally" forever.
   */
  consumeWake?: boolean;
}

/** yyyy-mm-dd of an instant — in an IANA timezone when given, else runtime-local. */
export function dateStampFor(now: Date, timeZone?: string): string {
  if (timeZone) {
    // en-CA formats as YYYY-MM-DD.
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  }
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

export interface RunReport {
  runId: string;
  agent: string;
  harness: string;
  model: string;
  startedAt: string;
  finishedAt: string;
  reportPath: string;
  verifierResults: VerifierResult[];
  ok: boolean;
  text: string;
  /** Normalized provider usage — spend observability for an always-on mesh. */
  tokens?: TokenCounts;
}

export interface TokenCounts {
  input?: number;
  output?: number;
}

/**
 * Providers return vendor-shaped usage (`prompt_tokens`/`completion_tokens`
 * or `input_tokens`/`output_tokens`); normalize to one shape or nothing.
 */
export function normalizeTokens(tokens: unknown): TokenCounts | undefined {
  if (!tokens || typeof tokens !== "object") return undefined;
  const t = tokens as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
  const input = num(t.input_tokens) ?? num(t.prompt_tokens);
  const output = num(t.output_tokens) ?? num(t.completion_tokens);
  return input === undefined && output === undefined ? undefined : { input, output };
}

const DECLARED_ACTIONS = ["run-started", "report-written", "run-completed"];

export async function runAgentCore(options: RunCoreOptions): Promise<RunReport> {
  const store = options.store;
  const config = await store.loadConfig();
  const bundle = await store.loadBundle();
  const agent = findAgent(bundle, options.agentName);
  const progress = options.onProgress ?? (() => {});

  // D11 dual gate — commercial capability never runs without permission.
  assertActivatable(agent, config);

  const gatedTypes = loadGatedTypes(bundle);
  const approvalRecords = new Map((await store.listApprovals()).map((r) => [r.id, r]));

  // The run's artifact category must be within the agent's ladder level —
  // checked in code before any model is invoked.
  assertActionAllowed({
    agent: agent.name,
    level: agent.level,
    category: "report",
    actionType: "report",
    gatedTypes,
    approvals: { get: (id) => approvalRecords.get(id) },
  });

  const runId = options.runId ?? crypto.randomUUID();
  const now = options.now ?? new Date();
  const startedAt = now.toISOString();
  // Injected clock ⇒ fully frozen timestamps (deterministic simulations);
  // real runs keep wall-clock precision per entry.
  const clock = options.now ? () => startedAt : () => new Date().toISOString();
  // Local date, not UTC: a daily brief stamped "tomorrow" confuses its reader.
  const dateStamp = dateStampFor(now, options.timeZone);

  await store.appendLedger({ ts: startedAt, runId, agent: agent.name, action: "run-started", type: "report" });

  // Consumed on ATTEMPT, same rule as the beat: a broken agent must not keep
  // a sticky wake alive. Recorded before the model runs so a provider failure
  // still leaves the schedule honest.
  if (options.consumeWake && scheduleFromBundle(bundle).wake.includes(agent.name)) {
    await mutateSchedule(store, config, (s) => ({ ...s, wake: s.wake.filter((n) => n !== agent.name) }));
    await store.appendLedger({
      ts: clock(),
      runId,
      agent: agent.name,
      action: "wake-consumed",
      type: "schedule",
      detail: { agents: [agent.name], via: "manual-run" },
    });
    progress(`run ${runId.slice(0, 8)}: pending wake consumed (manual run)`);
  }

  const providerCtx = options.providerCtx ?? { env: store.instanceEnv?.() ?? {} };
  // Provider FIRST, prompt second: what the harness can actually do is an
  // input to the prompt, not an afterthought. Assembling context before
  // knowing the runtime is how agents came to be told about tools they did
  // not have (issue #4). Resolving first also fails an unconfigured harness
  // before any live source fetch is spent.
  const cognition = effectiveCognition(agent, config);
  const provider = options.provider ?? resolveProvider(cognition.harness, providerCtx);
  provider.assertConfigured();
  const capabilities = providerCapabilities(provider);
  // Local mode: no search query leaves through the model vendor's tool.
  const webBudget = capabilities.webSearch && !isLocalMode(config) ? agent.web : 0;
  const sourceCtx = {
    env: providerCtx.env ?? {},
    fetchImpl: providerCtx.fetchImpl,
    msGraphToken: options.msGraphToken,
    log: progress,
    sourceFs: options.sourceFs,
    config,
    openLocalBrain: options.openLocalBrain,
    timeZone: options.timeZone,
    now,
  };
  const prompt = await buildPrompt(
    agent,
    store,
    config,
    dateStamp,
    { provider: provider.name, capabilities, webBudget, localMode: isLocalMode(config) },
    sourceCtx,
    options.beatNotes,
  );
  progress(`run ${runId.slice(0, 8)}: ${agent.name} via ${provider.name} (${cognition.model})`);

  // The bundle IS the agent's working world: relative reads in any harness
  // resolve against the knowledge layer, matching the prompt's paths.
  // Remote stores have no local dir; API providers ignore cwd entirely.
  const runOnce = (p: string, images: ProviderImage[] = []) =>
    provider.run({
      prompt: p,
      ...(images.length ? { images } : {}),
      cwd: store.bundleDir ?? (typeof process !== "undefined" ? process.cwd() : "/"),
      model: cognition.model,
      onProgress: progress,
      ...(webBudget > 0 ? { webSearchMaxUses: webBudget } : {}),
      ...(agent.effort ? { effort: agent.effort } : {}),
    });
  let result = await runOnce(prompt);
  // A capability the run asked for and did not get is operational evidence,
  // not a footnote — it belongs in the ledger next to the run that produced
  // the thinner report.
  if (result.degraded) {
    progress(`run ${runId.slice(0, 8)}: DEGRADED — ${result.degraded}`);
  }
  const runTokens = [normalizeTokens(result.tokens)];

  const reads = await continueRequestedReads({
    agent, store, config, sourceCtx, vision: capabilities.vision === true,
    prompt, result, runId, clock, progress, run: runOnce,
  });
  result = reads.result;
  runTokens.push(...reads.continuations.map((r) => normalizeTokens(r.tokens)));
  const finalText = stripReadRequests(result.text);

  // L1 contract: the harness, not the agent, writes the artifact.
  const reportName = `${dateStamp}-${agent.name}-${runId.slice(0, 8)}.md`;
  const reportFrontmatter = [
    "---",
    "type: report",
    `agent: ${agent.name}`,
    `runId: ${runId}`,
    `date: ${dateStamp}`,
    `harness: ${provider.name}`,
    `model: ${cognition.model}`,
    "---",
    "",
  ];
  const reportContent = [...reportFrontmatter, finalText, ""].join("\n");
  await store.writeReport(reportName, reportContent);
  await store.appendLedger({
    ts: clock(),
    runId,
    agent: agent.name,
    action: "report-written",
    type: "report",
    detail: { path: `${config.reports}/${reportName}` },
  });

  const finishedAt = clock();
  // A retrieval continuation is a second full model call — its spend belongs
  // to this run's total, not just the last call's.
  const tokens = runTokens.reduce<TokenCounts | undefined>((acc, t) => {
    if (!t) return acc;
    if (!acc) return { ...t };
    return { input: (acc.input ?? 0) + (t.input ?? 0), output: (acc.output ?? 0) + (t.output ?? 0) };
  }, undefined);
  await store.appendLedger({
    ts: finishedAt,
    runId,
    agent: agent.name,
    action: "run-completed",
    type: "report",
    ...(tokens ? { detail: { tokens } } : {}),
  });

  // A `schedule-request` block in the output is model judgment ASKING for a
  // schedule edit; whether it applies is decided here, in code, by the same
  // gate that governs every reversible action (level + whitelist). Model
  // proposes, deterministic code disposes. A denied request is ledgered and
  // stays visible in the report — never silently dropped, never a throw.
  const requestedWake = parseScheduleRequest(result.text);
  if (requestedWake && requestedWake.length > 0) {
    const roster = new Set(agentsFromBundle(bundle).map((a) => a.name));
    // Self-wakes are dropped: an agent that wakes itself daily is a loop.
    const valid = requestedWake.filter((n) => roster.has(n) && n !== agent.name);
    const dropped = requestedWake.filter((n) => !roster.has(n) || n === agent.name);
    try {
      assertActionAllowed({
        agent: agent.name,
        level: agent.level,
        category: "reversible",
        actionType: "schedule-update",
        gatedTypes,
        approvals: { get: (id) => approvalRecords.get(id) },
        whitelist: agent.whitelist,
      });
      if (valid.length > 0) {
        await mutateSchedule(store, config, (s) => ({ ...s, wake: [...new Set([...s.wake, ...valid])] }));
        await store.appendLedger({
          ts: clock(),
          runId,
          agent: agent.name,
          action: "schedule-updated",
          type: "schedule-update",
          detail: { wake: valid, ...(dropped.length > 0 ? { dropped } : {}) },
        });
        progress(`run ${runId.slice(0, 8)}: schedule-update applied — wake [${valid.join(", ")}]`);
      }
    } catch (err) {
      if (!(err instanceof GateViolation)) throw err;
      await store.appendLedger({
        ts: clock(),
        runId,
        agent: agent.name,
        action: "schedule-request-denied",
        type: "schedule-update",
        detail: { requested: requestedWake, reason: err.message },
      });
      progress(`run ${runId.slice(0, 8)}: schedule-request denied — ${err.message}`);
    }
  }

  // `draft-request` blocks: the same propose/dispose contract, generalized to
  // artifacts under the drafts dir (see drafts.ts for the jail + caps).
  const draftsRefused: Array<{ path: string; reason: string }> = [];
  await applyDraftRequests({
    store,
    config,
    agent,
    runId,
    gatedTypes,
    approvals: approvalRecords,
    clock,
    text: result.text,
    progress,
    refused: draftsRefused,
  });
  // The report was written before its drafts were applied. A draft the
  // agent says it wrote and the harness refused is said in that report, and
  // at its top: the next agent reads a report's first 4,000 characters, a
  // read-request its first 32,000, and a refused block can be longer than
  // both. The brief digest carries the same line to the principal.
  if (draftsRefused.length > 0) {
    await store.writeReport(
      reportName,
      [
        ...reportFrontmatter,
        REFUSED_DRAFTS_HEADING,
        "",
        "The harness did not write these drafts. Where this report says otherwise, this section is right:",
        "",
        ...draftsRefused.map((r) => `- ${r.path}: ${r.reason}`),
        "",
        finalText,
        "",
      ].join("\n"),
    );
  }

  // `defect-report` blocks: engine-feedback issues on the public engine repo
  // (see defects/report-core.ts for the leak guard + dedup).
  await applyDefectReports({
    store,
    config,
    agent,
    runId,
    gatedTypes,
    approvals: approvalRecords,
    clock,
    text: result.text,
    progress,
    env: providerCtx.env ?? {},
    fetchImpl: providerCtx.fetchImpl,
  });

  const verifierResults: VerifierResult[] = [
    verifyConformanceBundle(await store.loadBundle(), "animamesh"),
    await verifyExpectedOutputsStore(store, [reportName]),
    await verifyGateAssertionsStore(store, gatedTypes, runId),
    await verifyLedgerCompletenessStore(store, runId, DECLARED_ACTIONS),
  ];

  if ((options.flushPolicy ?? "per-run") === "per-run") {
    await store.flush(`beat(${agent.name}): run ${runId.slice(0, 8)}`);
  }

  return {
    runId,
    agent: agent.name,
    harness: provider.name,
    model: cognition.model,
    startedAt,
    finishedAt,
    reportPath: store.reportPath(reportName),
    verifierResults,
    ok: allOk(verifierResults),
    text: finalText,
    tokens,
  };
}

/**
 * Context assembly: the agent's job description plus the operational
 * concepts it wakes to (calendar, watch-list, index) inlined so L1 runs
 * need no tool access at all.
 */
async function buildPrompt(
  agent: AgentConcept,
  store: InstanceStore,
  config: InstanceConfig,
  dateStamp: string,
  runtime: { provider: string; capabilities: ProviderCapabilities; webBudget: number; localMode?: boolean },
  sourceCtx: SourceContext,
  beatNotes?: string[],
): Promise<string> {
  const sections: string[] = [];
  sections.push(
    `You are "${agent.title}" (${agent.name}), an agent in ${meshPhrase(config)}.`,
    `Today is ${dateStamp}. Autonomy level: ${agent.level} (${levelMeaning(agent.level)}).`,
    `Running engine: anima-mesh v${ENGINE_VERSION}. Configured engine pin: ${config.engine?.ref ?? "not declared by this instance"}.`,
    "",
    "## Your job",
    agent.job,
    "",
    ...capabilityLines(agent, runtime),
    "",
    "## Operating rules",
    "- Base every claim about stable facts on the bundle excerpts below — never on recall.",
    "- You produce a single markdown report. The harness writes it to disk; you cause no side effects.",
    "- If something needs the principal's decision or approval, say so explicitly in a `## Needs you` section.",
    "- If nothing needs attention, say so plainly — a short honest report beats an inflated one.",
    "- When you propose a bundle record or draft a deliverable, list what it was made from as `sources:`,",
    "  each typed `x-animamesh-role: intent` (the ask) | `evidence` | `prior` (an earlier version) | `guidance` (rules it must meet).",
  );
  // Only agents whose whitelist actually permits schedule-update are told
  // about it — offering a capability the gate would deny invites noise.
  if (agent.whitelist.includes("schedule-update")) {
    sections.push(
      "- You may schedule other agents to run at the NEXT heartbeat when follow-up work should not wait",
      "  for their own cadence. End your report with exactly this fenced block (agent names only):",
      "  ```schedule-request",
      "  wake: [agent-name, other-agent]",
      "  ```",
      "  The harness applies it through your whitelist gate and records it in the ledger. Woken agents",
      "  see the latest reports when they run — write the ask into your report so they know why.",
    );
  }
  if (agent.whitelist.includes("draft-write")) {
    sections.push(...draftCapabilityLines(config.drafts));
  }
  if (agent.whitelist.includes("defect-report")) {
    sections.push(...defectCapabilityLines(config.drafts));
  }
  // Ask-driven retrieval (v0.17.0): every agent may request specific files —
  // the inline heuristics can't know what THIS run is about; the model can.
  sections.push(...readRequestCapabilityLines(agent, { vision: runtime.capabilities.vision }));
  // Beat notes come from the deterministic scheduler, not the model — they
  // outrank recall the same way capability lines do.
  if (beatNotes && beatNotes.length > 0) {
    sections.push("", ...beatNotes);
  }
  // The hub's report is the brief: state the format delivery enforces.
  if (agent.name === (config.delivery?.deliverAgent ?? "chief-of-staff")) {
    sections.push(...briefFormatLines(await loadFocus(store, config)));
    if (dateStamp.endsWith("-01")) sections.push(...dreamReadyLines(await store.loadBundle(), config, dateStamp));
  }
  // Declared read sources (agent frontmatter opt-in) — live external context
  // inlined so L1 runs still need no tool access. Failures become honest
  // sections, never aborted runs.
  const external = agent.sources.length > 0 ? await sourceSections(agent.sources, sourceCtx) : [];
  return [
    sections.join("\n"),
    await bundleContext(store, config, sourceCtx.now, {
      focusRecords: agent.name === (config.delivery?.deliverAgent ?? "chief-of-staff"),
    }),
    await declaredReadsContext(store, config, agent),
    await instanceContext(store),
    ...external,
    "\n## Output\nReturn ONLY the markdown body of your report (no code fences around the whole thing).",
  ].join("\n");
}

/**
 * The capability contract, stated to the agent in its own prompt.
 *
 * This exists because of engine issue #4: research-watch's job said "budget
 * ~8 web fetches per heartbeat" while its cloud harness sent no tools at all.
 * The model had no way to distinguish "I have no web tool" from "the web tool
 * returned nothing", so two consecutive runs reported a *tool failure* that
 * had never been a tool — and unchecked subjects came within one sentence of
 * being read as unchanged.
 *
 * So: say what the runtime grants, say it AFTER the job description, and say
 * that it wins. A job description is written once; capabilities change with
 * every harness swap and override.
 */
export function capabilityLines(
  agent: AgentConcept,
  runtime: { provider: string; capabilities: ProviderCapabilities; webBudget: number; localMode?: boolean },
): string[] {
  const { capabilities: caps, provider } = runtime;
  const lines = [
    "## Your capabilities this run",
    `Harness: \`${provider}\`. These are the FACTS about what you can do right now, and they`,
    "override anything your job description implies. Never describe a check you could not run as",
    "a check that found nothing — an unrun check is a gap, and gaps get reported.",
    "",
  ];

  if (caps.fileReads) {
    lines.push(
      "- **File reads: YES.** Your working directory is the bundle root — paths like `ops/calendar.md`",
      "  and `facts/*.md` resolve directly, beyond the excerpts inlined below.",
    );
  } else {
    lines.push(
      "- **File reads: NO.** You have no filesystem access and cannot open paths. Everything you can",
      "  know about this instance is inlined below; a file you were not given is a file you cannot read.",
    );
  }

  if (runtime.webBudget > 0) {
    lines.push(
      `- **Web search: YES**, up to ${runtime.webBudget} searches this run. Spend them on the checks that`,
      "  most need live confirmation, and cite what you found. Unspent budget is not a virtue; an",
      "  unsupported claim is still an unsupported claim.",
    );
  } else if (agent.web > 0 && runtime.localMode) {
    lines.push(
      `- **Web search: NO, this brain runs in local mode**, so no search query leaves the machine, even`,
      `  though your concept asks for ${agent.web}. Work from the bundle; name any check that needs the web`,
      "  as a gap for the principal to run by hand.",
    );
  } else if (agent.web > 0) {
    // Declared but unavailable — the exact shape that silently failed before.
    lines.push(
      `- **Web search: NO — and your concept asks for ${agent.web}.** This harness (\`${provider}\`) cannot`,
      "  search the web, so no external check can run this cycle. Do NOT attempt fetches and do NOT",
      "  report the result as an empty or failed lookup: report plainly that the capability is absent,",
      "  name which checks went unrun, and continue with the work you CAN do from the context below.",
    );
  } else {
    lines.push(
      "- **Web search: NO.** You cannot browse, search, or fetch URLs. Anything you would need to look",
      "  up externally is out of reach this run — say so rather than reasoning from stale recall.",
    );
  }

  lines.push(
    "- **Other tools: NONE.** You run no commands and cause no side effects. Your only output is the",
    "  report body; the harness writes it.",
    agent.sources.length > 0
      ? `- **External context: the source sections below (${agent.sources.join(", ")})** — read them as this run's live listing, and nothing beyond them.`
      : "- **External context: none declared** beyond the bundle excerpts below.",
  );
  if (agent.reads.length > 0) {
    lines.push(
      `- **Declared reads: ${agent.reads.length} path(s)** from your concept's \`reads:\` frontmatter, inlined in the`,
      '  "Role-declared context" section below. Every declared path appears there — content, an EMPTY',
      "  marker, or a NOT AVAILABLE marker — never silently dropped.",
    );
  }
  return lines;
}

/**
 * How the opening line names the mesh. A brain that declares its identity
 * is named for what it models - a person's life is not a company; brains
 * without one keep the historical phrase.
 */
export function meshPhrase(config: InstanceConfig): string {
  const brain = config.brain;
  if (!brain) return "an AnimaMesh company-of-0 mesh";
  const label = brain.name ? ` - ${brain.name}` : "";
  switch (brain.kind) {
    case "person":
      return `an AnimaMesh personal brain (\`${brain.id}\`${label}): the working twin of one person's life`;
    case "team":
      return `an AnimaMesh team brain (\`${brain.id}\`${label})`;
    case "group":
      return `an AnimaMesh shared brain (\`${brain.id}\`${label})`;
    default:
      return `an AnimaMesh company-of-0 mesh (brain \`${brain.id}\`${label})`;
  }
}

export function levelMeaning(level: string): string {
  switch (level) {
    case "L1": return "report-only";
    case "L2": return "draft-for-approval";
    case "L3": return "whitelisted reversible actions";
    case "L4": return "external actions, each behind a human gate";
    default: return "unknown";
  }
}

const RECENT_EVENTS = 5;
const MAX_TRUST_LIST = 12;

/**
 * OKF trust signals as ambient context (v2.2.0; v0.3 rules since v3.0.0).
 * The frontmatter says which concepts are past `stale_after`, still `draft`,
 * `deprecated`, or carry a `status` outside the vocabulary (not stable);
 * derived here in code so an agent never has to notice it by luck. Advisory
 * only (SPEC §5.3) - nothing is hidden from the agent and no gate reads it.
 * Empty when the bundle records none of these signals.
 */
export function knowledgeTrustSection(bundle: Bundle, now: Date): string | null {
  const d = trustDigest(bundle, now);
  if (d.stale.length + d.drafts.length + d.deprecated.length + d.unknownStatus.length + d.verifiedBeforeChange.length === 0) return null;
  const label = (c: Concept) =>
    `${c.relPath}${typeof c.frontmatter.title === "string" ? ` (${c.frontmatter.title})` : ""}`;
  const list = (cs: Concept[]) => [
    ...cs.slice(0, MAX_TRUST_LIST).map((c) => `- ${label(c)}`),
    ...(cs.length > MAX_TRUST_LIST ? [`- ...and ${cs.length - MAX_TRUST_LIST} more`] : []),
  ];
  const lines = [
    `\n### Knowledge trust (derived from OKF v${OKF_VERSION} frontmatter, in code)`,
    `Across ${d.total} concept(s): ${d.tiers["human-reviewed"]} human-reviewed, ${d.tiers["machine-confirmed"]} machine-confirmed, ${d.tiers.unverified} unverified` +
      (d.verifiedBeforeChange.length ? ` (${d.verifiedBeforeChange.length} verified only before their last change, which no longer counts).` : "."),
  ];
  if (d.stale.length) lines.push("", "**Stale** - past `stale_after`; re-verify before relying on it, and say so when you cite it:", ...list(d.stale));
  if (d.drafts.length) lines.push("", "**Draft** - not yet reviewed; never state it as settled:", ...list(d.drafts));
  if (d.deprecated.length) {
    // v3.2: a deprecated concept whose knowledge lives on in a successor
    // (a replaced draft, a note a dream absorbed) is one collapsed line -
    // the reads already show the successor. Only the retired ones, with no
    // live successor, are listed (with a replacement that does not resolve).
    const absorbed = d.deprecated.filter((c) => (successors(bundle, c.relPath)?.live.length ?? 0) > 0);
    const retired = d.deprecated.filter((c) => !absorbed.includes(c));
    const dep = (c: Concept) => {
      const lost = successors(bundle, c.relPath)?.unresolved ?? [];
      return lost.length ? ` -> replaced by ${lost.join(", ")} (does not resolve)` : "";
    };
    lines.push(
      "",
      "**Deprecated** - kept for history and links; never cite it as current:",
      ...retired.slice(0, MAX_TRUST_LIST).map((c) => `- ${label(c)}${dep(c)}`),
      ...(retired.length > MAX_TRUST_LIST ? [`- ...and ${retired.length - MAX_TRUST_LIST} more`] : []),
      ...(absorbed.length ? [`- ${absorbed.length} absorbed or replaced; read the replacement`] : []),
    );
  }
  if (d.unknownStatus.length) {
    lines.push("", "**Unknown status** - `status` outside draft | stable | deprecated, so not current knowledge; check before relying on it:", ...list(d.unknownStatus));
  }
  return lines.join("\n");
}
const MAX_EVENT_CHARS = 3000;

/**
 * The hub's first beat of the month (v3.2.2): which topics are ready to
 * dream, so the principal can decide. Code lists them from dates and links
 * (`okf dream plan`'s labels); the hub words one line; the principal runs
 * the dream on their machine. Nothing when no topic is ready.
 */
export function dreamReadyLines(bundle: Bundle, config: InstanceConfig, dateStamp: string): string[] {
  const types = config.okf?.sourceOfTruthTypes;
  const plan = dreamPlan(bundle, {
    ...(types ? { sourceOfTruthTypes: types } : {}),
    today: dateStamp,
    settleDays: settleDaysOf(config).days,
    bundleDir: config.bundle.replace(/^\.\//, "").replace(/\/+$/, ""),
  });
  const ready = (plan.timing?.topics ?? []).filter((t) => t.age === "finished" || t.age === "old").sort((a, b) => b.words - a.words);
  if (!ready.length) return [];
  const n = (x: number) => x.toLocaleString("en-US");
  const shown = ready.slice(0, 8);
  return [
    "",
    "## Memory ready to dream (the first beat of the month)",
    `These topics' working notes settled at least ${plan.timing!.settleDays} days ago, and nothing in focus, nags, the watch list or the calendar keeps them open.`,
    "A dream folds each topic into one page at about half the words and keeps every fact and its lineage. It runs on the",
    "principal's machine with the dream skill, never in a beat.",
    ...shown.map((t) => `- ${t.folder}: ${t.notes} note(s), ${n(t.words)} words, settled ${t.settledOn}${t.age === "old" ? " (over a year ago)" : ""}`),
    ...(ready.length > shown.length ? [`- and ${ready.length - shown.length} more topic(s)`] : []),
    `In all: ${ready.length} topic(s), ${n(ready.reduce((s, t) => s + t.notes, 0))} note(s), ${n(ready.reduce((s, t) => s + t.words, 0))} words. Give it one line in your`,
    "brief's Also list (how many, and the biggest); the principal decides whether to dream them.",
  ];
}

/**
 * Chronological key for an event path: the 8 date digits of its filename
 * (2026-10-27-x.md and 20261027-x.md both give 20261027), then the path as
 * a tiebreak. Undated names sort first, so they never pose as the newest.
 */
export function eventSortKey(relPath: string): string {
  const name = relPath.replace(/^.*\//, "");
  const m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(name);
  return `${m ? `${m[1]}${m[2]}${m[3]}` : "00000000"} ${relPath}`;
}

export async function bundleContext(
  store: InstanceStore,
  config: InstanceConfig,
  now: Date = new Date(),
  options: { focusRecords?: boolean } = {},
): Promise<string> {
  // Tolerant reads — a missing ops file is context absence, not a crash.
  const parts: string[] = ["\n## Bundle context (source of truth excerpts)"];
  // ops/focus.md: the principal's priority dial, first, so everything after
  // it is read in its light (v2.3.5).
  const focus = await loadFocus(store, config);
  if (focus) {
    parts.push(focusContextSection(focus));
    // The hub (beats and directions) also gets the records the focus links
    // under Top of mind; spokes keep their own reads: and stay lean.
    if (options.focusRecords) {
      const records = await focusRecordsSection(store, config, focus);
      if (records) parts.push(records);
    }
  }
  // ops/nags.md: the persistent-reminder surface — principals opt in to being
  // bugged every heartbeat until an item is done. Inlined for EVERY agent.
  for (const rel of ["index.md", "ops/calendar.md", "ops/watch-list.md", "ops/nags.md"]) {
    const raw = await store.readOptional(`${config.bundle}/${rel}`);
    if (raw !== null) parts.push(`\n### ${rel}\n\n${raw}`);
  }
  // events/: the bundle's append-only "what changed" stream. Conventions route
  // every correction and settled fact through an event — but no harness surface
  // carried them, so on a no-tool harness a fresh event was invisible and
  // agents re-derived questions the principal had already settled. The newest
  // few are ambient context for every agent, every run. Year folders
  // (events/2026/...) are the layout default, and a stream may mix legacy
  // 2026-10-27- names with 20261027- names, so order by the date in the
  // filename, never by raw path; index.md/log.md are navigation, not events.
  const events = (await store.listFiles(`${config.bundle}/events`))
    .filter((name) => !isReservedFile(name))
    .sort((a, b) => eventSortKey(a).localeCompare(eventSortKey(b)));
  if (events.length > 0) {
    const recent = events.slice(-RECENT_EVENTS).reverse();
    parts.push(
      `\n### Recent events (${recent.length} of ${events.length}, newest first — the full stream stays in events/)`,
      "Treat these as settled: an event supersedes older reports, watch items, and your own recall.",
    );
    for (const name of recent) {
      const raw = (await store.readOptional(`${config.bundle}/events/${name}`)) ?? "";
      const clipped =
        raw.length > MAX_EVENT_CHARS ? raw.slice(0, MAX_EVENT_CHARS) + "\n…(truncated by the harness)" : raw;
      parts.push(`\n#### events/${name}\n\n${raw.trim() ? clipped : "(file exists and is EMPTY)"}`);
    }
  }
  const trust = knowledgeTrustSection(await store.loadBundle(), now);
  if (trust) parts.push(trust);
  return parts.join("\n");
}

const MAX_READ_CHARS = DECLARED_READ_MAX_CHARS;
const MAX_DIR_FILES = 20;

/**
 * Role-declared required reading (issue #5). An agent's job prose used to
 * name paths as "read these every run" — and on a no-tool harness the
 * assembled context simply lacked them: no placeholder, no signal,
 * indistinguishable from the paths not existing. The chief-of-staff only
 * caught it by diffing its own role text against what it was given.
 *
 * The contract now: every path in frontmatter `reads:` produces a section
 * below — content, an explicit EMPTY marker, or an explicit NOT-AVAILABLE
 * marker. "Nothing to report" and "wasn't given the data" are different
 * facts, and the prompt keeps them distinguishable. Paths resolve
 * bundle-relative first (the job prose speaks bundle paths), then
 * instance-root-relative (drafts live beside the bundle, not in it).
 *
 * A folder read shows at most MAX_DIR_FILES files, in path order, and names
 * the rest. A file or subfolder with its own `reads:` entry is read under
 * that entry only (issue #19): the folder above neither spends a slot on it
 * nor lists it as left out. So what is cut is the concept's to set: a
 * subfolder a role cannot work without gets an entry and with it
 * MAX_DIR_FILES slots of its own, while the rest of the folder shares the
 * folder's.
 */
export async function declaredReadsContext(
  store: InstanceStore,
  config: InstanceConfig,
  agent: AgentConcept,
): Promise<string> {
  if (agent.reads.length === 0) return "";
  const parts: string[] = [
    "\n## Role-declared context (your `reads:` paths, inlined by the harness)",
    "Every path your concept declares appears below — as content, an explicit EMPTY marker, or an",
    "explicit NOT AVAILABLE marker. A path marked NOT AVAILABLE was not given to you this run:",
    'treat it as a data gap and say so; never let it read as "nothing to report".',
  ];
  // A draft shown cut short says so with its size, and that it cannot be
  // replaced this way: the write guard in drafts.ts refuses it (#23, #26).
  const draftsPrefix = `${config.drafts.replace(/^\.\//, "").replace(/\/+$/, "")}/`;
  const clip = (raw: string, instancePath = ""): string => {
    if (raw.length <= MAX_READ_CHARS) return raw;
    const note = instancePath.startsWith(draftsPrefix)
      ? `…(truncated by the harness: the first ${MAX_READ_CHARS} of ${raw.length} characters are shown. A draft-request that replaces ` +
        "this file is refused, because it would drop the part past this cut. Continue in a new file.)"
      : "…(truncated by the harness)";
    return `${raw.slice(0, MAX_READ_CHARS)}\n${note}`;
  };
  // v3.2: reads skip notes a dream absorbed (deprecated with a live
  // successor) and show the successor instead, so compaction really shrinks
  // what agents read. Bundle paths only: instance-root reads are never
  // skipped. Explicit read-requests stay literal.
  const bundle = await store.loadBundle();
  const liveSuccessors = (bundleRel: string): string[] => successors(bundle, bundleRel)?.live ?? [];
  const bundlePrefix = `${config.bundle}/`;

  // What each declaration names, worked out before anything is shown, so a
  // folder knows which of its files have an entry of their own.
  type Target =
    | { kind: "invalid" | "missing" }
    | { kind: "file"; path: string; raw: string }
    | { kind: "dir"; path: string; listed: string[] };
  const targets: Target[] = [];
  for (const decl of agent.reads) {
    // Same jail as every declared surface: instance-relative, no escapes.
    if (decl.startsWith("/") || decl.split("/").includes("..")) {
      targets.push({ kind: "invalid" });
      continue;
    }
    const rel = decl.replace(/\/+$/, "");
    const candidates = [`${config.bundle}/${rel}`, rel];
    let target: Target = { kind: "missing" };
    for (const candidate of candidates) {
      const raw = await store.readOptional(candidate);
      if (raw === null) continue;
      target = { kind: "file", path: candidate, raw };
      break;
    }
    if (target.kind === "missing") {
      for (const candidate of candidates) {
        // index.md/log.md are navigation, not records: a directory read spends
        // its bounded slots on the records themselves.
        const listed = (await store.listFiles(candidate)).filter((name) => !isReservedFile(name));
        if (listed.length === 0) continue;
        target = { kind: "dir", path: candidate, listed };
        break;
      }
    }
    targets.push(target);
  }
  /** The files of folder `self` that another declaration reads: a file entry, or a folder entry below this one. */
  const ownEntries = (self: number): { names: Set<string>; labels: string[] } => {
    const dir = targets[self] as { kind: "dir"; path: string; listed: string[] };
    const names = new Set<string>();
    const labels: string[] = [];
    targets.forEach((other, j) => {
      if (j === self || (other.kind !== "file" && other.kind !== "dir") || !other.path.startsWith(`${dir.path}/`)) return;
      const sub = other.path.slice(dir.path.length + 1);
      const mine = other.kind === "file" ? dir.listed.filter((name) => name === sub) : dir.listed.filter((name) => name.startsWith(`${sub}/`));
      const fresh = mine.filter((name) => !names.has(name));
      if (!fresh.length) return;
      for (const name of fresh) names.add(name);
      labels.push(other.kind === "file" ? sub : `${sub}/ (${fresh.length})`);
    });
    return { names, labels };
  };

  for (const [index, decl] of agent.reads.entries()) {
    const target = targets[index]!;
    if (target.kind === "invalid") {
      parts.push(`\n### ${decl} — INVALID PATH (absolute or escaping the instance); not read`);
      continue;
    }

    let resolved = false;
    if (target.kind === "file") {
      const { path: candidate, raw } = target;
      const live = candidate.startsWith(bundlePrefix) ? liveSuccessors(candidate.slice(bundlePrefix.length)) : [];
      if (live.length) {
        parts.push(`\n### ${decl} (absorbed into ${live.join(", ")}; showing ${live.length === 1 ? live[0] : "them"})`);
        for (const s of live) {
          const text = (await store.readOptional(`${bundlePrefix}${s}`)) ?? "";
          parts.push(`${live.length === 1 ? "" : `\n#### ${s}\n`}\n${text.trim() ? clip(text) : "(file exists and is EMPTY)"}`);
        }
      } else {
        parts.push(`\n### ${decl}\n\n${raw.trim() ? clip(raw, candidate) : "(file exists and is EMPTY)"}`);
      }
      resolved = true;
    }

    if (target.kind === "dir") {
      const { path: candidate, listed } = target;
      // Issue #19: a file or subfolder with its own entry is read there. It
      // takes no slot here and is never named as left out.
      const own = ownEntries(index);
      // v3.2: absorbed notes leave the list before the cap; their live
      // successors join it (when not already there), within the same cap.
      const inBundle = candidate.startsWith(bundlePrefix);
      const dirRel = candidate.slice(bundlePrefix.length);
      const skipped: string[] = [];
      const extra: string[] = [];
      const names = listed.filter((name) => {
        if (own.names.has(name)) return false;
        const live = inBundle ? liveSuccessors(`${dirRel}/${name}`) : [];
        if (!live.length) return true;
        skipped.push(name);
        for (const s of live) if (!extra.includes(s)) extra.push(s);
        return false;
      });
      const listedPaths = new Set(listed.map((name) => `${dirRel}/${name}`));
      const successorsShown = extra.filter((s) => !listedPaths.has(s));
      const shown = names.slice(0, MAX_DIR_FILES);
      const room = MAX_DIR_FILES - shown.length;
      parts.push(`\n### ${decl} (directory — ${listed.length} file(s)${own.names.size ? `; ${own.names.size} under their own \`reads:\` entry` : ""})`);
      if (own.names.size) {
        parts.push(`\n(${own.names.size} file(s) have their own \`reads:\` entry and are shown or named there, not here: ${own.labels.join(", ")})`);
      }
      for (const name of shown) {
        const raw = (await store.readOptional(`${candidate}/${name}`)) ?? "";
        parts.push(`\n#### ${decl.replace(/\/+$/, "")}/${name}\n\n${raw.trim() ? clip(raw, `${candidate}/${name}`) : "(file exists and is EMPTY)"}`);
      }
      for (const s of successorsShown.slice(0, room)) {
        const raw = (await store.readOptional(`${bundlePrefix}${s}`)) ?? "";
        parts.push(`\n#### ${s} (where notes absorbed from ${decl} live now)\n\n${raw.trim() ? clip(raw) : "(file exists and is EMPTY)"}`);
      }
      if (skipped.length) {
        parts.push(`\n(${skipped.length} absorbed note(s) skipped - their successor is shown instead: ${skipped.join(", ")})`);
      }
      if (successorsShown.length > room) {
        parts.push(`\n(${successorsShown.length - room} successor page(s) NOT inlined: ${successorsShown.slice(room).join(", ")})`);
      }
      if (names.length > shown.length) {
        // No silent caps: what was dropped is named, so the agent knows the
        // directory is larger than what it was shown.
        parts.push(`\n(${names.length - shown.length} more file(s) NOT inlined: ${names.slice(MAX_DIR_FILES).join(", ")})`);
        if (candidate.startsWith(`${config.bundle}/`)) {
          const prefix = candidate.slice(config.bundle.length + 1);
          const omitted = names.slice(MAX_DIR_FILES, MAX_DIR_FILES + 4).map((name) => `${prefix}/${name}`);
          parts.push(`\nOmitted bundle files remain readable through the harness (even without native file tools). To prioritize these files, end with:\n\`\`\`read-request\nbundle: ${JSON.stringify(omitted)}\n\`\`\`\nOne round, up to four files within the shared read budget; state any remaining coverage gaps.`);
        }
        // How to change what is cut: the first file left out, or its subfolder, as an entry of its own.
        const first = names[MAX_DIR_FILES]!;
        const example = `${decl.replace(/\/+$/, "")}/${first.includes("/") ? first.slice(0, first.indexOf("/") + 1) : first}`;
        parts.push(
          `\nA folder read shows ${MAX_DIR_FILES} files in path order. A file or subfolder with its own entry in the concept's \`reads:\` ` +
            `(for example \`${example}\`) is read under that entry, a folder with ${MAX_DIR_FILES} slots of its own, and takes none here. ` +
            "`reads:` is the principal's to change: if your role needs these files on every run, say which entry would close the gap.",
        );
      }
      resolved = true;
    }
    if (!resolved) {
      parts.push(`\n### ${decl} — DECLARED IN YOUR ROLE BUT NOT AVAILABLE THIS RUN (missing, empty directory, or unreadable)`);
    }
  }
  return parts.join("\n");
}

const MAX_REPORT_CHARS = 4000;
const LATEST_REPORTS = 3;

/**
 * Operational context beyond the bundle: the freshest spoke reports and any
 * pending approvals — what a coordinating hub (and any spoke) should see.
 * Read-only context; still L1-safe.
 */
export async function instanceContext(store: InstanceStore): Promise<string> {
  const parts: string[] = [];
  const files = (await store.listReports()).slice(-LATEST_REPORTS);
  if (files.length > 0) {
    parts.push("\n## Latest reports from the mesh");
    for (const f of files) {
      try {
        const raw = await store.readReport(f);
        const clipped = raw.length > MAX_REPORT_CHARS
          ? raw.slice(0, MAX_REPORT_CHARS) + `\n…(preview truncated: ${raw.length} characters total; request the report with a read-request block: reports: [${f}])`
          : raw;
        parts.push(`\n### reports/${f}\n\n${clipped}`);
      } catch {
        /* report listed but unreadable — treat as absent */
      }
    }
  }
  const pending = await store.listApprovals("pending");
  if (pending.length > 0) {
    parts.push("\n## Pending approvals (awaiting the principal)");
    for (const p of pending) parts.push(`- ${p.id}: ${p.actionType} — ${p.summary} (requested by ${p.requestedBy})`);
  }
  return parts.join("\n");
}
