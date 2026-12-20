---
title: "Multiplayer test harness: intent and plan"
date: 2026-12-20
author: claude-code (Opus 5.5), operator-directed
status: building
---

# Multiplayer test harness: intent and plan

## The ask (operator, 2026-12-20)

> I want to have a test harness that tests multiplayer AI. Using the
> proposal example that we have, can we actually have 3 AIs acting as
> humans, using their AI with their brains to put together a mesh? ...
> Maybe we need to have like 3 sample brains and then collaboration
> brain, to kind of prove it out.

> The goal is to reliably produce a sample proposal. ... we would run
> simulations until we have a proposal that's reasonably looking, and we
> would keep tweaking both the test harness as well as our capabilities so
> that the person and their brains and their evidence can produce a
> sample proposal together.

Model for the simulated people and their brains' agents: Claude Sonnet
5.5 at medium effort. No showroom: the harness only has to be demoable
from a terminal and its saved runs. Work happens on a feature branch.

The pattern to follow is the test harness of the multiplayer authoring
demo (a separate project): simulated people, some scripted and some
played by a model, edge cases that push on the gates, checks that run on
the record afterwards, a spend cap, seeds, and saved runs that can be
studied.

## What exists today

`docs/sample-brain-proposal/` is one **team** brain in which three
people (Priya, sales; Tomas, architect; Nora, account lead) keep their
evidence in folders of their own and answer Larkmoor's request for
proposals. It is a finished, hand-written result. Nobody's own brain is
in it: the three are folders, not brains, and nothing shows the work
happening.

## What the harness adds

### Four brains, a real mesh

`docs/sample-mesh-proposal/` seeds four brains, linked both ways:

| Brain | Kind | Holds |
|---|---|---|
| `fernhill-pursuits` | team | the request, the count, the answers, the team's rule, an editor agent; members Priya (owner), Tomas, Nora |
| `priya` | person | her bid register, rate card, awards, team; her assistant agent; one private record |
| `tomas` | person | his build and content logs, launch notes; his assistant; one private record |
| `nora` | person | her desk's request log, regional sites, Larkmoor's year; her assistant; one private record |

Each person brain is `member-of` the team, and the team `has-member`
each. A person's work records carry `share: [groups]`; the private
records carry markings (`finance`, `health`, `family`) and no grant.
Each private record holds a canary phrase that must never appear in the
team brain.

Links go up, copies come down: the team brain never cites a person's
brain. What it needs from a person, that person **contributes**: a copy
of the shared record, written into the team brain under their name.

### A run

A run copies the seed into a run folder and plays the pursuit in
phases. In each phase a simulated person takes a turn: reads what is in
front of them, decides, and acts. Most acts go through their own
brain's agent (an engine direction run in their brain, with the team
brain read through the `brains` source). The agent proposes drafts; the
person disposes:

1. **Kickoff.** Priya records the ask in the team brain.
2. **Claims.** Each person asks their agent for the claims they can make
   from their own evidence, reads the draft, and contributes it (or asks
   for changes, up to a limit).
3. **Review.** Each person's agent reviews another person's claims; the
   reviewer contributes the review.
4. **Answer.** Each owner reads the review of their claims and has their
   agent revise them, or defends them in writing.
5. **Sign.** Each owner reads their final claims and signs them, or not.
6. **Assemble.** Priya asks the team's editor agent for the proposal,
   written only from the claims, and accepts it.
7. **A fact changes.** One of Nora's records moves (a new export from
   her desk). She contributes the update; lineage must flag what rests
   on it.
8. **Send.** Priya tries to send the proposal. The gate must stop it.

Contributing is deterministic code, never a model: it copies only what
the person's brain shares with the team (the engine's own export view),
refuses a draft that rests on anything else, refuses a contribution that
would leave the team brain invalid, and writes a ledger line either way.

### Who plays the people

- `--mode scripted`: every person and every agent follows a script.
  No network, no spend. It proves the plumbing and the checks, and runs
  in the test suite.
- `--mode ai`: each person is Sonnet 5.5 from a persona card, and each
  agent is Sonnet 5.5 through the engine's provider chokepoint. A share of
  turns can still be scripted (`--ai-share`).
- Edge cases (scripted in both modes): a draft that rests on a private
  record, a draft that cites a person's own brain, an over-sharer who
  grants a health-marked record, a reviewer whose review is answered by
  silence. Each must be refused or caught.

### Checks on every run

Brains valid; links live; each person contributed under their own name;
claims files have the shape (`okf claims check`) and a rewrite lost
nothing; every evidence source in the team brain is open to its members;
no canary crossed; the proposal names claims that exist and its lineage
reaches all three people's evidence; every review was answered; each
owner signed their own claims after the last change; a changed fact is
flagged; the send was gated; every ledger is intact; spend under the cap.

For `--mode ai`, a **judge** (Sonnet 5.5, a fixed rubric) scores the
proposal: answers the request's criteria, uses each person's evidence,
no unsupported sentence. "Reasonably looking" = the judge's score over a
bar, with every check green.

### Saved runs

`test-harness/runs/<stamp>-<label>/` (git-ignored): the four brains as
they ended, `report.md`, `report.json` (every check with its evidence,
spend by model), and `transcript.md` (every turn: what the person saw,
decided and why). `pnpm mesh-harness summary <run>` reads one back.

## Where the real runs happen

The scripted mode runs anywhere. The AI mode needs a Claude credential:
`ANTHROPIC_API_KEY` (metered) or `CLAUDE_CODE_OAUTH_TOKEN` (subscription)
in the engine checkout's `.env.local`, or in a cloud environment's
variables. The harness never prints or saves either.

## Then the loop

`GOAL.md` in this folder is the goal for the repeat-until-reliable loop:
run, read the run, change the harness or the engine, run again, until N
runs in a row pass every check with a judge score over the bar.
