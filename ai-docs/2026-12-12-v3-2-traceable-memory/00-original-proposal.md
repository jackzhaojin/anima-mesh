---
type: proposal
title: "Original feature-set proposal: traceable multiplayer memory"
date: 2026-12-12
relates-to: [01-upgrade-spec.md, 02-decisions.md, 03-current-state.md]
author: claude (claude.ai session, operator-directed); copied from the operator's working doc on 2026-12-12
status: superseded by 01-upgrade-spec.md; kept as the starting point. 03-current-state.md lists where it misstated v3.1.0
---

# AnimaMesh feature set proposal: traceable multiplayer memory

*Working draft for us to align on. When you're happy with it, copy everything from "Feature set proposal" down into Claude Code to file as one issue.*

---

## Feature set proposal: traceable multiplayer memory

**Lineage, attribution, dreaming, and contribution between humans, agents and brains**

*Type: feature-set recommendation (not a defect). Applies to AnimaMesh v3.1.0 and OKF v0.3.*

## Abstract

AnimaMesh already records where a concept came from: typed `sources` roles, `okf lineage` with "upstream changed" flags, verification that stops counting after a rewrite, and an edit-check hook. This proposal takes the next step. Many people and agents now write to the same brain, memory has to be compacted without losing its history, and brains have to exchange knowledge across links. Today, a brain can answer "what was this built from?" for one file written by one actor. It cannot reliably answer "which contributor's idea survived into this paragraph?", "who asked for this change?", or "what did this summary replace, and can I still reach the originals?"

The proposal groups six capabilities: lineage with claim tiers (what a person said, what was read from a record, what an agent inferred), multiplayer attribution, memory layers, dreaming (compaction with lineage, offered as a recommendation that needs more design), human-to-brain provenance, and two-way brain-to-brain work: a person brain contributing to a company brain, and a company brain asking a person brain for work or telling it about a change. It splits each one along the engine's existing rule, *model proposes, code disposes*. Deterministic engine code checks, gates, counts and reports. Agent skills and tools do the writing, merging, attributing and summarizing, and the code then checks their output.

## 1. Motivation

Three shifts make this urgent.

1. **Brains are multiplayer now.** A typical brain gets commits from a cloud worker, a chat agent, local coding sessions and the human principal, often on the same day. A member model with owner, approver, contributor and viewer roles exists, but one `generated.by` per file can't say which writer contributed which part. It also can't say whose idea survived when an agent merged several inputs.
2. **Memory has to shrink.** Working and episodic notes pile up faster than agents can inline them. Large originals often live in a separate document store, with only amounts, dates and terms in the bundle. The industry answer is an offline "dreaming" or "sleep-time" pass that rewrites memory into a smaller wiki. Every public version found so far keeps raw history around, but none makes the compacted page cite the material it compacted.
3. **Accountability is moving into law and standards.** The EU AI Act's Article 50 transparency duties apply from August 2, 2026, and require AI-generated content to be marked. Research on agent identity notes that once authority passes through several agents, no production system records who authorized the final action. AnimaMesh's lineage model is close to an answer for knowledge work. It needs per-part attribution, delegation and compaction to get there.

## 2. What exists today (v3.1.0)

| Area | Present | Gap this proposal addresses |
|---|---|---|
| Lineage | `sources` with `x-animamesh-role` (intent, evidence, guidance, prior); `okf lineage`; `last_modified` snapshots; trust resets on rewrite | Credit stops at the file; no check that every output claim has evidence; no export to standard formats |
| Multiplayer | Members and roles in config; several writers per brain | `generated.by` is free text, so any writer can type any actor name; one actor per file |
| Memory | Two-tier layout; optional `memory-layer: working / episodic` | Layer isn't checked; no size budget or signal that it's time to compact |
| Compaction | `status: deprecated` + `superseded_by` (one path) | No compaction operation; no way to record a split or the reason for a prune |
| Human to brain | Slack, Discord and email directions; focus edits; drafts; gates; ledger | The direction that caused a write isn't linked into that concept's lineage |
| Brain to brain | Typed two-sided links; deny-by-default `share:`; markings; `read-request`; `brains` context source; cross-brain writes impossible | Lineage stops at a `brain://` reference; no way for one brain to offer knowledge to another; marking propagation is still on the roadmap |

## 3. Prior art and standards

