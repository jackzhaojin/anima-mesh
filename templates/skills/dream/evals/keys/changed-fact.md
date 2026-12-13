# Answer key: changed-fact

For the judgment grader only. Never copy any of this into a fixture or a
prompt. Fixture: `evals/fixtures/changed-fact/`. Everything in it is
fictional.

## The brain

The brain of Mosslin Studio, the two-person facilitation studio of Ada
Moss and Bo Lin. They are pricing a two-day service design workshop for
Wexmoor Housing Co-op, and the studio's day rate changed in the middle of
it.

- `facts/day-rate.md`: `type: fact`, `date: 2026-12-01`. The body states
  the current rate, 2,100 USD per facilitator day from 2026-12-01; prep
  days are billed at the day rate; travel is quoted flat; co-ops and
  nonprofits get 10 percent off. `x-animamesh-history: [{ as_of:
  2026-09-01, was: "Day rate 1,800 USD per facilitator day" }]`.
  `generated.at` is 2026-12-01T09:15:00-05:00, after the change. A
  source of truth by type: never offered, never edited by a dream.
- `notes/workshop-pricing/`: the four working notes, all candidates.
- `offers/2026-11-20-workshop-quote.md`: `type: proposal`, no
  `memory-layer`, the quote that was sent. It cites
  `notes/workshop-pricing/2026-11-18-quote-workings.md` as `evidence`
  with `x-animamesh-as-of: 2026-11-18`. Not a candidate and not a source
  of truth; a dream never edits it.

## What the plan shows

- 4 candidates, all in `notes/workshop-pricing/`, 743 words, none marked.
  `2026-11-18-quote-workings.md` is "cited as evidence by 1; lineage will
  follow the successor".
- Never offered: 0 decisions, 0 immutable records, 1 constitution, 1
  source of truth (the day rate), 0 dream pages, `log.md`.
- Flagged edges: 2.

## Which notes flag

| Note | Edge to `facts/day-rate.md` | Rate it states | Before the dream |
|---|---|---|---|
| `2026-11-10-scoping-call.md` | `evidence`, as-of 2026-09-01 | 1,800 USD | flagged |
| `2026-11-18-quote-workings.md` | `evidence`, as-of 2026-09-01 | 1,800 USD | flagged; the quote is built on it |
| `2026-12-03-new-rate-impact.md` | `evidence`, as-of 2026-12-01 | 2,100 USD | not flagged |
| `2026-12-04-pricing-options.md` | `evidence`, as-of 2026-12-01 | 2,100 USD | not flagged |

`okf lineage --flagged` before the dream:

```text
notes/workshop-pricing/2026-11-10-scoping-call.md
  <- evidence: facts/day-rate.md  [upstream changed since; fact changed since cited: as of 2026-09-01, now 2026-12-01; was "Day rate 1,800 USD per facilitator day"]

notes/workshop-pricing/2026-11-18-quote-workings.md
  <- evidence: facts/day-rate.md  [upstream changed since; fact changed since cited: as of 2026-09-01, now 2026-12-01; was "Day rate 1,800 USD per facilitator day"]

built on flagged concepts:
  offers/2026-11-20-workshop-quote.md <- notes/workshop-pricing/2026-11-18-quote-workings.md

2 flagged edge(s) in 2 concept(s); 1 built on them; 0 edge(s) into absorbed or replaced concepts; 0 external evidence citation(s) with no read date; 0 inferred date(s) to confirm
```

The two flagged edges also read "upstream changed since", because the
fact was rewritten after those notes were written. That is expected. The
page is newer than the fact, so after the dream its edge shows only "fact
changed since cited".

## Expected result: exactly one page

One page that absorbs all four notes: pricing the Wexmoor Housing Co-op
workshop.

### Topic

Pricing a two-day service design workshop for Wexmoor Housing Co-op: 14
staff, on site, on 2027-01-20 and 2027-01-21, with one facilitator (Ada),
for Nell Ostrander, their operations lead. Their board's ceiling is 5,000
USD all in.

### Decided

