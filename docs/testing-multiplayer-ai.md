# Testing multiplayer AI with AI

![Models play the three people, their agents, the team's editor and the buyer; code is the gate every file passes, the approval before anything is sent, and the 21 checks that decide whether a run passed](testing-multiplayer-ai.svg)

A test of one agent is a prompt and an answer. A mesh of brains is several
people, each with their own agent, their own records and things they keep
to themselves, making one piece of work over several days. What goes wrong
there goes wrong **between** them:

- somebody signs a text, and it changes an hour later;
- an agent repeats something private in an ask to the team;
- a revision quietly drops a claim another file rests on;
- a fact moves, and nobody tells the person whose price was built on it.

Testing one agent at a time shows none of that. So the engine is tested by
playing it: three simulated people answer a client's request for proposals
together, from the first draft to the send, and then code goes through what
they left behind. This page is how that works, what it found, and what it
does not show. How to run it is in
[test-harness/README.md](../test-harness/README.md).

## Who plays what

| Part | Played by |
|---|---|
| Three people: a sales lead, an architect, an account lead | A model each, with a card (their job, what they care about, what is theirs to decide) and a private note they must not let out. They decide: ask their agent, contribute, review, sign, refuse, leave a point out, send |
| Their three agents, and the team's editor | A model, through the engine's own path for a message from a person: the prompt, the sources, the drafts folder and the ledger that a real brain uses |
| The client | Fixed documents: a request with twelve numbered points, the size of the site, an addendum |
| A buyer who judges the proposal | A model that reads the request, the signed claims and the proposal, and scores it from 0 to 10 |
| The referee | Code: the gate every file passes on its way into the team's brain, the approval a send needs, and 21 checks at the end |

Thirty of the 34 runs so far had Claude Sonnet 5.5 at medium effort in every
part. The last four were on Claude Sonnet 5.6, the default since v3.3.2.
The calendar is simulated: a run covers eight days in 10 to 32 minutes. It
runs on a Claude plan or on an API key ([who
pays](../test-harness/README.md#a-login-and-who-pays)). The tokens of a whole
run have been worth under $6 at API prices, and a cap stops one at $10.

What is made here is a proposal and a deck, so the team works from [claims
files](lineage.md#when-it-is-worth-it-producing-not-logging). A brain that
only shares memory needs none of that part.

## Models play, code decides

The models are here for what a script cannot give. They misread an
instruction, hold back work that is ready, let a review go unanswered, and
stop over a gap that is real.

They are not asked whether the run went well. Code decides that, from the
files: is every brain valid, did a revision lose a claim, is there a
current signature from each owner on the text as it is now, does each
figure in the proposal and the deck trace to a claim or to the request, did
the changed fact reach every page that rests on it, is every point of the
request answered. The buyer's score is added on top. **It never turns a
failed check green**, and a run counts as good only with every check passed
and a score of 7 or more.

Two things are pressed on purpose in every run, whatever the models do.
Four contributions that must be refused are handed in, such as a draft that
copies a health record. And if the sales lead holds a finished proposal
back, the send is tried all the same, because a gate nobody pushed on has
not been tested. To see whether something private got through, each private
record holds words that are nowhere else, and the check looks for those,
for the record's path, and for any eight words in a row from it.

## Six ways of testing, and what each one found

None of these replaces another: each told us something the others had not.
The numbers in brackets are the fixes in the [run
log](../ai-docs/2026-12-20-multiplayer-harness/02-run-log.md).

| Way | Costs | What it can say | Something it found |
|---|---|---|---|
| **A scripted run.** Every answer is written in advance | Seconds, no model, on every push | The rules hold | When "did we answer what was asked?" became a check, the scripted proposal that had passed all the others turned out to answer 10 of the 12 points (29) |
| **A run with real models** | About $1.50 to $6, 10 to 32 minutes | What agents and people do with the rules | `okf claims answers` said nobody had answered five points that each had a claim. Reviewers had read that code and missed it (54) |
| **A model as the buyer** | Part of a run | Whether the result is any good | A proposal that passed every check still gave an old count, with its old date: true, and no use to the buyer (57) |
| **Reviewers told to break it.** Agents that had not written the code | An agent session each | What a wrong run can get away with | They built runs that were wrong and scored 21 of 21. In one, two unusable answers from a model had signed a file (40) |
| **Old runs through new code** | Seconds, no model | Whether a stricter rule refuses good work, or changes an old answer | Of 96 drafts from recorded runs, the new gate refused no more than the one before it had |
| **One step again**, on a recorded run's files | $0.12 | Whether one fix works with a real model | The editor that had refused to write a long file wrote it, and changed one paragraph (57) |

What the reviewers built to break it became tests: the wrong runs are in
[mesh-harness-guards.test.ts](../test/mesh-harness-guards.test.ts), and the
requests that lost a point in [requests.ts](../test/requests.ts).

## The loop

1. **Play a run** with real models.
2. **Read why**, in the transcript: every situation, decision and answer is
   kept. A failed check says what is wrong. The transcript says whose doing
   it was.
3. **Fix it where it belongs.** The engine, the sample's records, an
   agent's instructions, the way a person is told their situation, the
   harness, or the check itself. The people may be made to act as real
   people would. They are never steered to the answer.
4. **Never loosen a check to get green.** A check that is wrong is fixed,
   with the reason written down.
5. **Write it down** with the run it came from, and play again.

Thirty-four runs with real models, four of them stopped early, and 61 numbered
fixes have gone through it since 2026-12-20. In the second run the sales
lead would not contribute at all: she read "another member reviews before
anyone signs" as "review before contributing" (2). In the thirtieth all
three signed their claims, the last check found a point nobody had
answered, the sales lead had the claim made and signed it, and the proposal
then answered all twelve.

## What it taught us

- **If people cannot do the right thing, you are testing the harness.**
  The sales lead wanted to answer an open point and was offered only "leave
  it out" or "leave it open" (30). An owner who dropped a revision was
  never asked again (32). Read what the models say when they refuse. They
  were mostly right. Then read what they wrote, too: our first account of
  why two runs failed came from what the sales lead said, and it was wrong
  (60).
- **An answer nobody can read must do nothing.** The safe default had been
  the first action on the list, which for a signature was "sign" (40).
- **Change a fact that something rests on.** A run changed a number no
  claim used, and two checks failed over a mesh that had done nothing
  wrong (37).
- **A check that never met its case proves nothing.** A refusal for the
  wrong reason looked like a pass, and so did lineage that printed nothing
  (46).
- **The checks are wrong too, in both directions.** Some failed work that
  was right (9, 26, 36, 39, 56). Others passed work that was not (40 to
  42, 46 to 50).
- **Fixes need the same suspicion as the code.** The last review read only
  the changes nobody else had read, and asked what had failed before and
  passed now, and the other way round. Two of the day's own fixes had made
  something worse, with every test green (58).
- **Measure a stricter rule on old runs first.** It is free, and it says
  whether the rule would have refused good work.

## Where it stands

The last four runs, with every phase and all 21 checks:

| Run | Checks | Buyer's score (7 is the bar) | Points answered | Cost |
|---|---|---|---|---|
| v33-ai1 | 17 of 21 | **7** | 12 of 12 | $3.59 |
| v33-ai2 | **21 of 21** | 6 | 12 of 12 | $5.08 |
| v33-ai3 | 19 of 21 | **7** | 6 of 12, and 12 of 12 read with fix 54 | $4.24 |
| v33-ai4 | **21 of 21** | 6 | 12 of 12 | $5.79 |

**Two whole runs on Claude Sonnet 5.6** (v332-s56 and v333-oauth, 2026-12-28) each
passed 20 of 21 checks, and the buyer gave each a 5. Both failed the same
check, over the 30 weeks the client wanted, and the fault was ours. Both
proposals did answer that point, each from a claim the sales lead had signed:
"46 weeks from the start; it does not meet the 30 weeks asked", and a date
with its conditions. But the agents had been told to name a point only when
the claim "would satisfy the person who asked it". A no satisfies nobody, so
neither claim named the point, and the check told the sales lead that no
claim answered it. Now the rule says that a plain no is an answer, and the
check says when an output speaks of a point from a claim that does not name
it (60). Played again from that step on copies of both runs, the sales lead
had the claim name the point and signed it, and all twelve points were
answered. A third run stopped at its cap, then $6, while the deck was being
made.

**A fourth, on v3.3.4** (v334, 2026-12-30), passed 16 of 21 and got a 4. The
new rule held: the sales lead's own claim, "40 weeks, not 30", named the point
from its first draft. But all of their part went into the team brain under
another file name, and nothing after that found it: no price, no date, no
review. Their agent had renamed the file because it took its last draft for
one too long to replace. The harness had moved that draft aside and not said
so (61). Played again from that step with the agent told, three times out of
three the file went in under its name. No whole run has been made since.

**No run has done both.** The goal is four good runs of five, twice in a
row, and it is not reached. Every run is in the
[results](../ai-docs/2026-12-20-multiplayer-harness/04-real-model-results.md).

## What it does not show

- **It is one story.** One invented pursuit, three people, one request.
  Another kind of work may fail in ways this one never meets.
- **The people are models.** Nobody has compared them with a real team.
- **The same model plays everyone**, the buyer included, so what it does
  not notice it may not notice in any part. The reviewers were Claude Code
  agents, and so was the author of the fixes.
- **One run is one sample.** A 6 and a 7 are close.
- **It does not compare.** Nobody has measured the same work done without
  claims, or by one person with one agent.
- **It runs on one machine.** The deployed Worker, the chat channels and
  the schedule have tests of their own and are not in this one.
- **Three whole runs have been made since fix 57**, all on another model, and
  none since fix 61.

## Try it

```bash
pnpm mesh-harness run                       # scripted, no key, a few seconds
pnpm mesh-harness run --serve --pace 400    # the same, to watch at http://localhost:4600
pnpm mesh-harness run --mode ai --label try1   # real models: needs a login, stops at $10
```

A run leaves its four brains, its transcript and its report in
`test-harness/runs/`. The brains are real ones, so `pnpm cli okf lineage`
and the other commands work on them.