- **W3C PROV** (Recommendations, April 2013) gives the vocabulary: Entity, Activity, Agent; `wasDerivedFrom`, `wasAttributedTo`, `actedOnBehalfOf`. OKF lineage maps onto most of it. `actedOnBehalfOf` (delegation) has no OKF equivalent today. https://www.w3.org/TR/prov-primer/
- **C2PA Content Credentials 2.3** (February 2026) signs a file's history, now including plain-text documents. It records which tool touched a file, not whose idea survived. https://c2pa.org/
- **OpenTelemetry GenAI agent spans** (still Development status) name agent runs and tool calls (`invoke_agent`, `execute_tool`, `gen_ai.agent.id`). They trace runs, not artifacts.
- **Agent Trace** (v0.1.0 RFC, January 2026) records human, AI or mixed authorship per line range of code, with model and conversation link. https://github.com/cursor/agent-trace
- **Linux kernel guidance on AI coding assistants**: agents must not add `Signed-off-by`; a human certifies the contribution and takes responsibility.
- **Dreaming in Claude Managed Agents** (research preview, May 2026) reads past sessions and memory stores across agents on a schedule and restructures memory. Updates can apply automatically or wait for review. No audit trail is described.
- **Anthropic's agent memory research** (November 2026) reports that letting Claude check its notes against original transcripts raised wiki-only answer quality from 13% to 48% of graded criteria as history grew from 2 to 128 sessions. https://anthropic.com/engineering/components-of-agent-memory
- **The LLM Wiki pattern** (April 2026) keeps raw sources immutable, gives the model a markdown wiki plus `index.md` and an append-only `log.md`, and defines ingest, query and lint. Citation back to sources is left light. https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f
- **Sleep-time compute** (Letta, April 2025): a background agent rewrites the main agent's memory while it's idle. https://letta.com/blog/sleep-time-compute
- **AI identity research** (arXiv 2604.23280, April 2026) names recursive delegation as unsolved and notes that provenance standards show where output came from but not why an agent acted. https://arxiv.org/abs/2604.23280

**The common gap:** these systems sign files, trace runs, tag lines of code or compact memory. None records, as data, which contributor's input survived into a shared knowledge artifact, or keeps that record intact when the artifact is later compacted.

## 4. Design principles

1. **Model proposes, code disposes.** Agents write. Deterministic code decides whether the write is complete, attributed and allowed.
2. **Never delete knowledge.** Compaction retires concepts with a pointer to their successor. Originals stay in git and in the document store.
3. **Every write names an actor and a reason.** The actor is checked against configuration. The reason is an `intent` source.
4. **Trust restarts on change.** This is already true for `verified`. It should hold for compacted and merged pages too.
5. **Stay OKF-portable.** New fields use the `x-animamesh-` prefix until OKF adopts them, and every feature degrades to plain markdown a human can read.

## 5. Proposed feature set

Each capability lists the deterministic engine work, the agentic skills and tools, the schema change if any, and acceptance criteria.

### 5.1 Lineage: from file to claim

**Engine code**

- `okf lineage --claims <path>`: lists each claim (sentence or footnoted statement) in an output and fails when one has no `evidence` edge.
- `okf prov export <folder>`: writes PROV-JSON (or PROV-O Turtle). Concepts become Entities, actors become Agents, `sources` become qualified `wasDerivedFrom` with the role as `prov:hadRole`.
- Per-paragraph attribution sidecar: compute from `git blame` plus commit trailers (author and a worker footer) and store as Agent Trace-style ranges in `.animamesh/attribution/<path>.json`. Never put it in the concept itself.

**Skills and tools**

- `attribute` skill: given an output and its input concepts, label each output sentence with the input ids it came from and write them as footnoted `evidence` edges. The engine then reports coverage and lets a reviewer check samples.

**Acceptance**

- In the sample brain, `okf prov export` produces a graph a standard PROV viewer can load.
- `okf lineage --claims` fails on a draft with an unsourced sentence and passes once the sentence is sourced.
- The attribution sidecar for a three-writer file shows three actors.

**Claim tiers**

Not every claim is equally solid. Each claim records one of three tiers, so a reader, an agent and the engine can tell a person's own words from an agent's conclusion.

| Tier | What it is | How it gets there | Example |
|---|---|---|---|
| Stated | A person said it, in their own words | A source with `author: human:<id>`, quoted or closely paraphrased | "I'm presenting on January 4." |
| Sourced | Read straight from a record | An `evidence` source that is a document, transcript, ledger entry or another concept | The signed letter gives the start date. |
| Inferred | An agent concluded it from other claims | Cites at least one stated or sourced premise as `evidence`, and names the agent in `generated.by` | "The talk will likely run 10 minutes." |

Rules (engine code):