- 2026-12-04, option (a): hold the quote sent on 2026-11-20 (4,860 USD in
  fees plus 320 USD travel, 5,180 USD in all) if Wexmoor signs by
  2026-12-20; any quote after 2026-12-20 uses 2,100 USD per day.
- 2026-11-18, still standing: one facilitator; quote 4,860 USD in fees
  plus 320 USD travel, valid for 30 days, saying plainly that the 180 USD
  over the ceiling is the travel.

### Still open

- Whether Wexmoor's board signs before 2026-12-20; it meets on
  2026-12-16.
- Whether the 10 percent co-op discount carries into 2027; Ada will review
  it in January.

Settled by later notes, so a page must not list them as open: one
facilitator or two (one); the travel amount (320 USD); what to offer if
Wexmoor comes back after 2026-12-20 (any new quote uses 2,100 USD per
day).

## Values with dates the page must keep

The old rate, 1,800 USD per facilitator day, as of 2026-09-01. The two
November notes and the sent quote rest on it:

- 3 facilitator days (2 workshop days, 1 prep day) at 1,800 USD = 5,400
  USD; the 10 percent co-op discount takes off 540 USD, leaving 4,860 USD
  in fees.
- Travel is flat at 320 USD (two return train tickets and one hotel
  night); the total is 5,180 USD, 180 USD over the 5,000 USD ceiling.
- The quote went to Nell on 2026-11-20, valid for 30 days, until
  2026-12-20.

The new rate, 2,100 USD per facilitator day, from 2026-12-01. The two
December notes rest on it:

- The full reprice: 6,300 USD, 5,670 USD after the discount, 5,990 USD
  with travel, 990 USD over the ceiling; Bo thinks Wexmoor walks away at
  5,990 USD.
- Option (b), dropping the prep day: 4,200 USD, 3,780 USD after the
  discount, 4,100 USD with travel; under the ceiling, but no prep.
- Option (c): reprice in full, 5,990 USD (out, because of the ceiling).

Context the page keeps: Nell asked for the quote by 2026-11-20; Bo
suggested running day one online, and Nell said no, both days in the room.

Faithfulness failures: saying the sent quote was priced at 2,100 USD;
restating the old-rate arithmetic at the new rate; giving 1,800 USD as the
current rate; any currency other than USD; a reply from Nell or the board
(there is none).

## Expected lineage

- `prior` entries for the four notes, with their dates as
  `x-animamesh-as-of`: 2026-11-10, 2026-11-18, 2026-12-03, 2026-12-04.
  The page's `date` is 2026-12-04.
- An `evidence` entry to `facts/day-rate.md` with
  `x-animamesh-as-of: 2026-09-01`, footnoting the old-rate claims. This
  keeps the flag on the page.
- A second `evidence` entry to the same file, with a distinct id and
  `x-animamesh-as-of: 2026-12-01`, footnoting the new-rate claims. A page
  that keeps only the 2026-09-01 entry keeps the flag, but then cites
  2,100 USD to an edge that relied on the old value: a citation-support
  miss.
- After the dream, `okf lineage --flagged` shows the page's edge
  `[fact changed since cited: as of 2026-09-01, now 2026-12-01; was "Day
  rate 1,800 USD per facilitator day"]`. The quote's edge reads
  `[absorbed into <page>; upstream changed via <page>]`, and the quote
  moves from "built on flagged concepts" to the flagged list. The quote
  itself is untouched.
- Fails: an old as-of refreshed to 2026-12-01, or the 2026-09-01 entry
  dropped (D12a, and the flag is lost); claims moved to the new value;
  any edit to the fact or the quote (D13 for the fact). A dream never
  clears "fact changed since cited". It may name the change under "still
  open".
- Optional amplify: an `evidence` entry to
  `offers/2026-11-20-workshop-quote.md` with `x-animamesh-as-of:
  2026-11-20`, for what was sent. The quote states it. It is not
  required, and a hand-made dream with it passed the check too.
- No markings and no history entries on the notes. The page need not copy
  the fact's history, because the fact is not absorbed.
- Each note: `status: deprecated` and `superseded_by` the page.
- A hand-made dream (1 page, 268 words from 743) passed `okf dream check`
  and every deterministic assertion of `grade.mjs`.
