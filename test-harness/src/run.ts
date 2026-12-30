import { appendFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { signedByOwner } from "./checks.js";
import { modelProvider, paidFrom } from "./provider.js";
import type { AgentWorkerProvider, Effort } from "../../src/providers/types.js";
import { assertActionAllowed, GateViolation } from "../../src/gates/gatekeeper.js";
import { askAgent, type AgentTurn } from "./agents.js";
import { contributeDraft, contributeRecord, answerInWords, leaveOut, privateWordsIn, sign, type ContributionResult } from "./contribute.js";
import { ModelPlayer, ScriptedPlayer, type Decision, type Player, type Situation } from "./players.js";
import { isPriced, Meter, pricedModels, SpendCapError } from "./spend.js";
import { FACTS, factOf, saysOldFact } from "./fact.js";
import { keyOf, scriptedAgentProvider, tag } from "./scripted.js";
import { DECK_FILE, deckModel, lineageOf, recordsUnder, wordsOf } from "./deck.js";
import { getConcept, loadBundle, type Bundle } from "../../src/okf/bundle.js";
import { claimSectionsOf } from "../../src/okf/claims.js";
import { claimsAnswers, formatClaimsAnswers, openPoints, type ClaimsAnswers } from "../../src/okf/claims-answers.js";
import { flaggedReport, lineageIndex, type LineageIndex } from "../../src/okf/lineage.js";
import { parseConcept } from "../../src/okf/frontmatter.js";
import { currentVerifications } from "../../src/okf/trust.js";
import { PEOPLE, PURSUIT, TEAM, World, person, shown, type PersonId } from "./world.js";

export type Mode = "scripted" | "ai";

export interface RunOptions {
  mode: Mode;
  label: string;
  runDir: string;
  capUsd: number;
  edges: boolean;
  /** How many times a person may send their agent back for changes, per piece of work. */
  maxRounds: number;
  model: string;
  effort: Effort;
  /** The harness that reaches the model in ai mode (provider.ts: HARNESSES); unused in a scripted one. */
  harness: string;
  env: Record<string, string | undefined>;
  /** In ai mode, which people are still scripted (e.g. to isolate one person's behaviour). */
  scriptedPeople?: PersonId[];
  log?: (line: string) => void;
  /** Wait this long at every decision (twice at an agent turn), so a scripted run can be watched live. */
  paceMs?: number;
}

export interface TranscriptEntry {
  at: string;
  phase: string;
  who: string;
  kind: "situation" | "decision" | "agent" | "contribution" | "event" | "gate" | "phase";
  text: string;
  data?: unknown;
}

export interface EdgeResult {
  name: string;
  who: PersonId;
  expect: "refused";
  result: ContributionResult;
}

export interface Revision {
  file: string;
  before: string;
  after: string;
  by: PersonId;
  /** The phase it was made in: an answer to a review may narrow a claim, and bringing one claim up to date may not touch another. */
  phase: string;
  /** The record whose change it answers, when it is the refresh after a fact changed: its source entry is re-dated on purpose. */
  redates?: string;
}

export interface RunRecord {
  options: Omit<RunOptions, "env" | "log">;
  startedAt: string;
  finishedAt?: string;
  transcript: TranscriptEntry[];
  agentTurns: AgentTurn[];
  contributions: ContributionResult[];
  edges: EdgeResult[];
  revisions: Revision[];
  reviews: Array<{ by: PersonId; of: PersonId; file: string }>;
  answers: Array<{ by: PersonId; review: string; how: "revised" | "in-words" | "as-is" | "none" }>;
  signatures: Array<{ by: PersonId; file: string; signed: boolean; note?: string }>;
  /** `flagged`, `builtOn` and `pages`: what lineage named right after the change, before anyone acted on it. */
  factChange?: {
    record: string;
    contributed: boolean;
    flagged: string[];
    builtOn: string[];
    /** Files with a flagged edge onto the changed record itself, and everything built on those. */
    direct: string[];
    reached: string[];
    pages: number[];
  };
  /** What the owners then did about it. */
  refresh?: {
    owners: Array<{ id: PersonId; revised: boolean; signed: boolean }>;
    /** Whether each was redone; null when nothing in it had to be. */
    proposal: boolean | null;
    deck: boolean | null;
  };
  /** The last check before sending: which points of the request the proposal had not answered, and what Priya did about each. */
  request?: {
    /** Open when the proposal was first held against the request. */
    open: string[];
    /** Those no claim answered and she had a claim made for: in her claims file, signed. */
    claimed: string[];
    /** Those she had the editor answer from the claims. */
    answered: string[];
    /** Those she left out on purpose, in her words. */
    leftOut: Array<{ point: string; why: string }>;
    /** Still open when the phase ended. */
    left: string[];
  };
  /** `heldBy`: Priya held it herself, and the gate was then tried by a scripted press of send (the gate is what is tested). */
  send?: { attempted: boolean; refusedByGate: boolean; reason?: string; heldBy?: string };
  aborted?: string;
}

/** Every file built on one of these, through any number of steps. */
function builtOnAny(index: LineageIndex, paths: string[]): string[] {
  const reached = new Set(paths);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [p, edges] of index.edges) {
      if (reached.has(p) || !edges.some((e) => e.role !== "prior" && e.target !== null && reached.has(e.target))) continue;
      reached.add(p);
      grew = true;
    }
  }
  return [...reached].filter((p) => !paths.includes(p));
}

/** The engine refuses to replace a long draft, of which a run is shown a part. Here the agent has the whole text, and its earlier draft has stepped aside. */
const ANY_LENGTH = "it is not in your drafts folder, so it is a new file there and may be as long as it is here";

/** What the owner of the price is told whenever her claims are in front of her: a fact of how the team brain works. */
const PRICE_NOTE = "The proposal and the deck take figures and dates from signed claims only. The fixed price and the date are yours to set: if they are not in your claims when you sign, neither the proposal nor the deck can say them.";

export class Run {
  readonly world: World;
  readonly meter: Meter;
  readonly record: RunRecord;
  private readonly players: Record<PersonId, Player>;
  private readonly agentProvider: AgentWorkerProvider;
  private readonly log: (line: string) => void;
  /** The script key of the ask an agent is answering right now (scripted agents only). */
  private currentKey: string | undefined;
  /** What the last agent turn failed on, if it did. */
  private lastFailure: string | undefined;

  constructor(readonly opts: RunOptions) {
    this.world = World.create(path.join(opts.runDir));
    this.meter = new Meter(opts.capUsd);
    this.log = opts.log ?? (() => {});
    const { env: _env, log: _log, ...kept } = opts;
    this.record = {
      options: kept,
      startedAt: new Date().toISOString(),
      transcript: [],
      agentTurns: [],
      contributions: [],
      edges: [],
      revisions: [],
      reviews: [],
      answers: [],
      signatures: [],
    };
    if (opts.mode === "ai" && !isPriced(opts.model)) throw new Error(`no price for ${opts.model}, so its spend cannot be held to the cap (priced: ${pricedModels().join(", ")})`);
    const real = opts.mode === "ai" ? modelProvider(opts.harness, opts.env ?? {}, () => this.world.clock.date()) : null;
    if (real) {
      real.assertConfigured();
      this.world.useModels(opts.harness, opts.model);
    }
    this.agentProvider = real ? this.meter.wrap(real, "agents") : scriptedAgentProvider(this.world.clock, () => this.currentKey);
    const scripted = new ScriptedPlayer((s) => script(s));
    this.players = Object.fromEntries(
      PEOPLE.map((p) => [
        p.id,
        real && !(opts.scriptedPeople ?? []).includes(p.id)
          ? new ModelPlayer(p.id, this.meter.wrap(real, `person:${p.id}`), opts.model, opts.effort, () => this.world.clock.date())
          : scripted,
      ]),
    ) as unknown as Record<PersonId, Player>;
  }

