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
| 2026-12-20T23:39Z to 23:55Z | try15 to try17: 18 of 18 twice. try14 filmed. |
| 2026-12-20T23:30Z | Version set to 3.3.0 (package, `ENGINE_VERSION`), CHANGELOG entry, this write-up. Not tagged. |

## Where it got to

The goal (4 of 5 good runs, twice) was **not reached** in the cloud
session; 18 of 18 checks was, twice. The runs climbed check by check:

- try2: 13 of 15 shown; no one would contribute in the right order.
- try5: every claims file, review and answer in the team brain.
- try7: all three claims files reviewed, answered and signed for the
  first time.
- try10: 16 of 18 checks. The only failures were the proposal and the
  send that follows it: Priya would not put a proposal with no price into
  the team brain.
- try12 and try14: the first proposals in the team brain, 17 of 18
  checks, judged 5 and 7 of 10 (try14 is filmed).
- try15 and try17: **every check passes (18 of 18)**, judged 6 and 5.

So the mesh now reliably gets to a traceable proposal; what it does not
yet do reliably is a proposal a buyer would score at 7 or more. The
judge's reasons are consistent across try12 to try17: no claim names who
leads the work (requirement 4.8), the price and the date are stated as
open or as Priya's word without a schedule, and internal notes reach the
buyer's text.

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
2. The judge's three reasons, in order: someone must claim who leads
   the work (4.8: Priya's or Tomas's records name the people; today no
   person's part covers it), the price and the date need a schedule
   behind them (Tomas's estimate in weeks), and the editor still lets a
   few internal notes into the proposal.
3. try16 shows a revision after signing can leave a file unsigned; an
   owner who fixes after a refused signature should be asked to sign
   again (the harness gives one second read today). **Found in local2
   (2026-12-21T00:46Z):** the owner did sign again; the agent had dated
   its fix hours ahead of the clock, so the signature read as older than
   the text. Fixed at the gate (run log, fix 20).
4. Consider the engine candidate above: let a direction run read the
   drafts it is asked to change.
5. Film the first good run (`pnpm mesh-harness record <run> --minutes 5`).

## After the merge: the first local runs (2026-12-21T00:46Z)

On the operator's laptop, on `main` at the merge: `pnpm verify` green
(989 tests and both Workers' suites, the storage case included), the
scripted run 18 of 18, and two real-model runs side by side. local1
passed every check and local2 missed one (fix 20); both were judged 5,
for the same three reasons as before. Replaying them showed the demo
screen hid most of a real run's conversation and never showed the checks
(fix 19); local1 was filmed again at 5 minutes with that fixed. The goal
is still not reached: the judge's three reasons are item 2 above, and no
run in either session has both every check and a 7. A third run, local3,
made after fix 20, passed every check on the path that failed local2 and
was judged 6. Three local runs: $8.56.

## With the deck: four runs on 2026-12-22, a fifth on 2026-12-26

Same people, models and key; new phases `deck` and `refresh`, 20 checks.
No run passed every check, and each one's failures are in the
[run log](02-run-log.md): fixes 21 to 28 for the first four, and an
entry of its own for the fifth.

| Run | Checks | Judge | Deck in the team brain | Why it stopped short | $ |
|---|---|---|---|---|---|
| deck-ai1 | 16 of 20 | none | no | no price to propose; the deck filed at the wrong path | 3.57 |
| deck-ai2 | 18 of 20 | 5 | yes, 13 pages, after one refusal | the price "for the logged work only"; five pages still cited the old record | 3.92 |
| deck-ai3 | 14 of 20 | 3 | no | a missing footnote used up Tomas's last round | 2.75 |
| deck-ai4 | 18 of 20 | 6 | no, refused twice over a true "0" | the gate's own fault (fix 28) | 4.37 |
| deck-ai5 | 19 of 20 | 6 | yes, 12 pages, after one refusal | three pages still rest on a claims file as it was before the change | 5.39 |

deck-ai1 and deck-ai2 ran side by side before fixes 21 to 25; deck-ai3
and deck-ai4 after those and before 26 to 28. deck-ai4 ended with a price
of 1,479,200 euros that adds up from Tomas's days and Priya's rates, a
date with its conditions, all three people signed, and a 14-page deck
written by the models that the corrected gate accepts as it stands.

**deck-ai5 is the first run since fix 28**, and the best so far. It is the
run folder `2026-12-26-030850-live-ai`, started 2026-12-26T03:08Z, 1,561
seconds. The models' own deck went into the team brain, 12 pages, with a
price of 1,478,400 euros. The one check that failed is "The changed fact
was carried through": pages 2, 9 and 11 of the deck still rest on the
record as it was. None of the three shows the number that changed. They
rest on Priya's claim Q3, whose source is Nora's whole claims file with no
claim named, so any change to that file flags them. Whether the check was
too broad there was left open that day. **Settled 2026-12-27: the check was
right and the source was vague.** A source that stands on a claims file now
has to name the claims it took (fix 35). The run stands as scored, 19 of
20.

What the judge still asks for: named leads (4.8), which nobody claims
although Tomas's and Nora's records would carry it, and no notes to the
team left in the buyer's text. Of deck-ai5 it says the proposal reads as a
list of limits, and never says how the 30 weeks will be met.

Local runs to that point, three nights: eight, $28.56.

## With the last check: 21 checks

The check `request_answered` was added on 2026-12-26: is every point of the
client's request answered, or left out on purpose by a person?

| Run | Checks | Judge | Points answered | Why it stopped short | $ |
|---|---|---|---|---|---|
| request-ai1 | 19 of 21 | 6 | 11 of 12 | nobody had claimed who leads the work (4.8); one review never answered | 4.56 |
| v33-ai1 | 17 of 21 | **7** | 12 of 12 | the fact that changed was one nobody had claimed; the deck cited a person's word as evidence; one false alarm | 3.59 |
| v33-ai2 | **21 of 21** | 6 | 12 of 12 | the text is stronger than its claims in two places, and leaves the freeze and the date unreconciled | 5.08 |
| v33-ai3 | 19 of 21 | **7** | 6 of 12, and 12 of 12 read with fix 54 | both misses were the harness's and the engine's own: fixes 54 and 56 | 4.24 |
| v33-ai4 | **21 of 21** | 6 | 12 of 12, one of them claimed and signed at the last check | the proposal kept an old count, with its old date: fix 57 | 5.79 |

v33-ai1 is the first run after fixes 30 to 36, which came from reading why
people had passed, refused or held in every run before it. v33-ai2 is the
first after 37 to 46, and **the first run with the deck to pass every
check**; v33-ai4 is the second. v33-ai1 and v33-ai3 are the first with the
deck to be judged 7, the bar.

**What this says, and what it does not.** All four runs of this day ended
with a proposal and a deck in the team brain, three signed claims files
under them, and every point of the request answered. None passed every
check and was judged at the bar in the same run, and the goal (four good
runs of five, twice) is not reached. The judge is a model too, and one run is one sample: 6 and 7
are close. What it marks down is no longer a missing price or a missing
name. It is a sentence that says a little more than its claim, and risks
that are stated and not resolved.

No run had been made after fix 57 when this was written; it was tried on the one step it is
about. The four runs of this day cost $18.70, and that step $0.12.

## 2026-12-28: the first run on Claude Sonnet 5.6

One run, on engine v3.3.2, medium effort, `anthropic-api-key` (run folder
`2026-12-28-163425-v332-s56`). It starts a series of its own.

| Run | Checks | Judge | Points answered | What it showed | Cost |
|---|---|---|---|---|---|
| v332-s56 | 20 of 21 | 5 | 11 of 12, 4.3 open | below | $5.66 |

66 calls in 29 minutes, none failed and no answer unusable. 1.4 million
tokens in and 285,000 out, more out than any of the four runs of the day
before (159,000 to 253,000).

- **The point it missed was handled, and not recorded.** At the last check
  Priya asked her agent for a claim committing to the 30 weeks of point 4.3.
  The agent wrote none: the estimate says 46 weeks, and Q11, which she had
  signed, says so. The proposal says the 30 weeks are not met. Asked again,
  she passed, so no claim names 4.3 and nobody left it out by name.
- **What the judge marked down** is limits carried word for word into the
  buyer's text ("this is not a complete or firm estimate"), so that it reads
  as an audit of the team's own evidence. It gave 8 for faithfulness, where
  the four runs of the day before got 5 to 7.
- **One run is one sample.** It says 5.6 can play every part. It does not say
  5.6 plays them better or worse than 5.5.

## 2026-12-28: the first run through the Agent SDK, on a subscription

One run, medium effort, Claude Sonnet 5.6, `claude-agent-sdk` on a
subscription token (run folder `2026-12-28-210818-v333-oauth`). It was played
on commit `a9f9259`, before the rest of v3.3.3.

| Run | Checks | Judge | Points answered | What it showed | Size at API prices |
|---|---|---|---|---|---|
| v333-oauth | 20 of 21 | 5 | 11 of 12, 4.3 open | below | $7.37, of which $2.30 for a cache nobody read |

59 calls in 29 minutes, none failed and no answer unusable. 1.15 million
tokens in and 277,000 out.

- **The way in works.** The run folder was searched for the signed-in user's
  e-mail address, the real date and both credentials. None is in anything
  saved of what a person or an agent was told, said or wrote.
- **The Agent SDK cached every prompt and read none of it back.** Each call is
  a session of its own. On the token the cache is kept for an hour, at twice
  the price of plain input; on a key for five minutes, at 1.25 times. The
  harness turns it off since v3.3.3. Checked on one prompt of 11,000 tokens on
  each login: all of it plain input, none written.
- **It also made calls nobody counted.** With no title given, the CLI may send
  the whole prompt to Claude Haiku 4.5 to make up a name for the session. The
  figures above leave that out: at most about $1.15 more, had every call done
  it. A title is given since v3.3.3, and the second call is gone.
- **Point 4.3 again.** As in v332-s56, the agent would not write a claim for 30
  weeks (the work takes 32 to 35 in sequence, and six of seven rebuilds ran
  late), the proposal said so, and Priya would not call the point "left out on
  purpose". Her reason both times: the date is hers to set, and there is still
  time to back it. She is offered only that or "leave it open", and neither is
  what she did. Two of two on 5.6 is a pattern worth fixing, and what to offer
  her is not settled.
- **What the judge marked down** is again the team's own caveats in the
  buyer's text, and a date that rests on sixteen people nobody has reserved.

### The same day, on the code of v3.3.3: stopped at the cap

`v333-final` (run folder `2026-12-28-214433-v333-final`, commit `4fab091`),
the same model, effort and login, with the cap at its default of $6.

64 calls in 32 minutes, none failed. It stopped at $6.03 with the deck sent
back once, so there is no deck, no changed fact, no last check, no send and no
judge's score. Eight checks failed: seven for what was never reached or for
the cap itself, and one for something real. Priya's revised claims lost a
source (`rewrites_kept`, K4), and she contributed and signed them.

- **The money went on rewrites.** 22 agent turns before the deck was sent back,
  where the run before had 13 up to its accepted deck: the people asked for more
  changes, and the gate refused three files (a claim with no evidence line, a
  retired claim without its lines, a date on a slide that no claim holds). The
  login and the fixes had no part in it: with no cache and no second model,
  every token was plain input or output.
- **$6 was too low for a run on 5.6**, and a run that stops has spent it all the
  same. The default is $10 since v3.3.3.
- **Point 4.3 was claimed this time**, with the date and its limits, and
  signed. So 5.6 does not always end where the two runs above did.

### 2026-12-30: why point 4.3 failed, corrected

The two sections above say the sales lead had no choice that fitted, after an
agent refused to write a claim for 30 weeks. That was read from the
decisions. The files say something else:

| Run | The claim, signed by Priya | What the proposal said of 4.3 | Its Serves line |
|---|---|---|---|
| v332-s56 | Q11: 46 weeks from the start; "it does not meet the 30 weeks asked" | "Not met: 46 weeks, 29 November 2027 (Q11)" | 5.3 |
| v333-oauth | Q15: go-live by 9 August 2027, on seven conditions | "See The date; this is not yet fully answered (Q15)" | 4.5 |

So the point was answered twice, and named by neither claim, and Priya was told
that no claim of hers answered it. Fix 60 in the [run log](02-run-log.md).

The last check was played again from its start with real models, on copies of
the brains those runs left and with the new rule in the agents' instructions:

| Copy of | Open | What Priya did | After | Calls, at API prices |
|---|---|---|---|---|
| v332-s56 | 4.3 | had Q11 name it ("the answer is no") and signed again | 12 of 12 | 4, $0.32 |
| v333-oauth | 4.3 | had Q15 name it and signed again | 12 of 12 | 4, $0.34 |
| v333-final | 4.1, 4.6 | did not take the claims on offer, which were about those points and answered neither; had two new ones made | 12 of 12 | 12, $1.09 |

### 2026-12-30: v334, on the code of v3.3.4 but for fix 61

Run folder `2026-12-30-173349-v334`, commit `e0768c7`, Sonnet 5.6 at medium
effort on a subscription.

| Run | Checks | Judge | Points answered | What it showed | Size at API prices |
|---|---|---|---|---|---|
| v334 | 16 of 21 | 4 | 5 of 12 | the sales lead's part under a name nobody looked for | $5.52 |

76 calls in 31 minutes, none failed. The five misses are one: Priya's claims
went in as `qualifications-claims-q1.md`. So nobody reviewed them, the proposal
and the deck have no price, date or experience, and seven points were open.

- **Why the name.** In her third round her agent wrote: "I used a new filename
  because the old draft appears to be over 12,000 characters, too long to
  overwrite." That is an engine rule about drafts a run was shown only a part
  of. Here the harness had moved the old draft aside and passed it whole, and
  said so for the files it asks to have revised, but not for the agent's own
  last draft. The same words are in v333-final. Sonnet 5.6 writes longer files
  than 5.5 did, so it meets the rule more often. Fix 61.
- **Fix 60 held.** Q10, "live on 2027-10-18, 40 weeks from a start on
  2027-01-11, and we do not offer 30 weeks", named 4.3 when it was first
  written. At the last check Priya was offered it, with the claims for the six
  other open points, and took them all. The gate then refused the proposal,
  because it rested on a claims file that is not one of the three.
- **Played again**, only her claims, three times on the brains as they were
  before her turn: 3 of 3 under the right name, 21 calls, $1.80. No agent spoke
  of the length.