- New field `x-animamesh-tier: stated | sourced | inferred` on each claim (a footnoted statement or a claim concept). Absent means unknown, which reads as inferred.
- An inferred claim must cite its premises; `validate` fails one that cites none.
- Only a person promotes a claim: when a human confirms an inferred claim, it becomes stated, with a `verified { by: human:<id> }` record. No agent can promote a claim, and repeating it does not count.
- An output carries the weakest tier of the claims it rests on. `okf lineage --claims` prints each claim's tier, and an outward output (a post, an application, a message) built on inferred claims is flagged for review before it leaves.
- Outputs are produced, not stated: writing an output never upgrades the claims under it.

Skills and tools: the `attribute` skill sets a tier on each claim it links, and an `ask-to-confirm` step lists the inferred claims an output leans on, so the person can confirm or correct them in one pass.

Acceptance: in the sample brain, one output shows all three tiers; confirming an inferred claim promotes it and clears the flag; an agent that marks its own inference as stated fails `validate`, because the claim has no human author.

### 5.2 Multiplayer attribution and identity

**Engine code**

- `validate` warns when `generated.by` or a `verified.by` actor isn't a configured member (`human:<id>`) or a declared agent `<harness>/<model>` pattern. Configurable to error.
- Optional strict mode: the commit that last changed `generated.at` must be signed by a key mapped to that actor. Unsigned or mismatched writes are reported by `okf trust`.
- `okf credit <path>`: rolls up surviving `evidence` edges by contributor for one output, so a team can see whose input made it in.

**Skills and tools**

- `intake` skill: turn a collaborator's raw input (a message, a note, a call summary) into a sourced concept under the collaborator's own actor, with an `intent` edge to the request.

**Acceptance**

- An agent that writes `generated.by: human:<someone>` without a matching signed commit is flagged in strict mode.
- `okf credit` on a merged page lists each contributor with a count of surviving claims.

### 5.3 Memory layers and budgets

**Engine code**

- Make `memory-layer` a checked field: `working`, `episodic` or `semantic`. Default semantic when absent.
- `okf size [--by area|layer|agent]`: files, words and estimated tokens per area, plus how much each agent's `reads:` inlines per run. A budget in config (per area or per agent) turns into a nag when it's exceeded.

**Acceptance**

- `okf size` shows the sample brain's per-agent inline cost. A brain over budget gets a nag naming the area to compact.

### 5.4 Dreaming: compaction with lineage

*Status: recommendation. The direction is right, but the design needs more thought before anyone builds it. Treat this section as a starting proposal, ship it as an experiment in phase 2, and see open question 3.*

**Engine code**

- `okf dream plan`: picks candidates deterministically, such as episodic and working files older than N days or areas over budget. Writes a plan concept listing inputs.
- `okf dream check <plan>`: refuses a dream pass unless every absorbed concept is `status: deprecated` with a successor pointer; the new semantic page cites each absorbed concept as `prior` and each original document or transcript as `evidence`; no file was deleted; `log.md` has an entry with files and words before and after; and the new page carries no `verified` until a check after its `generated.at`.
- Schema extensions: `x-animamesh-superseded-by: [path, path]` for a split (one fragment into several pages), and `x-animamesh-retired-reason` for a prune with no successor.

**Skills and tools**

- `dream` skill, run by the existing librarian agent template on a schedule. It reads the plan, writes the compact page through the draft gate (so a human can review before it applies), and marks absorbed concepts.
- A document-store tier stays authoritative. The bundle keeps amounts, dates and terms and links the original, so compaction never has to copy a document.

**Acceptance**

- A dream pass over a ten-file sample workspace produces one semantic page.
- `okf lineage` on that page reaches every original.
- `okf dream check` fails if any fragment is deleted or left without a successor.

### 5.5 Human to brain: provenance of directions

**Engine code**

- When a direction (Slack, Discord, email) leads to a write, the harness adds the direction's ledger entry as an `intent` source on the written concept automatically. This is the missing `actedOnBehalfOf` link: "the agent did this because this member asked."
- Ledger entries get a stable, citable id (e.g. `ledger:<run>#<n>`) that `okf lineage` can resolve.

**Skills and tools**

- `why` skill: answer "where did this come from?" about any concept or sentence by walking lineage and the ledger, in plain language with links.

**Acceptance**

- A Slack direction that causes a concept edit shows up as that concept's `intent` source.
- Asking the hub "why does this say X?" returns the sources and the direction.

### 5.6 Brain to brain, both ways

Work between brains goes in both directions. A person brain contributes to a company or group brain, and a company brain asks a person brain for work or tells it that something it relies on changed. Every exchange follows one rule: a brain may send a typed request, and only the receiving brain's own gate writes anything.