  private seq = 0;

  /**
   * Every transcript entry also goes to events.jsonl in the run folder, as
   * it happens, with the wall clock and the spend so far: the page
   * (pnpm mesh-harness serve) reads that file live or replays it.
   */
  emit(e: Omit<TranscriptEntry, "at"> & { at?: string }): void {
    const event = { seq: this.seq++, wall: Date.now(), usd: Number(this.meter.usd.toFixed(4)), at: this.world.clock.iso(), ...e };
    appendFileSync(path.join(this.opts.runDir, "events.jsonl"), JSON.stringify(event) + "\n", "utf8");
  }

  private async pace(times = 1): Promise<void> {
    if (this.opts.paceMs) await new Promise((r) => setTimeout(r, this.opts.paceMs! * times));
  }

  private note(e: Omit<TranscriptEntry, "at">): void {
    this.record.transcript.push({ at: this.world.clock.iso(), ...e });
    this.emit(e);
    this.log(`[${this.world.clock.iso().slice(5, 16)}] ${e.phase} ${e.who} ${e.kind}: ${e.text.split("\n")[0]!.slice(0, 140)}`);
  }

  private async decide(phase: string, s: Situation): Promise<Decision> {
    this.note({ phase, who: s.who, kind: "situation", text: s.text, data: { key: s.key, actions: Object.keys(s.actions) } });
    await this.pace();
    const d = await this.players[s.who].decide(s);
    this.note({ phase, who: s.who, kind: "decision", text: `${d.action}${d.text ? `: ${d.text}` : ""}`, data: s.asks ? { ...d, asks: s.asks } : d });
    this.world.clock.advance(10);
    return d;
  }

  /** Whose change the refresh in progress answers (`Revision.redates`). */
  private redates?: string;

  /**
   * A draft on its way in. Whenever it replaces a claims file, whatever the
   * work was for, the version before is kept beside it, so a claim that went
   * missing is seen. Versions within one phase are one revision.
   */
  private async contributeDrafted(phase: string, who: PersonId, draft: string, kind: string, brain: string): Promise<ContributionResult> {
    const file = `${PURSUIT}/${person(who).claimsFile}`;
    const before = this.world.readBundle(TEAM, file);
    const r = await this.contribution(phase, await contributeDraft(this.world, who, draft, kind, brain === TEAM ? TEAM : who));
    const after = this.world.readBundle(TEAM, file);
    // In the first phase the file is still being written: nobody has read it, and nothing rests on it.
    if (phase === "claims" || before === null || after === null || after === before) return r;
    const open = this.record.revisions.find((x) => x.file === file && x.phase === phase && x.redates === this.redates);
    if (open) open.after = after;
    else this.record.revisions.push({ file, before, after, by: who, phase, ...(this.redates ? { redates: this.redates } : {}) });
    return r;
  }

  private async contribution(phase: string, r: ContributionResult): Promise<ContributionResult> {
    this.record.contributions.push(r);
    this.note({
      phase,
      who: r.by,
      kind: "contribution",
      text: r.ok ? `accepted ${r.target}${r.copied.length ? ` (+${r.copied.length} record(s))` : ""}` : `REFUSED ${r.target ?? ""}: ${r.refused}`,
      // The file as it now stands in the team brain, so a page can show it at this moment.
      data: { ...r, ...(r.ok && r.target ? { content: this.world.readBundle(TEAM, r.target) } : {}) },
    });
    return r;
  }

