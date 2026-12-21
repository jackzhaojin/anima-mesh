---
title: "Multiplayer harness: the demo, in about six minutes"
date: 2026-12-20
author: claude-code (Opus 5.5), operator-directed
status: draft
---

# The demo, in about six minutes

What it proves: three people, each with **their own brain and their own
AI**, build one proposal together through a shared team brain, and every
sentence of it can be traced back through a claim (evidence, argument,
limits) to the person and the record it came from. The people and their
agents are Claude, emulating humans; the brains, skills, gates, ledgers
and lineage are the real engine.

## Before the talk

- Pick the run: the best real-model run (`pnpm mesh-harness series`; a run
  that passed every check and scored at least 7 from the judge). A
  scripted run shows the same mechanics, labelled "scripted" on screen.
- Backup video: `pnpm mesh-harness record <run> --minutes 5` writes
  `progress.mp4`, `proposal.mp4` and `side-by-side.mp4` into the run's
  `video/` folder.
- Live option: `pnpm mesh-harness serve`, then **Go** on the screen (Go
  (real models) appears when a key is set; a real run takes longer than a
  talk, so start it before you speak and open it mid-run).
- Two browser tabs (or two screens): Progress (`/`) and Proposal
  (`/proposal`). Start the replay from Progress, "fit 6 min", then the
  "Proposal tab" button: both follow one clock.
- A five-minute slot: "fit 5 min", and the screen shows the time left.
  Measured on a scripted run and on a real one (local1), the phases
  start near: edge cases 1:10 to 1:25, review 1:35 to 1:45, answers
  2:40, signing 3:35 to 3:45, the proposal 4:05 to 4:15, the fact change
  4:30, the send 4:45. A replay gives each event a beat, so the last
  three land in the last minute, later than the table below has them:
  pause on the proposal (space) to open a claim. A film made with
  `record --minutes 5` runs 5:09 and ends on the checks.

Keys during the replay: **space** pauses (talk as long as you like),
**→** jumps to the next phase, **←** back one. `&from=review` in the
address starts in the middle.

## The beats

| Time | On screen | Say |
|---|---|---|
| 0:00 | Progress, Claims. Three lanes, each with its own agent (Sol, Kit, Wren) | Three people, three brains, three AIs. Nobody shares a brain. Each holds what the others do not: sales history, delivery logs, the client relationship. |
| 0:45 | A person's ask and the agent's answer, in bubbles; claims land as chips | Each person asks their own agent for their part. The agent reads only that person's brain and what the team shares. What comes back is a claims file: each claim with its evidence, its argument, its limits. |
| 1:30 | Edge cases: red chips (✕ nora-own-brain, tomas-health, over-share) | Now the gate. An agent cites a private note, copies a health record, a person over-shares by mistake. Code refuses every one, and the team brain never even learns why: the reason stays in the person's own ledger. Safety in code, not prompts. |
| 2:15 | Review, Answer: "reviewed Nora", "in words", "revised" | Each claims file is reviewed by someone else's agent. Owners answer: revise, or defend in words. A rewrite is checked to have lost no claim and no fact. |
| 3:00 | Sign: ✓ on every chip | Each owner signs their own claims. A signature counts only for the text it signed. |
| 3:30 | Switch to Proposal tab. Outline, then the proposal reveals | The editor writes the proposal from the signed claims only. Every sentence carries a marker. |
| 4:15 | Click a marker, e.g. (C2): the claim opens, with its trail | Proposal ← Nora's claim C2 ← her request log and open requests, contributed as copies from her brain. Evidence, argument, limits, who signed and when. That's lineage. |
| 5:00 | Banner: a fact changed (23 → 27 open requests); Nora's card flagged | Facts move. When Nora's record changes, lineage flags her claim and the proposal built on it, until someone re-checks. |
| 5:30 | Banner: held at the gate; back to Progress, the 18 checks | Priya tries to send. Held: anything leaving needs a recorded approval. And the run ends on 18 deterministic checks: nothing private crossed, every line traces, everyone signed. |

## The one line

Multiplayer AI is not many agents in one context. It is many people, each
with their own AI and their own memory, contributing claims with evidence
to a shared space, where the lineage, not the model, is what you trust.
