# Keeping claims good over time

A claims file is not finished when it is written. Facts change, people
correct what they said, a new output wants the same claims, and someone
has to say yes before anything leaves. This is the standing job: keep
every claim true to its evidence, and keep every yes attached to the
words it was given for.

## When to look

| What happened | What to do |
|---|---|
| `okf lineage --flagged` names the claims file: "fact changed since cited", "upstream changed since" | Reread that evidence. Rework the claims that rest on it (below). |
| A person corrects or adds a fact | Record it as evidence first, with them as `author` and a date. Then the claims. Never patch a claim from something said in passing. |
| A new output is wanted from the same claims | It names the claims it takes (`x-animamesh-claims`). If it needs a claim that is not there, the claim is written first. |
| A new ask, a different purpose | A new claims file on the same evidence. Do not stretch the old file to serve two asks. |
| The request changed: an answer to a question, an addendum, a new date | Bring the request's own file up to date first, then `node <this skill>/scripts/answers.mjs <request> <output>`: a point that is new, or that a claim no longer answers, shows up as open. |
| Something is about to leave the brain | Every point of the request is answered or left out on purpose (`request.md`), and every claim it names is whole, reviewed and signed off by the people it concerns (below). |
| Nothing, for a while | `node <this skill>/scripts/plan.mjs`: incomplete claims, outputs that name no claims. `okf lineage --claims <file>`: claims nobody uses, claims that read unknown. |

## When the evidence under a claim changes

1. **Find what rests on it.** `okf lineage --claims <claims file>` shows
   each claim's footnotes, and `used by:` shows the outputs that took it.
   `okf lineage --flagged` lists what is built on the flagged file.
2. **Reread the evidence, then the claim.** Three outcomes:
   - *The claim still holds as written.* Move the edge's
     `x-animamesh-as-of` (and `last_modified`, if it has one) to the
     evidence's new date. Say so in the log. Nothing else changes.
   - *The claim holds with a new number, date or limit.* Change it, and
     rework the Argument and Limits to match.
   - *The claim no longer holds.* It is retired: keep the heading and id,
     and write `Retired: <date>, <why>` under it. Never delete a claim an
     output has used, and never reuse its id.
3. **A changed claim has lost its yes.** A person confirmed the old
   words. Replace its `Confirmed:` line with what is true now:
   `Confirmed: not yet. Changed 2026-02-21 (was 148,200, confirmed by
   Ana 2026-02-02 and Ben 2026-02-03).`
4. **The file was rewritten, so say so.** Set `generated` to you and now.
   Two things follow, and both should: every `verified` event from before
   stops counting, and every output that cites the file is flagged
   "upstream changed since".
5. **Check the shape:** `node <this skill>/scripts/check.mjs <path> --shape`.
   The full check compares with the version before and would call a
   corrected number a loss; `--shape` skips that comparison.
   `generated` only ever moves forward: never remove it or date it back.
6. **Review the changed claims** (`review.md`), then take them to the
   people who must sign.
7. **The outputs.** Each output that used a changed claim is reworked
   from the claims, never patched by hand, and one that already left is
   not edited: a correction is a new output that cites the new claim.

## Signing off, with more than one person

A shared brain (a household, a team, a company) has several people whose
facts are in it. Each can vouch for their own.