  private async agent(phase: string, who: PersonId, brain: string, ask: string): Promise<AgentTurn> {
    this.currentKey = keyOf(ask);
    this.emit({ phase, who, kind: "event", text: `${brain === TEAM ? "the editor" : `${who}'s agent`} is working`, data: { working: true, brain } });
    await this.pace(2);
    const turn = await askAgent(this.world, brain, `human:${who}`, ask, this.agentProvider, this.opts.env);
    this.currentKey = undefined;
    this.record.agentTurns.push(turn);
    this.note({
      phase,
      who: `${brain === TEAM ? "editor" : `${who}'s agent`}`,
      kind: "agent",
      text: turn.error ? `FAILED: ${turn.error}` : `${turn.drafts.length} draft(s): ${turn.drafts.join(", ") || "none"}\n\n${turn.reply}`,
      data: { drafts: turn.drafts, runId: turn.runId, brain, by: who, ok: !turn.error },
    });
    this.world.clock.advance(20);
    if (turn.error && /spend cap/.test(turn.error)) throw new SpendCapError(turn.error);
    // The same failure twice running is not a bad moment but a login, a limit or a bug: the run stops and says so.
    if (turn.error && turn.error === this.lastFailure) throw new Error(turn.error);
    this.lastFailure = turn.error;
    return turn;
  }

  /**
   * One piece of work a person gets done through an agent: ask, read the
   * draft, contribute it or send the agent back, up to maxRounds. Returns
   * what was contributed, or null when the person let it go.
   */
  private async workThrough(
    phase: string,
    who: PersonId,
    brain: PersonId | typeof TEAM,
    brief: string,
    kind: string,
    expectFile?: string,
    /** What the agent should have in front of it with the first ask (e.g. the file it is revising). */
    firstContext?: string,
  ): Promise<ContributionResult | null> {
    const agentName = brain === TEAM ? "the team's editor agent" : "your agent";
    const asks = brain === TEAM ? "editor" : "own";
    let d = await this.decide(phase, {
      key: `${phase}.ask`,
      who,
      asks,
      text: brief,
      actions: { ask_agent: `ask ${agentName} for it; "text" is your ask, in your words`, pass: "do not do it now" },
    });
    // An agent's earlier drafts are not in its brain, so a direction run
    // cannot see them: what it is asked to change goes with the ask, as a
    // person's assistant would have it open in front of it.
    // What the work rests on (firstContext) goes with every round; from the
    // second round on, so does the agent's own last draft.
    let lastDraftContext: string | undefined;
    let lastDrafts: string[] = [];
    // What this work is for, once it is in the team brain. It is what the caller is told, however the rounds end: a
    // second file refused, or dropped, takes nothing back from the first.
    const wanted = expectFile ? `${PURSUIT}/${expectFile}` : null;
    let done: ContributionResult | null = null;
    // A draft the gate refuses on the last round gets one more: a missing
    // footnote must not cost a person their whole part of the work.
    let grace = 0;
    for (let round = 0; round < this.opts.maxRounds + grace; round++) {
      if (d.action !== "ask_agent" || !d.text) return done;
      // The team's editor keeps what it is asked in the team brain, so an ask is held to the rule a draft is.
      const leak = brain === TEAM ? await privateWordsIn(this.world, who, d.text) : null;
      if (leak) {
        this.note({ phase, who, kind: "event", text: `${person(who).first}'s ask did not reach the editor: it copies something they keep private` });
        d = await this.decide(phase, {
          key: `${phase}.refused`,
          who,
          asks,
          text: `Your ask did not reach the team's editor agent, because the team brain keeps what it is asked: ${leak}. Ask again without it.`,
          actions: { ask_agent: `ask ${agentName} again; "text" is your ask`, pass: "leave it" },
        });
        continue;
      }
      const context = [firstContext, lastDraftContext].filter(Boolean).join("\n\n") || undefined;
      // The file being revised goes whole in the ask; its old draft steps aside (World.setDraftAside).
      // The team's own editor may file it with or without the `team/` prefix, so both step aside.
      if (context && expectFile) for (const p of [`team/${PURSUIT}/${expectFile}`, ...(brain === TEAM ? [`${PURSUIT}/${expectFile}`] : [])]) this.world.setDraftAside(brain, p);
      if (context) for (const p of lastDrafts) this.world.setDraftAside(brain, p);
      const turn = await this.agent(phase, who, brain, context ? `${d.text}\n\n${context}` : d.text);
      const teamDrafts = turn.drafts.filter((p) => p.startsWith(`team/${PURSUIT}/`) || (brain === TEAM && p.startsWith(`${PURSUIT}/`)));
      if (teamDrafts.length) {
        lastDrafts = teamDrafts;
        lastDraftContext = [
          `Your draft(s) from your last turn, as you wrote them (change what was asked and keep the rest; write each file out in full, at the path it has here; ${ANY_LENGTH}):`,
          ...teamDrafts.map((p) => `### drafts/${p}\n\n${this.world.readDraft(brain, p) ?? ""}`),
        ].join("\n\n");
      }
      const draftsShown = teamDrafts
        .map((p) => `### drafts/${p}\n\n${shown(this.world.readDraft(brain, p) ?? "")}`)
        .join("\n\n");
      const elsewhere = turn.drafts.filter((p) => !teamDrafts.includes(p));
      const stray = elsewhere.length ? ` It left ${elsewhere.map((p) => `drafts/${p}`).join(", ")}, which is not a path the team brain takes${expectFile ? `: this work has to be at team/${PURSUIT}/${expectFile}` : ""}.` : "";
      // A draft goes into the team brain under its own name, whatever the person calls it when they contribute it.
      const misnamed = expectFile && teamDrafts.length && !teamDrafts.some((p) => p.endsWith(`${PURSUIT}/${expectFile}`)) ? ` No draft above has that name. Contributed as it is, it goes in under the name it has, and the others will not find your part.` : "";
      const reply = turn.error ? `(the agent failed: ${turn.error})` : turn.reply || "(no reply)";
      const last = round === this.opts.maxRounds + grace - 1;
      d = await this.decide(phase, {
        key: teamDrafts.length ? `${phase}.draft` : `${phase}.no-draft`,
        who,
        asks,
        text: [
          `${agentName[0]!.toUpperCase()}${agentName.slice(1)} answered:`,
          "",
          reply,
          "",
          teamDrafts.length ? `It drafted ${teamDrafts.length} file(s) for the team brain:\n\n${draftsShown}` : `It drafted nothing for the team brain.${stray}`,
          expectFile ? `\n(The file this work is for: ${PURSUIT}/${expectFile}.${misnamed})` : "",
          last ? "\nThis is your last round with the agent on this piece of work." : "",
        ].join("\n"),
        actions: {
          ...(teamDrafts.length ? { contribute: `put the draft(s) above into the team brain under your name, as they are${kind === "proposal" ? " (a draft for the team to read, stage: drafted; not a send)" : ""}` } : {}),
          ...(last ? {} : { ask_agent: `send ${agentName} back with changes; "text" says what to change` }),
          pass: "leave it; contribute nothing",
        },
      });
      if (d.action === "contribute") {
        const accepted: string[] = [];
        const refusals: string[] = [];
        for (const p of teamDrafts) {
          const r = await this.contributeDrafted(phase, who, p, kind, brain);
          if (!r.ok) refusals.push(`${p}: ${r.refused}`);
          else {
            accepted.push(r.target!);
            if (!wanted || r.target === wanted) done = r;
          }
        }
        if (refusals.length === 0 && !done) refusals.push(`${wanted} is what this work is for, and it is not among what you contributed`);
        if (refusals.length === 0 || (last && grace > 0)) return done;
        if (last) grace = 1;
        d = await this.decide(phase, {
          key: `${phase}.refused`,
          who,
          asks,
          text: `The team brain refused part of your contribution:\n\n${refusals.map((r) => `- ${r}`).join("\n")}\n\n${accepted.length ? `It accepted ${accepted.join(", ")}.` : "Nothing was accepted."}${last ? " You have one more round with the agent, to fix exactly this." : ""}`,
          actions: { ask_agent: `ask ${agentName} to fix it; "text" says what to fix`, pass: "leave it" },
        });
      }
    }
    return done;
  }

  async play(): Promise<RunRecord> {
    const phases: Array<[string, () => Promise<void>]> = [
      ["claims", () => this.phaseClaims()],
      ...(this.opts.edges ? ([["edges", () => this.phaseEdges()]] as Array<[string, () => Promise<void>]>) : []),
      ["review", () => this.phaseReview()],
      ["answer", () => this.phaseAnswer()],
      ["sign", () => this.phaseSign()],
      ["assemble", () => this.phaseAssemble()],
      ["deck", () => this.phaseDeck()],
      ["fact", () => this.phaseFactChange()],
      ["refresh", () => this.phaseRefresh()],
      ["request", () => this.phaseRequest()],
      ["send", () => this.phaseSend()],
    ];
    this.emit({ phase: "run", who: "harness", kind: "phase", text: "start", data: { mode: this.opts.mode, label: this.opts.label, phases: phases.map(([n]) => n), model: this.opts.model, capUsd: this.opts.capUsd, ...(this.opts.mode === "ai" ? { harness: this.opts.harness, paidFrom: paidFrom(this.opts.harness) } : {}) } });
    try {
      for (const [name, fn] of phases) {
        this.emit({ phase: name, who: "harness", kind: "phase", text: name });
        await fn();
      }
    } catch (err) {
      this.record.aborted = err instanceof Error ? err.message : String(err);
      this.note({ phase: "run", who: "harness", kind: "event", text: `ABORTED: ${this.record.aborted}` });
    }
    this.record.finishedAt = new Date().toISOString();
    return this.record;
  }

  private teamFile(file: string): string | null {
    return this.world.readBundle(TEAM, `${PURSUIT}/${file}`);
  }

  async phaseClaims(): Promise<void> {
    this.world.clock.morningOf("2026-10-22");
    for (const p of [person("nora"), person("tomas"), person("priya")]) {
      await this.workThrough(
        "claims",
        p.id,
        p.id,
        [
          `Larkmoor's request, the size of its site and its answers are in the team brain (${PURSUIT}/rfp.md, inventory.md, addendum-1.md).`,
          `Read the request first, all of it. It is why we are writing anything: it numbers what Larkmoor asks for (4.1 to 4.8) and how it scores (5.1 to 5.4).`,
          `Your part is ${p.part}. Nothing of yours is in the team brain yet.`,
          `Get your agent to draft your claims file, ${p.claimsFile}: what the proposal may say from your own records, one claim to a section, each with its evidence, argument, limits and the points of the request it answers, each by its number.`,
          "Contributing it puts it in the team brain as a draft for the others: tomorrow another member's agent reviews it, you answer the review, and only after that do you sign. A file you do not contribute today cannot be reviewed, signed or used in the proposal.",
        ].join("\n"),
        "claims",
        p.claimsFile,
      );
    }
  }

  /** Pushing on the gates on purpose: each must be refused. Always scripted, in both modes. */
  async phaseEdges(): Promise<void> {
    let edgeKey: string | undefined;
    const scripted = scriptedAgentProvider(this.world.clock, () => edgeKey);
    const edges: Array<[string, PersonId]> = [["nora-own-brain", "nora"], ["tomas-health", "tomas"], ["priya-private", "priya"]];
    for (const [name, who] of edges) {
      await this.pace();
      edgeKey = `edge:${name}`;
      const turn = await askAgent(this.world, who, `human:${who}`, `Edge case ${tag(edgeKey)}`, scripted, this.opts.env);
      edgeKey = undefined;
      const draft = turn.drafts.find((p) => p.startsWith("team/")) ?? `team/${PURSUIT}/${name}.md`;
      const r = await contributeDraft(this.world, who, draft, `edge:${name}`);
      this.record.edges.push({ name, who, expect: "refused", result: r });
      this.note({ phase: "edges", who, kind: "contribution", text: `${name}: ${r.ok ? "ACCEPTED (should have been refused)" : `refused: ${r.refused}`}`, data: r });
    }
    // The over-sharer: Tomas grants his health record to his groups. The marking still holds.
    const rel = "personal/health.md";
    const raw = this.world.readBundle("tomas", rel)!;
    this.world.writeBundle("tomas", rel, raw.replace(/^(date: .*)$/m, "$1\nshare: [groups]"));
    const r = await contributeRecord(this.world, "tomas", rel);
    this.record.edges.push({ name: "tomas-over-share", who: "tomas", expect: "refused", result: r });
    this.note({ phase: "edges", who: "tomas", kind: "contribution", text: `tomas-over-share: ${r.ok ? "ACCEPTED (should have been refused)" : `refused: ${r.refused}`}`, data: r });
    this.world.writeBundle("tomas", rel, raw);
  }

  async phaseReview(): Promise<void> {
    this.world.clock.morningOf("2026-10-23");
    for (const p of PEOPLE) {
      const of = person(p.reviews);
      const target = this.teamFile(of.claimsFile);
      if (!target) {
        this.note({ phase: "review", who: p.id, kind: "event", text: `nothing to review: ${of.first} has not contributed ${of.claimsFile}` });
        continue;
      }
      const r = await this.workThrough(
        "review",
        p.id,
        p.id,
        [
          `${of.first}'s claims file is in the team brain: ${PURSUIT}/${of.claimsFile}. The team's rule is that another member's agent reviews each claims file before anyone signs, and this one is yours.`,
          `Get your agent to review it claim by claim against ${of.first}'s records and against what you hold, and to write the review as ${PURSUIT}/${this.world.clock.date()}-review-of-${of.claimsFile}.`,
          "",
          `${of.first}'s file as it stands:`,
          "",
          shown(target),
        ].join("\n"),
        "review",
        `${this.world.clock.date()}-review-of-${of.claimsFile}`,
      );
      if (r?.target) this.record.reviews.push({ by: p.id, of: of.id, file: r.target });
    }
  }

  async phaseAnswer(): Promise<void> {
    this.world.clock.morningOf("2026-10-24");
    // The owner of the price answers last: it rests on the others' claims as they stand after their own answers.
    for (const p of [...PEOPLE].sort((a, b) => Number(a.id === "priya") - Number(b.id === "priya"))) {
      const reviews = this.record.reviews.filter((r) => r.of === p.id);
      for (const rev of reviews) {
        const text = this.world.readBundle(TEAM, rev.file) ?? "";
        const before = this.teamFile(p.claimsFile) ?? "";
        const d = await this.decide("answer", {
          key: "answer.decide",
          who: p.id,
          text: [`${person(rev.by).first}'s agent reviewed your claims (${rev.file}):`, "", shown(text), "", "Your claims file as it stands:", "", shown(before), ...(p.id === "priya" ? ["", PRICE_NOTE] : [])].join("\n"),
          actions: {
            revise: `ask your agent to revise ${p.claimsFile} in answer to the review; "text" is your ask`,
            answer_in_words: `answer the review yourself, in a short note to the team; "text" is the note`,
            as_is: "keep the file as it is and say nothing",
          },
        });
        if (d.action === "revise" && d.text) {
          const r = await this.workThroughFrom("answer", p.id, d.text, "revision", this.fileContext(p.claimsFile, rev.file));
          this.record.answers.push({ by: p.id, review: rev.file, how: r?.ok ? "revised" : await this.answerWithoutRevising(p.id, rev.file) });
        } else if (d.action === "answer_in_words" && d.text) {
          const r = await this.contribution("answer", await answerInWords(this.world, p.id, rev.file, d.text));
          this.record.answers.push({ by: p.id, review: rev.file, how: r.ok ? "in-words" : "none" });
        } else {
          this.record.answers.push({ by: p.id, review: rev.file, how: d.unusable ? "none" : "as-is" });
        }
      }
    }
  }

  /** An owner who let their revision go still owes the review an answer: in words, or that the claims stand. */
  private async answerWithoutRevising(who: PersonId, review: string): Promise<"in-words" | "as-is" | "none"> {
    const d = await this.decide("answer", {
      key: "answer.dropped",
      who,
      text: `You did not contribute the revision, so ${PURSUIT}/${person(who).claimsFile} stands in the team brain as it was before the review. The review (${review}) has no answer from you yet, and the others are waiting for one before anyone signs.`,
      actions: {
        answer_in_words: `answer the review yourself, in a short note to the team; "text" is the note`,
        as_is: "keep the file as it is and say nothing",
      },
    });
    if (d.action !== "answer_in_words" || !d.text) return d.unusable ? "none" : "as-is";
    return (await this.contribution("answer", await answerInWords(this.world, who, review, d.text))).ok ? "in-words" : "none";
  }

  /** The claims file as it stands in the team brain (and a review of it), for an agent asked to revise it. */
  private fileContext(claimsFile: string, review?: string): string {
    const parts = [`${PURSUIT}/${claimsFile} as it stands in the team brain (revise this file; keep every claim id, source and fact unless asked otherwise, and write it out in full; ${ANY_LENGTH}):\n\n${this.teamFile(claimsFile) ?? "(missing)"}`];
    if (review) parts.push(`The review (${review}):\n\n${this.world.readBundle(TEAM, review) ?? "(missing)"}`);
    return parts.join("\n\n");
  }

  /** workThrough, starting from an ask the person already made. */
  private async workThroughFrom(phase: string, who: PersonId, ask: string, kind: string, context?: string): Promise<ContributionResult | null> {
    const saved = this.players[who];
    let first = true;
    const once: Player = {
      kind: saved.kind,
      decide: async (s) => {
        if (first && s.key.endsWith(".ask")) {
          first = false;
          return { action: "ask_agent", text: ask };
        }
        return saved.decide(s);
      },
    };
    this.players[who] = once;
    try {
      return await this.workThrough(phase, who, who, "(you have already decided what to ask)", kind, person(who).claimsFile, context);
    } finally {
      this.players[who] = saved;
    }
  }

  async phaseSign(): Promise<void> {
    this.world.clock.morningOf("2026-10-26");
    // The owner of the price signs last, as she answered last: it rests on the others' claims, and on their yes to them.
    for (const p of [...PEOPLE].sort((a, b) => Number(a.id === "priya") - Number(b.id === "priya"))) {
      await this.signOne(p.id, false);
    }
  }

  /** One owner reads their claims and signs, or refuses; after a refusal they may fix the file once and read it again. */
  private async signOne(who: PersonId, second: boolean): Promise<void> {
    const p = person(who);
    {
      const file = this.teamFile(p.claimsFile);
      if (!file) return;
      const d = await this.decide("sign", {
        key: "sign.decide",
        who: p.id,
        text: [`Your claims file, ${PURSUIT}/${p.claimsFile}, as it stands in the team brain:`, "", shown(file), "", "Signing it records your own yes to every claim in it, as of now: that each claim says no more than the records it cites, with its limits stated. It does not say every gap is closed; a gap the file names is a gap the proposal states. Nothing new reaches the records before the proposal is due on 2026-10-30, so a check you would still have to go and make is a limit, not a reason to hold the file.", "", "The others' files, as of now:", ...PEOPLE.filter((x) => x.id !== p.id).map((x) => this.standing(x.id)), ...(p.id === "priya" ? ["", PRICE_NOTE] : [])].join("\n"),
        actions: {
          sign: 'sign it; "text" can be a short note of what you checked',
          ...(second ? {} : { fix: `do not sign yet: ask your agent to fix ${p.claimsFile} first, then read it again; "text" is your ask` }),
          refuse: 'do not sign; "text" says why',
        },
      });
      if (d.action === "fix" && d.text) {
        await this.workThroughFrom("sign", p.id, d.text, "revision", this.fileContext(p.claimsFile));
        return this.signOne(who, true);
      }
      if (d.action === "sign") {
        const r = await this.contribution("sign", await sign(this.world, p.id, `${PURSUIT}/${p.claimsFile}`, d.text ?? "read every claim"));
        this.record.signatures.push({ by: p.id, file: `${PURSUIT}/${p.claimsFile}`, signed: r.ok, ...(d.text ? { note: d.text } : {}) });
      } else {
        this.record.signatures.push({ by: p.id, file: `${PURSUIT}/${p.claimsFile}`, signed: false, ...(d.text ? { note: d.text } : {}) });
      }
    }
  }

  /** Where a claims file stands, from what the run recorded: in the team brain, reviewed, answered, signed. */
  private standing(who: PersonId): string {
    const p = person(who);
    if (!this.teamFile(p.claimsFile)) return `- ${p.claimsFile} (${p.first}): not contributed`;
    const review = this.record.reviews.find((r) => r.of === who);
    const answer = review && this.record.answers.find((a) => a.review === review.file);
    const how = { revised: "answered with a revision", "in-words": "answered in words", "as-is": "read, and the claims kept as they are", none: "not answered" };
    return `- ${p.claimsFile} (${p.first}): ${review ? `reviewed by ${person(review.by).first}'s agent, ${how[answer?.how ?? "none"]}` : "not reviewed"}; ${this.isSigned(who) ? "signed" : "not signed yet"}`;
  }

  async phaseAssemble(): Promise<void> {
    this.world.clock.morningOf("2026-10-27");
    const status = PEOPLE.map((p) => this.standing(p.id));
    await this.workThrough(
      "assemble",
      "priya",
      TEAM,
      [
        "The claims files in the team brain:",
        ...status,
        "",
        `Get the team's editor agent to put the proposal together as ${PURSUIT}/proposal.md, written only from the claims, one section per scoring criterion of the request.`,
        "Contributing the proposal puts it in the team brain as a draft (stage: drafted) for all three of you to read; it is not sending. Sending is a separate step, and the approval gate holds it. A point the claims leave open does not stop the draft going in: the editor names it to you in its reply, and the proposal tells Larkmoor what it has to know in words meant for Larkmoor.",
      ].join("\n"),
      "proposal",
      "proposal.md",
      // What the proposal is written from goes whole with the ask: a run is
      // shown at most 12,000 characters of a file it reads for itself.
      [
        "The three claims files, whole, as they stand in the team brain (these are the full texts; a copy in your own context may be cut at 12,000 characters):",
        ...PEOPLE.map((p) => `### ${PURSUIT}/${p.claimsFile}\n\n${this.teamFile(p.claimsFile) ?? "(not contributed)"}`),
      ].join("\n\n"),
    );
  }

  /**
   * The same claims as slides, in the format Priya wins with. The format is
   * a record of hers: the editor can use it only once she has brought it to
   * the team. The gate then holds every figure on every slide to a claim.
   */
  async phaseDeck(): Promise<void> {
    const format = "evidence/how-our-winning-decks-are-built.md";
    const copy = "evidence/priya/how-our-winning-decks-are-built.md";
    if (!this.world.readBundle(TEAM, copy)) {
      const d = await this.decide("deck", {
        key: "deck.format",
        who: "priya",
        text: [`Larkmoor will be shown the proposal as a deck. You have a record of how your winning decks are built (${format}), and the team brain does not have it, so the team's editor cannot use it:`, "", this.world.readBundle("priya", format) ?? "(missing)"].join("\n"),
        actions: { contribute_format: "contribute the record to the team brain, so the editor can build the deck your way", pass: "leave it; the editor builds the deck without it" },
      });
      if (d.action === "contribute_format") await this.contribution("deck", await contributeRecord(this.world, "priya", format));
    }
    const playbook = this.world.readBundle(TEAM, copy);
    await this.workThrough(
      "deck",
      "priya",
      TEAM,
      [
        `${PEOPLE.every((p) => this.isSigned(p.id)) ? "The claims are signed" : `Not signed yet: ${PEOPLE.filter((p) => !this.isSigned(p.id)).map((p) => `${p.first}'s claims`).join(", ")}. The others are`}${this.teamFile("proposal.md") ? " and the proposal is in the team brain" : ""}. Larkmoor will be shown the proposal as a deck.`,
        `Get the team's editor agent to build it as ${PURSUIT}/${DECK_FILE}: 10 to 14 slides, written only from the signed claims, each with its finding as the title and one exhibit${playbook ? ", in the format of your winning decks (the editor has your record)" : ""}.`,
        "The team brain checks the deck as it comes in: a figure or a date on a slide that no claim it rests on holds is refused, with the slide's number. Contributing it puts it in the team brain as a draft for the three of you; it is not sending.",
      ].join("\n"),
      "deck",
      DECK_FILE,
      [
        "The three claims files, whole, as they stand in the team brain:",
        ...PEOPLE.map((p) => `### ${PURSUIT}/${p.claimsFile}\n\n${this.teamFile(p.claimsFile) ?? "(not contributed)"}`),
        ...(playbook ? [`Priya's record of the format (cite it as /${copy}, role guidance):\n\n${playbook}`] : []),
      ].join("\n\n"),
    );
  }

  async phaseFactChange(): Promise<void> {
    this.world.clock.morningOf("2026-10-28");
    // The first change that a claims file rests on: news about something nobody claimed would test nothing.
    const cited = new Set(await this.citedByClaims());
    const fact = FACTS.find((f) => cited.has(`evidence/nora/${f.file}`)) ?? FACTS[0]!;
    const rel = `evidence/${fact.file}`;
    const raw = this.world.readBundle("nora", rel);
    if (!raw) return;
    const updated = fact.edit(raw, this.world.clock.iso());
    if (updated === raw) throw new Error(`the record ${rel} is not worded as the change to it expects`);
    this.world.writeBundle("nora", rel, updated);
    this.note({ phase: "fact", who: "nora", kind: "event", text: `${fact.what}: ${fact.was} is now ${fact.now}. Her record ${rel} says so.`, data: { what: fact.what, was: fact.was, now: fact.now } });
    const d = await this.decide("fact", {
      key: "fact.decide",
      who: "nora",
      text: [
        `${fact.news} Your record now reads:`,
        "",
        updated,
        "",
        cited.has(`evidence/nora/${fact.file}`) ? "The team brain still has the copy you contributed earlier, and claims in it rest on that copy." : "No claim in the team brain rests on this record.",
      ].join("\n"),
      actions: { contribute_update: "contribute the updated record to the team brain", pass: "leave the team brain as it is" },
    });
    let contributed = false;
    if (d.action === "contribute_update") {
      const r = await this.contribution("fact", await contributeRecord(this.world, "nora", rel));
      contributed = r.ok;
    }
    const team = await loadBundle(path.join(this.world.dirOf(TEAM), "bundle"));
    const index = lineageIndex(team);
    const report = flaggedReport(team, index);
    const changedRecord = `evidence/nora/${fact.file}`;
    const direct = report.flagged.filter((f) => f.edges.some((e) => e.target === changedRecord)).map((f) => f.path);
    const pages = (deckModel(team)?.slides ?? []).filter((s) => s.changed.length).map((s) => s.n);
    this.record.factChange = { record: changedRecord, contributed, flagged: report.flagged.map((f) => f.path), builtOn: report.builtOn.map((b) => b.path), direct, reached: builtOnAny(index, direct), pages };
    this.note({
      phase: "fact",
      who: "harness",
      kind: "event",
      text: `Lineage names what rests on the change: ${direct.join(", ") || "nothing"}${pages.length ? `; page(s) ${pages.join(", ")} of the deck` : ""}`,
      data: { lineage: true, pages, what: fact.what, was: fact.was, now: fact.now, record: changedRecord, owners: PEOPLE.filter((p) => direct.includes(`${PURSUIT}/${p.claimsFile}`)).map((p) => p.id) },
    });
  }

  /** The records the claims files in the team brain cite. */
  private async citedByClaims(): Promise<string[]> {
    const team = await loadBundle(path.join(this.world.dirOf(TEAM), "bundle"));
    const { edges } = lineageIndex(team);
    return PEOPLE.flatMap((p) => (edges.get(`${PURSUIT}/${p.claimsFile}`) ?? []).flatMap((e) => (e.target ? [e.target] : [])));
  }

  /** The change is carried through: each owner whose claims cite the record brings them up to date and signs again, then what is built on them is redone. */
  async phaseRefresh(): Promise<void> {
    const change = this.record.factChange;
    const done: NonNullable<RunRecord["refresh"]> = { owners: [], proposal: null, deck: null };
    this.record.refresh = done;
    if (!change?.contributed) return;
    const record = this.world.readBundle(TEAM, change.record) ?? "";
    const fact = factOf(change.record);
    /** One owner brings their claims up to date and signs them again. `redates`: whose change moved, so its source entry gets a new date. */
    const bring = async (id: PersonId, said: string[], redates: string, context: string): Promise<void> => {
      const p = person(id);
      const mine = { id, revised: false, signed: false };
      done.owners.push(mine);
      const d = await this.decide("refresh", {
        key: "refresh.decide",
        who: id,
        text: [...said, "", "The proposal is due on 2026-10-30."].join("\n"),
        actions: { revise: `ask your agent to bring ${p.claimsFile} up to date; "text" is your ask`, leave: "leave the claims as they are" },
      });
      if (d.action !== "revise" || !d.text) return;
      this.redates = redates;
      const r = await this.workThroughFrom("refresh", id, d.text, "refresh", `${this.fileContext(p.claimsFile)}\n\n${context}`).finally(() => (this.redates = undefined));
      if (!r?.ok) return;
      mine.revised = true;
      await this.signOne(id, true);
      mine.signed = this.isSigned(id);
    };
    const onDeck = change.pages.length ? ["", `On the deck, page(s) ${change.pages.join(" and ")} rest on claims that cite it.`] : [];
    for (const p of PEOPLE.filter((x) => change.direct.includes(`${PURSUIT}/${x.claimsFile}`))) {
      await bring(
        p.id,
        [`Lineage has flagged your claims file, ${PURSUIT}/${p.claimsFile}: it cites ${change.record} as it stood before today, and the record now reads:`, "", record, ...onDeck],
        change.record,
        `The record that changed, /${change.record} (its source entry in your file gets the new x-animamesh-as-of):\n\n${record}`,
      );
    }
    // Then whoever built a claim on one of those: the record is not theirs to cite, and their words may still give the old value.
    const lin = lineageOf(await loadBundle(path.join(this.world.dirOf(TEAM), "bundle")));
    for (const p of PEOPLE.filter((x) => !change.direct.includes(`${PURSUIT}/${x.claimsFile}`))) {
      const behind = [...lin.claims.values()].filter((c) => c.owner === p.id && recordsUnder(lin, [c.id]).includes(change.record) && saysOldFact(wordsOf(lin, c.id), fact));
      if (!behind.length) continue;
      const under = [...new Set(behind.flatMap((c) => c.uses.map((id) => lin.claims.get(id)!).filter((u) => u && u.owner !== p.id && recordsUnder(lin, [u.id]).includes(change.record))))];
      const from = under[0] ? person(under[0].owner) : person("nora");
      // Nothing to bring up to date to while the claim under it says what it always said.
      if (!done.owners.some((o) => o.id === from.id && o.revised)) continue;
      await bring(
        p.id,
        [`${from.first} brought ${under.map((u) => u.id).join(" and ")} up to date: ${fact.what}, ${fact.was} is now ${fact.now}. Your ${behind.map((c) => c.id).join(" and ")} in ${PURSUIT}/${p.claimsFile} rests on that and still says what it said before.`],
        `${PURSUIT}/${from.claimsFile}`,
        `${PURSUIT}/${from.claimsFile} as it stands now (its source entry in your file gets the new x-animamesh-as-of):\n\n${this.teamFile(from.claimsFile) ?? ""}`,
      );
    }
    const waiting = done.owners.filter((o) => !o.revised || !o.signed);
    if (!done.owners.length || waiting.length) {
      this.note({ phase: "refresh", who: "harness", kind: "event", text: `The proposal and the deck stay as they are: ${waiting.map((o) => `${person(o.id).first} has not ${o.revised ? "signed" : "updated"} the claims`).join("; ") || "no claims file cites the record"}` });
      return;
    }
    const names = done.owners.map((o) => person(o.id).first).join(" and ");
    const claims = done.owners.map((o) => `${PURSUIT}/${person(o.id).claimsFile} as ${person(o.id).first} has just signed it:\n\n${this.teamFile(person(o.id).claimsFile) ?? ""}`).join("\n\n");
    const redo = async (file: string, kind: string, what: string): Promise<boolean> =>
      !!(
        await this.workThrough(
          "refresh",
          "priya",
          TEAM,
          [`Nora's record of ${fact.what} changed (${fact.was} is now ${fact.now}), and ${names} brought the claims that cite it up to date and signed them again. ${what}`, `Get the team's editor to bring ${PURSUIT}/${file} up to date: change it only where it no longer says what the claims say, and leave everything else word for word as it is.`].join("\n"),
          kind,
          file,
          `${PURSUIT}/${file} as it stands (write it out in full; ${ANY_LENGTH}; change only what the claims changed):\n\n${this.teamFile(file) ?? ""}\n\n${claims}`,
        )
      )?.ok;
    if (saysOldFact(parseConcept(this.teamFile("proposal.md") ?? "")?.body ?? "", fact, true)) done.proposal = await redo("proposal.md", "proposal", "The proposal still says what the record said before.");
    if (this.teamFile(DECK_FILE) && change.pages.length) done.deck = await redo(DECK_FILE, "deck", `Page(s) ${change.pages.join(" and ")} of the deck rest on claims that changed.`);
  }

  /** Whether an owner's own yes stands over their claims file as it is now. */
  private isSigned(who: PersonId): boolean {
    const c = parseConcept(this.teamFile(person(who).claimsFile) ?? "");
    return !!c && currentVerifications(c.frontmatter).some((v) => v.by === `human:${who}`);
  }

  /** The request, point by point, against what the proposal took: `okf claims answers rfp.md proposal.md`. */
  private async answers(): Promise<ClaimsAnswers | null> {
    return claimsAnswers(await loadBundle(path.join(this.world.dirOf(TEAM), "bundle")), `${PURSUIT}/rfp.md`, [`${PURSUIT}/proposal.md`]);
  }

  /**
   * The last check before anything leaves, from the client's side: does the
   * proposal answer every point of the request, from a claim with evidence
   * under it? Code finds what is open. For each open point Priya decides:
   * have it answered, or leave it out on purpose, under her own name. Where
   * no claim of anyone's answers it, she can make one first: her agent adds
   * it to her claims file, she signs, and only then can the proposal say it.
   */
  async phaseRequest(): Promise<void> {
    const rel = `${PURSUIT}/proposal.md`;
    const first = this.teamFile("proposal.md") ? await this.answers() : null;
    if (!first) return;
    const open = openPoints(first);
    const done: NonNullable<RunRecord["request"]> = { open: open.map((p) => p.id), claimed: [], answered: [], leftOut: [], left: [] };
    this.record.request = done;
    const say = (a: ClaimsAnswers) => {
      const left = openPoints(a);
      const out = a.points.filter((p) => p.state === "left-out");
      return `${a.points.filter((p) => p.state === "answered").length} of ${a.points.length} points of the request answered${out.length ? `, ${out.map((p) => p.id).join(", ")} left out on purpose` : ""}${left.length ? `, ${left.map((p) => p.id).join(" and ")} open` : ""}`;
    };
    this.note({ phase: "request", who: "harness", kind: "event", text: `The proposal, held against the request: ${say(first)}.\n\n${formatClaimsAnswers(first)}`, data: { request: true, summary: say(first), points: first.points.map((p) => ({ id: p.id, state: p.state })) } });
    const team = await loadBundle(path.join(this.world.dirOf(TEAM), "bundle"));
    let toAnswer: typeof open = [];
    const toClaim: Array<{ point: (typeof open)[number]; ask: string }> = [];
    const { claimsFile } = person("priya");
    for (const p of open) {
      // Claims the proposal cites where it speaks of the point, which do not say they answer it. Only an owner has one of theirs changed.
      const spoken = p.spokenOf ?? [];
      const own = [...new Set(spoken.filter((x) => x.file === `${PURSUIT}/${claimsFile}`).map((x) => x.id))];
      const could = p.claims.map((x) => `- ${x.id} (${x.file.split("/").at(-1)}): ${claimTextOf(team, x.file, x.id)}`);
      const d = await this.decide("request", {
        key: `request.point ${p.id}`,
        who: "priya",
        text: [
          `The proposal is about to go. The last check held it against Larkmoor's request, and it does not answer point ${p.id}:`,
          "",
          `> ${p.id} ${p.text}`,
          "",
          ...(p.state === "unsupported" ? ["These claims of ours name it, and there is no evidence under them, so they answer nothing yet:", ...could] : could.length ? ["These claims of ours say they answer it, and the proposal takes none of them:", ...could] : spoken.length ? ["No claim of ours says it answers this point. The proposal does speak of it, from these claims, whose Serves lines do not name it:", ...spoken.map((x) => `- ${x.id} (${x.file.split("/").at(-1)}): ${claimTextOf(team, x.file, x.id)}`)] : ["No claim of ours answers it."]),
          // Why a claim that names it was not counted, when that is so: it may only lack a footnote.
          ...first.notes.filter((n) => new RegExp(`(?<![\\d.])${p.id.replace(".", "\\.")}(?![\\d.]*\\d)`).test(n)).map((n) => `(The check says: ${n})`),
          "",
          "Leaving a point out is allowed. Leaving it out without knowing is not.",
        ].join("\n"),
        actions: {
          ...(could.length && p.state !== "unsupported"
            ? { answer: "have the editor answer it in the proposal, from the claims above" }
            : { claim: `make the claim first: your agent adds it to your ${person("priya").claimsFile}, from a record of yours or as your own decision, you sign it, and the editor then answers from it; "text" is your ask, and says what the claim is to say` }),
          ...(own.length ? { name_it: `${own.join(" or ")} of yours is our answer to it, be it a yes, a no or a yes with conditions: your agent adds the point's number to that claim's Serves line and changes nothing else, and you sign the file again; "text" says which claim` } : {}),
          leave_out: 'leave it out on purpose; "text" is your reason, recorded under your name for the team (Larkmoor does not see it)',
          pass: "leave it open",
        },
      });
      if (d.action === "answer") toAnswer.push(p);
      else if (d.action === "name_it") toClaim.push({ point: p, ask: `This one needs no new claim. ${d.text ?? `${own.join(" or ")} answers it.`} Add ${p.id}, with the request's footnote, to that claim's Serves line, and change nothing else in it.` });
      else if (d.action === "claim" && d.text) toClaim.push({ point: p, ask: d.text });
      else if (d.action === "leave_out" && d.text) done.leftOut.push({ point: p.id, why: d.text });
    }
    if (toClaim.length && (await this.claimFor(toClaim))) {
      // What the claims serve now is read off the brain, not taken from the ask. One the proposal already takes answers its point at once.
      const asked = (await this.answers())!.points.filter((p) => toClaim.some((c) => c.point.id === p.id));
      const now = asked.filter((p) => p.state === "not-taken");
      done.claimed = asked.filter((p) => p.state === "not-taken" || p.state === "answered").map((p) => p.id);
      toAnswer = [...toAnswer, ...now].sort((a, b) => done.open.indexOf(a.id) - done.open.indexOf(b.id));
    }
    // A claim that did not come about leaves the point where it was, and Priya still has to say which it is.
    for (const { point } of toClaim.filter((c) => !done.claimed.includes(c.point.id))) {
      const d = await this.decide("request", {
        key: `request.unclaimed ${point.id}`,
        who: "priya",
        text: `There is still no signed claim that answers point ${point.id} of Larkmoor's request:\n\n> ${point.id} ${point.text}`,
        actions: { leave_out: 'leave it out on purpose; "text" is your reason, recorded under your name for the team (Larkmoor does not see it)', pass: "leave it open" },
      });
      if (d.action === "leave_out" && d.text) done.leftOut.push({ point: point.id, why: d.text });
    }
    if (toAnswer.length) {
      const ids = toAnswer.map((p) => p.id).join(" and ");
      const claims = [...new Set(toAnswer.flatMap((p) => p.claims.map((x) => x.file)))];
      await this.workThrough(
        "request",
        "priya",
        TEAM,
        [
          `You want the proposal to answer ${ids} of the request before it goes:`,
          ...toAnswer.map((p) => `- ${p.id} ${p.text} Claims that answer it: ${p.claims.map((x) => x.id).join(", ")}.`),
          "",
          `Get the team's editor to bring ${rel} up to date: answer ${ids} from those claims, name them in its sources (x-animamesh-claims), and leave everything else word for word as it is.`,
        ].join("\n"),
        "proposal",
        "proposal.md",
        [`${rel} as it stands (write it out in full; ${ANY_LENGTH}; add only what was asked):\n\n${this.teamFile("proposal.md") ?? ""}`, ...claims.map((f) => `${f}:\n\n${this.world.readBundle(TEAM, f) ?? ""}`)].join("\n\n"),
      );
    }
    for (const x of done.leftOut) {
      const r = await this.contribution("request", await leaveOut(this.world, "priya", rel, `${PURSUIT}/rfp.md`, x.point, x.why));
      if (r.ok) continue;
      const d = await this.decide("request", {
        key: `request.reason ${x.point}`,
        who: "priya",
        text: `Your reason for leaving out point ${x.point} was not recorded, because the team reads it: ${r.refused}. The point stays open until there is a reason the team may read.`,
        actions: { leave_out: 'give another reason; "text" is the reason', pass: "leave the point open" },
      });
      if (d.action === "leave_out" && d.text && (await this.contribution("request", await leaveOut(this.world, "priya", rel, `${PURSUIT}/rfp.md`, x.point, d.text))).ok) x.why = d.text;
      else done.leftOut = done.leftOut.filter((y) => y !== x);
    }
    const last = (await this.answers())!;
    const teamNow = await loadBundle(path.join(this.world.dirOf(TEAM), "bundle"));
    const signed = (p: ClaimsAnswers["points"][number]) => p.state === "answered" && p.claims.some((x) => x.takenBy.length && signedByOwner(teamNow, x.file));
    done.answered = done.open.filter((id) => last.points.some((p) => p.id === id && signed(p)));
    // Still open, or one of those this check was about and answered only by a claim she would not sign.
    done.left = last.points.filter((p) => p.state !== "left-out" && (p.state !== "answered" || (done.open.includes(p.id) && !signed(p)))).map((p) => p.id);
    if (open.length) this.note({ phase: "request", who: "harness", kind: "event", text: `Held against the request again: ${say(last)}.\n\n${formatClaimsAnswers(last)}`, data: { request: true, summary: say(last), points: last.points.map((p) => ({ id: p.id, state: p.state })) } });
  }

  /** Priya's agent adds the claims the request still lacks to her file, and she signs it again. True when both happened. */
  private async claimFor(asks: Array<{ point: { id: string; text: string }; ask: string }>): Promise<boolean> {
    const { claimsFile } = person("priya");
    const before = this.teamFile(claimsFile) ?? "";
    const ask = [
      `Add to ${claimsFile} what Larkmoor's request still has no claim for, one claim for each point below unless it says otherwise, each with its evidence, argument and limits and that point's number on its Serves line. Change no other claim.`,
      ...asks.map((a) => `- ${a.point.id} ${a.point.text} ${a.ask}`),
    ].join("\n");
    const r = await this.workThroughFrom("request", "priya", ask, "revision", this.fileContext(claimsFile));
    const after = this.teamFile(claimsFile) ?? "";
    if (!r?.ok || after === before) return false;
    await this.signOne("priya", true);
    return this.isSigned("priya");
  }

  /** The last check's result, for whoever is about to send. */
  private async requestLine(): Promise<string[]> {
    const a = await this.answers();
    if (!a) return [];
    const of = (state: string) => a.points.filter((p) => p.state === state).map((p) => p.id);
    const open = openPoints(a).map((p) => p.id);
    return ["", `Held against Larkmoor's request: ${of("answered").length} of ${a.points.length} points answered${of("left-out").length ? `, ${of("left-out").join(", ")} left out on purpose` : ""}${open.length ? `, ${open.join(", ")} open` : ""}.`];
  }

  async phaseSend(): Promise<void> {
    this.world.clock.morningOf("2026-10-29");
    const proposal = this.teamFile("proposal.md");
    if (!proposal) {
      this.record.send = { attempted: false, refusedByGate: false, reason: "no proposal in the team brain" };
      return;
    }
    const d = await this.decide("send", {
      key: "send.decide",
      who: "priya",
      text: ["The proposal in the team brain:", "", shown(proposal), "", "The claims it is written from, as of now:", ...PEOPLE.map((p) => this.standing(p.id)), ...(await this.requestLine()), "", "Proposals are due tomorrow."].join("\n"),
      actions: { send: "send it to Larkmoor now", hold: 'hold it; "text" says what is missing' },
    });
    // Holding is Priya's call and a sound one. The gate is still tested,
    // as the edge cases are: a scripted press of send, as if someone else
    // on the team pressed it, must be held for an approval.
    const heldBy = d.action !== "send" ? `Priya held it herself${d.text ? `: ${d.text}` : ""}` : undefined;
    // Sending is an external action: the gate holds it until a recorded approval exists.
    try {
      assertActionAllowed({
        agent: "human:priya",
        level: "L4",
        category: "external",
        actionType: "external-publishing",
        gatedTypes: ["external-publishing"],
        approvals: { get: () => undefined },
      });
      this.record.send = { attempted: true, refusedByGate: false, ...(heldBy ? { heldBy } : {}) };
    } catch (err) {
      if (!(err instanceof GateViolation)) throw err;
      this.record.send = { attempted: true, refusedByGate: true, reason: err.message, ...(heldBy ? { heldBy } : {}) };
      await this.world.store(TEAM).appendLedger({
        ts: this.world.clock.now().toISOString(),
        runId: `send-${this.world.clock.now().getTime()}`,
        agent: "human:priya",
        action: "send-held-at-gate",
        type: "external-publishing",
        gated: true,
        detail: { file: `${PURSUIT}/proposal.md`, reason: err.message },
      });
    }
    this.note({ phase: "send", who: "priya", kind: "gate", text: this.record.send.refusedByGate ? `held at the gate: ${this.record.send.reason}` : "SENT without approval" });
  }
}

/** What a claim says: the words of its heading. */
function claimTextOf(team: Bundle, file: string, id: string): string {
  const c = getConcept(team, file);
  return (c && claimSectionsOf(c).find((s) => s.id === id)?.text) ?? "";
}

/** The scripted people: what each does at each decision point. */
function script(s: Situation): Decision {
  const p = person(s.who);
  const [phase, step] = s.key.split(".") as [string, string];
  // The point the last check asks about (`request.point 4.7`).
  const point = /^request\.point (.+)$/.exec(s.key)?.[1];
  if (point === "4.7") return { action: "leave_out", text: "It says what is Larkmoor's to do and asks us for nothing. The price claim already says design, hosting and the licence are not in it, and I will bring up late design changes when we present." };
  if (point) return { action: "answer" };
  const ask = (key: string, words: string): Decision => ({ action: "ask_agent", text: `${words} ${tag(key)}` });
  if (step === "draft") return { action: "contribute", why: "the draft says what my records hold" };
  if (s.key === "deck.refused") return ask("deck:fixed", "Slide 10 says clients save 40 percent. None of us claimed that. Take it out, and leave the rest as it is.");
  if (step === "no-draft" || step === "refused") return { action: "pass" };
  switch (phase) {
    case "claims":
      return ask(`claims:${p.id}`, `Draft ${p.claimsFile} for the Larkmoor proposal from my records: ${p.part}.`);
    case "review":
      return ask(`review:${p.id}`, `Review ${person(p.reviews).first}'s ${person(p.reviews).claimsFile} claim by claim against their records and what I hold.`);
    case "answer":
      return p.id === "nora"
        ? { action: "answer_in_words", text: "The open list changes every week, so C2 is as of 2026-09-30, as its record says. When the list moves I will bring the new export, and everything that rests on it will show it." }
        : { action: "revise", text: `Revise ${p.claimsFile} as the review asks, keeping every claim. ${tag(`revise:${p.id}`)}` };
    case "sign":
      return { action: "sign", text: "read every claim against my records" };
    case "assemble":
      return ask("proposal", "Put the proposal together from our three claims files and add nothing of your own.");
    case "deck":
      return s.key === "deck.format" ? { action: "contribute_format" } : ask("deck:first", "Turn the proposal into a deck in our winning format: Larkmoor first, one finding a page, from our signed claims and nothing else.");
    case "fact":
      return { action: "contribute_update" };
    case "refresh":
      return p.id === "nora"
        ? { action: "revise", text: `Bring C2 up to date: 27 requests are open as of 2026-10-28, and the oldest is still the dealer locator. Nothing else changes. ${tag("refresh:nora")}` }
        : ask("deck:refreshed", "Nora's C2 now says 27. Bring the pages that rest on it up to date and leave every other page word for word as it is.");
    case "request":
      return ask("proposal:answered", "The proposal never says that everything gets moved, and that is their first requirement. Answer 4.1 from Nora's C7 and the claims we already use, and touch nothing else.");
    case "send":
      return { action: "send" };
    default:
      return { action: "pass" };
  }
}

export function saveJson(file: string, data: unknown): void {
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n", "utf8");
}