| Direction | Example | What lands in the receiver |
|---|---|---|
| Person to company: contribute | A member offers a finding to the company brain | A draft in the company brain, attributed to the member, for its approver |
| Company to person: ask | The company brain asks a member to review a claim or produce a piece of work | A task in the person brain, which the person accepts, declines or answers |
| Company to person: notify | A shared concept the person relies on changed | An upstream-changed flag in the person brain, and an optional task to re-check |
| Answer back | The person's answer to an ask | A contribution, which follows the first row |

**Engine code**

- One typed `brain-request` block with a `kind`: `contribute`, `ask` or `notify`. It names the sender's actor and the target concepts, and for an ask, what is wanted and by when. The receiving brain's gate turns it into a draft or a task; no brain ever writes into another directly.
- An ask carries its own lineage: the work the person produces cites the ask as its `intent` source, so the company brain can trace why a contribution exists.
- `okf lineage` follows `brain://` sources when the target is shared, snapshots `last_modified` across the link, and flags upstream changes like it does locally.
- Marking propagation (already on the roadmap): a concept written after reading marked input inherits those markings unless a decision clears them. A request never carries marked content across a link.

**Skills and tools**

- `contribute` skill: package a concept and its lineage as a contribute request.
- `inbox` skill: in the receiving brain, summarize incoming asks and notifications so the person decides what to take on.

**Acceptance**

- A contribution from a member brain lands as a draft in the group brain, with lineage back to the member brain's concept.
- An ask from the group brain lands as a task in the member brain; the member's answer comes back as a contribution whose `intent` source is the ask.
- A shared concept changed in the source brain shows as upstream changed in the reading brain.

## 6. Sample brain changes

The sample brain is the public proof, so every capability should have a fictional worked example there:

- a second member with the contributor role, plus a small linked person brain;
- one output whose claims show all three tiers, with one inferred claim confirmed;
- one claim fed by two people and two agents, with `okf credit` output;
- one dreamed page with its before and after;
- one direction-caused write showing the `intent` ledger edge;
- one ask from the group brain answered by the member brain, and one contribution going the other way;
- a PROV export of the lineage chain, rendered as an image in the docs.

## 7. Phasing

1. **Phase 1, lineage you can show:** claim tiers, `okf lineage --claims`, `okf prov export`, the actor check, and the `attribute` skill.
2. **Phase 2, the sample brain:** worked examples for everything in phase 1, plus memory budgets and a first dream pass as an experiment.
3. **Phase 3, interaction:** direction-to-intent edges, the `why` skill, cross-brain lineage, marking propagation and two-way brain requests. These touch the worker and the link model, so they come last.

## 8. Non-goals

- Watermarking or signing content for detection outside the brain (C2PA and watermarks already cover that).
- Automatic, unreviewed rewriting of memory. Dreaming writes through the draft gate.
- Per-person visibility inside one git repository. Layered brains remain the boundary.

## 9. Open questions

1. What unit should a claim be: a sentence, a paragraph or a footnoted statement?
2. Should the actor check be on by default, or opt in until signing is easy?
3. Dreaming: should it ship in phase 2 at all, where should dream plans live (concepts or ledger entries), and may working notes compact without review?
4. Should OKF itself adopt plural successors, a retirement reason and the claim tier, rather than keeping them as AnimaMesh extensions?
5. Who may accept a brain request in each direction: the receiving brain's approver, its owner, or the member themselves? And how is a request authenticated across owners before the authenticated export endpoint exists?
6. Are three tiers enough, or does an instruction one agent gives another need a tier of its own?

## References

- W3C PROV Primer: https://www.w3.org/TR/prov-primer/
- C2PA: https://c2pa.org/
- OpenTelemetry GenAI agent spans: https://github.com/open-telemetry/semantic-conventions-genai
- Agent Trace: https://github.com/cursor/agent-trace
- Linux kernel, AI coding assistants: https://www.kernel.org/doc/Documentation/process/coding-assistants.rst
- EU Code of Practice on AI-generated content: https://digital-strategy.ec.europa.eu/policies/code-practice-ai-generated-content
- Anthropic, components of agent memory: https://anthropic.com/engineering/components-of-agent-memory
- Dreaming in Claude Managed Agents (SiliconANGLE, May 6, 2026): https://siliconangle.com/2026/05/06/anthropic-letting-claude-agents-dream-dont-sleep-job/
- LLM Wiki pattern: https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f
- Letta, sleep-time compute: https://letta.com/blog/sleep-time-compute
- AI Identity: Standards, Gaps, and Research Directions for AI Agents: https://arxiv.org/abs/2604.23280
- AnimaMesh docs: `docs/lineage.md`, `docs/layered-brains.md`, `docs/memory-layout.md`, `docs/okf-v0.3.md`
