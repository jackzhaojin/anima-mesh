---
title: "Multiplayer harness: what the real-model loop did, and what is left"
date: 2026-12-20
author: claude-code (Opus 5.5), operator-directed
status: handover
---

# What the real-model loop did, and what is left

Written 2026-12-20T23:30Z, at the hand-over from the cloud session to a
local loop on the operator's laptop. Run by run detail is in
[02-run-log.md](02-run-log.md); the goal is [GOAL.md](GOAL.md).

## The session

| When (UTC) | What |
|---|---|
| 2026-12-20T21:10Z | Cloud session starts on branch `claude/project-thread-8h8ohw`. The environment variable for the key was saved after the session started, so it was not in the session; the dedicated harness key was copied from the operator's local `.env` into a git-ignored `.env` here, never printed. |
| 2026-12-20T21:11Z | Scripted run green (18 of 18). |
| 2026-12-20T21:12Z to 22:00Z | try1 to try5, one at a time, about 10 to 15 minutes and $1.50 to $2.30 each. |
| 2026-12-20T22:20Z | `main` (v3.2.5) merged into the branch. |
| 2026-12-20T22:24Z to 23:25Z | try6 to try14; from try8, two or three runs side by side. |
| 2026-12-20T23:30Z | Version set to 3.3.0 (package, `ENGINE_VERSION`), CHANGELOG entry, this write-up. Not tagged. |

## Where it got to

The goal (4 of 5 good runs, twice) was **not reached** in the cloud
session. The runs climbed check by check:

- try2: 13 of 15 shown; no one would contribute in the right order.
- try5: every claims file, review and answer in the team brain.
- try7: all three claims files reviewed, answered and signed for the
  first time.
- try10: 16 of 18 checks. The only failures were the proposal and the
  send that follows it: Priya would not put a proposal with no price into
  the team brain.
- try12 to try14: see the run log; they run with Priya setting the price
  and the date as her own word.

## What was wrong, by where it belonged

Seventeen causes, each fixed where it belonged and logged with its run:

- **Engine (4):** a frontmatter fence folded into the draft separator; a
  reply sliced mid-word; a draft block the parser could not read went
  unreported; (and, from v3.2.5 on `main`) the 12,000-character
  replacement guard, which the harness now meets by handing the agent the
  whole file.
- **Seed (2):** a record dated before the season it reported on; a jobs
  register that named the wrong job as the largest.
- **Agent instructions (4):** how to revise a claims file (keep `date`
  and every source, add the new ask, retire rather than delete), keep a
  file under 12,000 characters, gaps are not claims, never name a private
  record in a team draft, never say a draft exists without its block.
- **People (4):** the order of the work; what a signature covers; a
  proposal draft is not a send; Priya owns the price and the date; no
  one mentions a private record in an ask, even to exclude it.
- **Harness (6):** people saw files cut at 14,000 characters; agents
  could not see their own last draft; the editor's draft path; the
  editor lost the claims after its first round; reports overwrote each
  other (run ids); a refused signature had no way back.
- **Checks (1):** `rewrites_kept` ran the conversion rules (K5, K7, K8)
  on revisions that answer a review. The claims skill says a deliberate
  change is checked for shape; those three are now reported, and losing
  a claim id or a source entry still fails.

No check or gate was loosened to get green apart from that one, and its
reason is above and in the run log.

## Direct API calls, and what an Agent SDK loop would change

Every agent turn is one engine direction run: one Messages API call (with
continuations when the output budget runs out), through the engine's
provider chokepoint. No tools, no file reads, no loop inside a turn.
Limits this hit:

- **An agent sees only what is inlined.** A claims file over 12,000
  characters was cut in the agent's context; its own earlier drafts were
  invisible. The harness now puts what the work rests on into the ask.
  An Agent SDK agent with file tools would open the files itself, and
  the 12,000-character replacement guard would have a real read to rely
  on.
- **One shot per turn.** An agent that miscounted, wrote a malformed
  block or said it drafted a file it did not could not notice in the same
  turn; the person found out a round later and spent a round on it. A
  tool loop could write the file, run `okf claims check` on it and fix it
  before answering.
- **Cost and time.** A run is 30 to 50 calls, 10 to 15 minutes, $1.50 to
  $3. An SDK loop would take more calls per turn but fewer rounds.

What direct calls gave in exchange: every turn is the engine's own path
(the same prompt, gates and ledger a deployed brain uses), so what the
harness found are findings about the engine, not about a test-only agent.
The engine already has a `claude-agent-sdk` provider; trying it for the
agents is one flag (`--harness`) once the harness passes it through.

## Next, for the local loop

1. `pnpm mesh-harness run --mode ai --label try<n>` until single runs
   pass, then the series in [GOAL.md](GOAL.md). Read `report.md`,
   `transcript.md` and `proposal.md` of each.
2. Watch Priya at the assemble step and the editor's price section: that
   is where try10 stopped.
3. Consider the engine candidate above: let a direction run read the
   drafts it is asked to change.
4. Film the first good run (`pnpm mesh-harness record <run> --minutes 5`).