**Who signs what.** Read it off the lineage. A claim whose evidence
carries `author: human:<id>`, or sits in a record that person contributed,
is theirs to confirm. A claim that adds up facts from two people needs
both. A claim that rests only on a record neither wrote (a bank's
statement, an issuer's page) needs someone to have read it, and either
may.

**How a person signs.**

- *One claim.* A `Confirmed:` line under it, naming who and when:
  `Confirmed: Ana 2026-02-02; Ben 2026-02-03`. You write that line only
  when that person said yes to this wording: here, in this session, or in
  a message recorded as a source with them as `author`. Never on their
  behalf, and never because the other person said they would agree.
- *The whole file.* A `verified` event in the frontmatter per person:
  `verified: [{ by: human:ana, at: 2026-02-02T19:10:00-05:00, note: "read T1 to T4" }]`.
  The engine counts it toward trust only while it is at or after
  `generated.at`. Rewrite the file and it stops counting.
- *The output leaving.* Sending, filing and publishing are external
  actions and always go through the approval gate, where a member with
  the approver or owner role decides.

**How to ask.** Do not hand a person the whole file. Give them what is
theirs: the claims that rest on their facts, each with its evidence line
and argument, what changed since they last said yes, and the question
"is this right, as worded?". Record their answer where they gave it.

**What code does and does not hold.** The engine knows who the members
are and warns on a name that is not one. It counts a `verified` event
only while it is current. It gates every external action. It does not
require two approvals for one gate, and it does not read `Confirmed:`
lines. "Both of us sign before it is filed" is a rule the brain states in
words, in its own instructions, and you hold to it.

## Worked example: a joint tax return

All fictional, and runnable: the engine's `docs/sample-brain-household`
is this brain, frozen at the moment the correction arrives. Ana and Ben
Ortiz keep a household brain (a `group` brain with two members). The ask,
from both: put together what goes on the 2025 joint return, so each can
check their own part before it is filed.

**Evidence**, each written for no purpose and reusable next year:

- `taxes/2025/wages-ana.md`: Ana's wage statement, 91,000, and her word
  that she had one employer all year. Ana put it in.
- `taxes/2025/wages-ben.md`: Ben's wage statement, 57,200, and the same
  from him.
- `taxes/2025/gifts.md`: four donation receipts, 3,150 in all. Ben keeps
  the receipts.
- The preparer's checklist (`guidance`): a statement per employer, a
  receipt per gift.

**Claims**, in `taxes/2025/return-claims.md`:

```markdown
## T1. Our wages for 2025 total 148,200

- Evidence: Ana's wage statement shows 91,000,[^wages-ana] and Ben's
  shows 57,200.[^wages-ben] Each of us had one employer all
  year.[^wages-ana][^wages-ben]
- Argument: one employer each means one statement each, so the two
  figures added together are all of our wages, with nothing counted
  twice.
- Limits: as the statements stood on 2026-01-30. A corrected statement
  changes the total. That there was no second employer is each person's
  own word.
- Serves: the wages line of the federal return and of the state
  return.[^ask]
- Confirmed: Ana 2026-02-02; Ben 2026-02-03

## T2. We gave 3,150 to charity in 2025

- Evidence: four gifts with a receipt each, 3,150 in all.[^gifts]
- Argument: the preparer's checklist asks for a receipt for every gift
  we want counted,[^checklist] so the total counts the four gifts that
  have one and no others.
- Limits: gifts with a receipt. Anything given in cash without one is
  left out.
- Serves: the gifts line of the federal return.[^ask]
- Confirmed: Ben 2026-02-03
```

T1 adds up facts from two people, so both sign. T2 rests on receipts Ben
keeps, so Ben signs. Each added a `verified` event after reading the
whole file.

**A second agent, before anyone signed.** Ben asked his own agent to go
through the claims against the evidence (`review.md`). It found a
transposed figure (421 where the bank's statement says 412) and two
claims with no limits. All three were fixed that day, and the review is
kept in the brain as a record, cited by the claims as `guidance`. A
second reader who did not write the claims is how a wrong number is
caught before it is on two returns.

**Outputs**, several, all from the same claims: the federal worksheet
(`x-animamesh-claims: [T1, T2, T3, T4]`), the state worksheet
(`[T1, T3]`), and the note to the preparer (`[T1, T2, T3, T4]`). One set
of claims, many outputs.

**Then a fact changes.** On 2026-02-20 Ana's employer issues a corrected
statement: 92,400. Ana updates `wages-ana.md` in place, with the old
value kept in its history.

- `okf lineage --flagged` names the claims file: "fact changed since
  cited: as of 2026-01-28, now 2026-02-20; was 91,000", and lists the
  three outputs built on it.
- `okf claims report taxes/2025/return-claims.md` shows T1 rests on it
  and is used by all three outputs. T2 does not rest on it.
- T1 becomes "Our wages for 2025 total 149,600", with the evidence line
  and the limit's date moved. Its Confirmed line now reads `not yet.
  Changed 2026-02-21 (was 148,200, confirmed by Ana 2026-02-02 and Ben
  2026-02-03)`. T2 is untouched and Ben's yes on it stands.
- `generated` moves, so both `verified` events stop counting and all
  three outputs are flagged.
- The reviewer looks at T1 only. Ana and Ben are each shown T1, the
  corrected statement and the old number, and each says yes again.
- The three outputs are reworked from the claims and flagged no more.
  Filing waits at the gate for an approver.

Nobody reread the whole return. The change touched one fact, one claim,
three outputs and two signatures, and the brain can say which.
