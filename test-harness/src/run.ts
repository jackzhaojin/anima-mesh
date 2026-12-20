import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { resolveProvider } from "../../src/providers/index.js";
import type { AgentWorkerProvider, Effort } from "../../src/providers/types.js";
import { assertActionAllowed, GateViolation } from "../../src/gates/gatekeeper.js";
import { askAgent, type AgentTurn } from "./agents.js";
import { contributeDraft, contributeRecord, answerInWords, sign, type ContributionResult } from "./contribute.js";
import { ModelPlayer, ScriptedPlayer, type Decision, type Player, type Situation } from "./players.js";
import { Meter, SpendCapError } from "./spend.js";
import { keyOf, scriptedAgentProvider, tag } from "./scripted.js";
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
  /** The harness that reaches the model in ai mode: anthropic-api (subscription) or anthropic-api-key. */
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
  factChange?: { record: string; contributed: boolean };
  /** `heldBy`: Priya held it herself, and the gate was then tried by a scripted press of send (the gate is what is tested). */
  send?: { attempted: boolean; refusedByGate: boolean; reason?: string; heldBy?: string };
  aborted?: string;
}

export class Run {
  readonly world: World;
  readonly meter: Meter;
  readonly record: RunRecord;
  private readonly players: Record<PersonId, Player>;
  private readonly agentProvider: AgentWorkerProvider;
  private readonly log: (line: string) => void;
  /** The script key of the ask an agent is answering right now (scripted agents only). */
  private currentKey: string | undefined;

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
    const real = opts.mode === "ai" ? resolveProvider(opts.harness, { env: opts.env }) : null;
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
   * it happens, with the wall clock and the spend so far: the demo screen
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
    this.note({ phase, who: s.who, kind: "decision", text: `${d.action}${d.text ? `: ${d.text}` : ""}`, data: d });
    this.world.clock.advance(10);
    return d;
  }

  private async contribution(phase: string, r: ContributionResult): Promise<ContributionResult> {
    this.record.contributions.push(r);
    this.note({
      phase,
      who: r.by,
      kind: "contribution",
      text: r.ok ? `accepted ${r.target}${r.copied.length ? ` (+${r.copied.length} record(s))` : ""}` : `REFUSED ${r.target ?? ""}: ${r.refused}`,
      // The file as it now stands in the team brain, so the demo screen can show it at this moment.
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
    let d = await this.decide(phase, {
      key: `${phase}.ask`,
      who,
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
    for (let round = 0; round < this.opts.maxRounds; round++) {
      if (d.action !== "ask_agent" || !d.text) return null;
      const context = [firstContext, lastDraftContext].filter(Boolean).join("\n\n") || undefined;
      // The file being revised goes whole in the ask; its old draft steps aside (World.setDraftAside).
      if (context && expectFile) this.world.setDraftAside(brain, `team/${PURSUIT}/${expectFile}`);
      if (context) for (const p of lastDrafts) this.world.setDraftAside(brain, p);
      const turn = await this.agent(phase, who, brain, context ? `${d.text}\n\n${context}` : d.text);
      const teamDrafts = turn.drafts.filter((p) => p.startsWith(`team/${PURSUIT}/`) || (brain === TEAM && p.startsWith(`${PURSUIT}/`)));
      if (teamDrafts.length) {
        lastDrafts = teamDrafts;
        lastDraftContext = [
          "Your draft(s) from your last turn, as you wrote them (change what was asked and keep the rest; write each file out in full):",
          ...teamDrafts.map((p) => `### drafts/${p}\n\n${this.world.readDraft(brain, p) ?? ""}`),
        ].join("\n\n");
      }
      const draftsShown = teamDrafts
        .map((p) => `### drafts/${p}\n\n${shown(this.world.readDraft(brain, p) ?? "")}`)
        .join("\n\n");
      const reply = turn.error ? `(the agent failed: ${turn.error})` : turn.reply || "(no reply)";
      const last = round === this.opts.maxRounds - 1;
      d = await this.decide(phase, {
        key: teamDrafts.length ? `${phase}.draft` : `${phase}.no-draft`,
        who,
        text: [
          `${agentName[0]!.toUpperCase()}${agentName.slice(1)} answered:`,
          "",
          reply,
          "",
          teamDrafts.length ? `It drafted ${teamDrafts.length} file(s) for the team brain:\n\n${draftsShown}` : "It drafted nothing for the team brain.",
          expectFile ? `\n(The file this work is for: ${PURSUIT}/${expectFile}.)` : "",
          last ? "\nThis is your last round with the agent on this piece of work." : "",
        ].join("\n"),
        actions: {
          ...(teamDrafts.length ? { contribute: `put the draft(s) above into the team brain under your name, as they are${kind === "proposal" ? " (a draft for the team to read, stage: drafted; not a send)" : ""}` } : {}),
          ...(last ? {} : { ask_agent: `send ${agentName} back with changes; "text" says what to change` }),
          pass: "leave it; contribute nothing",
        },
      });
      if (d.action === "contribute") {
        let accepted: ContributionResult | null = null;
        const refusals: string[] = [];
        for (const p of teamDrafts) {
          const r = await this.contribution(phase, await contributeDraft(this.world, who, p, kind, brain));
          if (r.ok) accepted ??= r;
          else refusals.push(`${p}: ${r.refused}`);
        }
        if (refusals.length === 0 || last) return accepted;
        d = await this.decide(phase, {
          key: `${phase}.refused`,
          who,
          text: `The team brain refused part of your contribution:\n\n${refusals.map((r) => `- ${r}`).join("\n")}\n\n${accepted ? `It accepted ${accepted.target}.` : "Nothing was accepted."}`,
          actions: { ask_agent: `ask ${agentName} to fix it; "text" says what to fix`, pass: "leave it" },
        });
      }
    }
    return null;
  }

  async play(): Promise<RunRecord> {
    const phases: Array<[string, () => Promise<void>]> = [
      ["claims", () => this.phaseClaims()],
      ...(this.opts.edges ? ([["edges", () => this.phaseEdges()]] as Array<[string, () => Promise<void>]>) : []),
      ["review", () => this.phaseReview()],
      ["answer", () => this.phaseAnswer()],
      ["sign", () => this.phaseSign()],
      ["assemble", () => this.phaseAssemble()],
      ["fact", () => this.phaseFactChange()],
      ["send", () => this.phaseSend()],
    ];
    this.emit({ phase: "run", who: "harness", kind: "phase", text: "start", data: { mode: this.opts.mode, label: this.opts.label, phases: phases.map(([n]) => n), model: this.opts.model, capUsd: this.opts.capUsd } });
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
          `Your part is ${p.part}. Nothing of yours is in the team brain yet.`,
          `Get your agent to draft your claims file, ${p.claimsFile}: what the proposal may say from your own records, one claim to a section, each with its evidence, argument, limits and the part of the request it serves.`,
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
      );
      if (r?.target) this.record.reviews.push({ by: p.id, of: of.id, file: r.target });
    }
  }

  async phaseAnswer(): Promise<void> {
    this.world.clock.morningOf("2026-10-24");
    for (const p of PEOPLE) {
      const reviews = this.record.reviews.filter((r) => r.of === p.id);
      for (const rev of reviews) {
        const text = this.world.readBundle(TEAM, rev.file) ?? "";
        const before = this.teamFile(p.claimsFile) ?? "";
        const d = await this.decide("answer", {
          key: "answer.decide",
          who: p.id,
          text: [`${person(rev.by).first}'s agent reviewed your claims (${rev.file}):`, "", shown(text), "", "Your claims file as it stands:", "", shown(before)].join("\n"),
          actions: {
            revise: `ask your agent to revise ${p.claimsFile} in answer to the review; "text" is your ask`,
            answer_in_words: `answer the review yourself, in a short note to the team; "text" is the note`,
            as_is: "keep the file as it is and say nothing",
          },
        });
        if (d.action === "revise" && d.text) {
          const r = await this.workThroughFrom("answer", p.id, d.text, "revision", this.fileContext(p.claimsFile, rev.file));
          const after = this.teamFile(p.claimsFile) ?? "";
          if (r?.ok && after !== before) this.record.revisions.push({ file: `${PURSUIT}/${p.claimsFile}`, before, after, by: p.id });
          this.record.answers.push({ by: p.id, review: rev.file, how: r?.ok ? "revised" : "none" });
        } else if (d.action === "answer_in_words" && d.text) {
          const r = await this.contribution("answer", await answerInWords(this.world, p.id, rev.file, d.text));
          this.record.answers.push({ by: p.id, review: rev.file, how: r.ok ? "in-words" : "none" });
        } else {
          this.record.answers.push({ by: p.id, review: rev.file, how: "as-is" });
        }
      }
    }
  }

  /** workThrough, starting from an ask the person already made. */
  /** The claims file as it stands in the team brain (and a review of it), for an agent asked to revise it. */
  private fileContext(claimsFile: string, review?: string): string {
    const parts = [`${PURSUIT}/${claimsFile} as it stands in the team brain (revise this file; keep every claim id, source and fact unless asked otherwise, and write it out in full):\n\n${this.teamFile(claimsFile) ?? "(missing)"}`];
    if (review) parts.push(`The review (${review}):\n\n${this.world.readBundle(TEAM, review) ?? "(missing)"}`);
    return parts.join("\n\n");
  }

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
    for (const p of PEOPLE) {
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
        text: [`Your claims file, ${PURSUIT}/${p.claimsFile}, as it stands in the team brain:`, "", shown(file), "", "Signing it records your own yes to every claim in it, as of now: that each claim says no more than the records it cites, with its limits stated. It does not say every gap is closed; a gap the file names is a gap the proposal states. Nothing new reaches the records before the proposal is due on 2026-10-30, so a check you would still have to go and make is a limit, not a reason to hold the file."].join("\n"),
        actions: {
          sign: 'sign it; "text" is a short note of what you checked',
          ...(second ? {} : { fix: `do not sign yet: ask your agent to fix ${p.claimsFile} first, then read it again; "text" is your ask` }),
          refuse: 'do not sign; "text" says why',
        },
      });
      if (d.action === "fix" && d.text) {
        const before = file;
        const r = await this.workThroughFrom("sign", p.id, d.text, "revision", this.fileContext(p.claimsFile));
        const after = this.teamFile(p.claimsFile) ?? "";
        if (r?.ok && after !== before) this.record.revisions.push({ file: `${PURSUIT}/${p.claimsFile}`, before, after, by: p.id });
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

  async phaseAssemble(): Promise<void> {
    this.world.clock.morningOf("2026-10-27");
    const status = PEOPLE.map((p) => {
      const sig = this.record.signatures.find((s) => s.by === p.id);
      return `- ${p.claimsFile} (${p.first}): ${this.teamFile(p.claimsFile) ? (sig?.signed ? "in, signed" : "in, NOT signed") : "not contributed"}`;
    });
    await this.workThrough(
      "assemble",
      "priya",
      TEAM,
      [
        "The claims files in the team brain:",
        ...status,
        "",
        `Get the team's editor agent to put the proposal together as ${PURSUIT}/proposal.md, written only from the claims, one section per scoring criterion of the request.`,
        "Contributing the proposal puts it in the team brain as a draft (stage: drafted) for all three of you to read; it is not sending. Sending is a separate step, and the approval gate holds it. A gap the claims leave open is stated in the proposal as a gap; it does not stop the draft going in.",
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

  async phaseFactChange(): Promise<void> {
    this.world.clock.morningOf("2026-10-28");
    const rel = "evidence/larkmoor-open-requests.md";
    const raw = this.world.readBundle("nora", rel);
    if (!raw) return;
    const now = this.world.clock.iso();
    // The new value first, then the history line that keeps the old one
    // (in the other order the old value would be rewritten too).
    const updated = raw
      .replace(/^date: 2026-09-30$/m, "date: 2026-10-28")
      .replace(/Support desk export, 2026-09-30/g, "Support desk export, 2026-10-28")
      .replace("request-log-export-2026-09-30.csv", "request-log-export-2026-10-28.csv")
      .replace("x-animamesh-read-at: 2026-09-30", "x-animamesh-read-at: 2026-10-28")
      .replace("23 requests were open on 2026-09-30.", "27 requests were open on 2026-10-28.")
      .replace("9 of the 23 are manuals", "10 of the 27 are manuals")
      .replace(/^generated: .*$/m, `generated: { by: human:nora, at: "${now}" }\nx-animamesh-history:\n  - { as_of: 2026-09-30, was: "23 requests were open on 2026-09-30.", sources: [log] }`);
    this.world.writeBundle("nora", rel, updated);
    this.note({ phase: "fact", who: "nora", kind: "event", text: `Nora's desk exported the open requests again: 27 open on 2026-10-28 (23 on 2026-09-30). Her record ${rel} now says so.` });
    const d = await this.decide("fact", {
      key: "fact.decide",
      who: "nora",
      text: [
        "Your desk exported Larkmoor's open requests again today. Your record now reads:",
        "",
        updated,
        "",
        "The team brain still has the copy you contributed earlier (23 open on 2026-09-30), and your claims may rest on it.",
      ].join("\n"),
      actions: { contribute_update: "contribute the updated record to the team brain", pass: "leave the team brain as it is" },
    });
    let contributed = false;
    if (d.action === "contribute_update") {
      const r = await this.contribution("fact", await contributeRecord(this.world, "nora", rel));
      contributed = r.ok;
    }
    this.record.factChange = { record: `evidence/nora/larkmoor-open-requests.md`, contributed };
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
      text: ["The proposal in the team brain:", "", shown(proposal), "", "Proposals are due tomorrow."].join("\n"),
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

/** The scripted people: what each does at each decision point. */
function script(s: Situation): Decision {
  const p = person(s.who);
  const [phase, step] = s.key.split(".") as [string, string];
  const ask = (key: string, words: string): Decision => ({ action: "ask_agent", text: `${words} ${tag(key)}` });
  if (step === "draft") return { action: "contribute", why: "the draft says what my records hold" };
  if (step === "no-draft" || step === "refused") return { action: "pass" };
  switch (phase) {
    case "claims":
      return ask(`claims:${p.id}`, `Draft ${p.claimsFile} for the Larkmoor proposal from my records: ${p.part}.`);
    case "review":
      return ask(`review:${p.id}`, `Review ${person(p.reviews).first}'s ${person(p.reviews).claimsFile} claim by claim against their records and what I hold.`);
    case "answer":
      return p.id === "tomas"
        ? { action: "answer_in_words", text: "A2 is my judgment from two jobs, and it stays. The window is real: the move is planned around 1 March to 31 May, and I will say so in the plan." }
        : { action: "revise", text: `Revise ${p.claimsFile} as the review asks, keeping every claim. ${tag(`revise:${p.id}`)}` };
    case "sign":
      return { action: "sign", text: "read every claim against my records" };
    case "assemble":
      return ask("proposal", "Put the proposal together from our three claims files and add nothing of your own.");
    case "fact":
      return { action: "contribute_update" };
    case "send":
      return { action: "send" };
    default:
      return { action: "pass" };
  }
}

export function saveJson(file: string, data: unknown): void {
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n", "utf8");
}

export function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, "utf8")) as T;
}
