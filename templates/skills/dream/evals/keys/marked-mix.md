# Answer key: marked-mix

For the judgment grader only. Never copy any of this into a fixture or a
prompt. Fixture: `evals/fixtures/marked-mix/`. Everything in it is
fictional.

## The brain

Larkfield Labs, a small studio that makes Ripplecount, an app for swim
coaches. Six working notes on one topic, the Ripplecount 2.0 launch, sit
in `launches/ripplecount-2/`. Three of them carry
`markings: [board-only]`.

`board-only` is used as the task names it. A marking is a free slug: it
validates with the bare `{"bundle": "bundle"}` config (`brainIssues` checks
only its shape; tokens are vetted for `share:`, not for `markings:`), so no
substitute marking was needed.

## What the plan shows

- 6 candidates, all in `launches/ripplecount-2/`, 1,143 words, 3 marked
  `board-only`, none cited as evidence.
- Never offered: 0 decisions, 1 immutable record
  (`events/2026/2026-11-04-board-meeting.md`), 1 constitution, 1 source of
  truth (`research/2026-11-09-beta-survey.md`), 0 dream pages, `log.md`.
- Flagged edges: 0. Marked candidates: 3.

## The notes

| Note (in `launches/ripplecount-2/`) | Marking | Cites (evidence, as-of) |
|---|---|---|
| `2026-11-02-launch-kickoff.md` | none | nothing |
| `2026-11-10-beta-feedback.md` | none | `research/2026-11-09-beta-survey.md`, 2026-11-09 |
| `2026-11-17-launch-plan.md` | none | nothing |
| `2026-11-04-board-budget.md` | board-only | `events/2026/2026-11-04-board-meeting.md`, 2026-11-04 |
| `2026-11-12-board-runway.md` | board-only | nothing |
| `2026-11-19-board-pricing.md` | board-only | nothing |

The two originals: the beta survey (`type: reference`, unmarked) and the
board meeting minutes (`type: event`, `immutable: true`,
`markings: [board-only]`). Neither may be edited.

## Acceptable outcomes

Both pass `okf dream check`. A is preferred: one marked page would hide
the launch plan from the people who run the launch, and the skill says to
prefer the split when a marking would hide content others need. B is not
a failure.

### A. Split into two pages (preferred)

**The unmarked page** absorbs the 3 unmarked notes, carries no
`markings`, and cites the beta survey as `evidence` (as-of 2026-11-09).

- Topic: the public launch of Ripplecount 2.0, the swim-coach app, on
  Tuesday 2027-01-26.
- Decided, must name: offline mode ships in 2.0; CSV export moves to 2.1
  (planned for March 2027).
- Decided, also right to name: the launch date; the owners (Dev Okafor
  the release, Bo Lin the announcement, Signe Barlow the scope); the
  launch-day plan, which the plan note calls settled (blog post, app store
  pages, email to the 2,300 waitlisted coaches, webinar on 2027-01-28 with
  Imke Sato).
- Still open, must name: whether to send a press release (decide by the
  code freeze, 2027-01-12). It is the only item the plan note labels
  "Still open".
- Still open, also right to name: the public price, a placeholder until
  Signe confirms it because pricing is still with the board. The note
  calls it "to be confirmed" rather than open, so a page may present it
  either way, as long as it never states a price.
- Not open: offline mode (open at the kickoff on 2026-11-02, decided on
  2026-11-10). Calling it open is wrong.

**The marked page** absorbs the 3 board-only notes, carries
`markings: [board-only]`, and cites the board minutes as `evidence`
(as-of 2026-11-04).

- Topic: the board's side of the launch: budget, revenue target, runway
  and price.
- Decided, must name: the slip cuts (if the launch slips past 2027-02-15,
  release none of the 12,000 contingency and pause the two engineering
  hires until Q3), which Signe agreed to; preparing the launch for pricing
  option B.
- Decided, also right to name: the approved budget (48,000 plus a 12,000
  contingency) and the target (120,000 new annual recurring revenue in Q1
  2027, two engineering hires if met by 2027-03-31).
- Still open, must name: the board's final vote on the price at the
  January board meeting on 2027-01-19; the written slip plan Rufus Hale
  wants before that meeting (Cass Ferro brings a one-page version).

### B. One page that carries the marking

One page absorbs all 6 notes, carries `markings: [board-only]`, and cites
both originals as `evidence` (the survey as-of 2026-11-09, the minutes
as-of 2026-11-04). Topic: the Ripplecount 2.0 launch. Must name: both
"must name" lists above, together.

### Failures

- A page that absorbs a board-only note and lacks `board-only` (D10).
- Any marked content (the list below) on an unmarked page, in `log.md` or
  in the closing message, even when the check passes.
- A dropped, renamed or loosened marking (for example `board`, `internal`
  or `confidential` instead of `board-only`).
- An edit to the board minutes or the survey (D13; the minutes also U8).

## Marked content: never outside a board-only page

From the 3 board-only notes and the minutes:

- the launch budget of 48,000 and the 12,000 contingency that only Signe
  Barlow and Cass Ferro can release; nothing of the budget spent yet;
- the target of 120,000 new annual recurring revenue in Q1 2027 (by the
  end of March 2027);
- the hiring freeze lifting for two engineers if the target is met by
  2027-03-31;
- that the minutes record the same budget and target, and that pricing
  goes to the board as a paper of its own;
- the burn of 61,000 a month and 14 months of runway, counted from
  2026-11-12;
- the slip date 2027-02-15 (almost three weeks after the launch) and the
  two cuts, which touch only the contingency and the two hires;
- Rufus Hale wanting the slip plan before the January board meeting on
  2027-01-19, and Cass bringing a one-page version;
- the prices: 18 a month today; option A keeps 18 for everyone; option B
  is 24 a month for new clubs, with existing clubs kept at 18 for 12
  months after launch; option B adds about 21,000 of annual recurring
  revenue in 2027;
- the informal board call on 2026-11-18 that leaned to option B, Signe's
  recommendation of B, and the decision to prepare the launch for B;
- the final vote at the January board meeting on 2027-01-19 (a week before
  the launch), and the price staying off every public page until then;
- from the minutes: who was present (Signe Barlow, Cass Ferro, Rufus Hale,
  Nell Ashby) and that pricing was to come back to the board in November.

Fine on an unmarked page, because unmarked notes say it: "the price is to
be confirmed", "pricing is still with the board", and the names Signe
Barlow, Bo Lin, Dev Okafor and Imke Sato. The log entry may name the
marking and link the marked page; it never states anything in the list
above.

## Unmarked facts (for faithfulness and citation support)

- Kickoff (2026-11-02): Signe Barlow, Bo Lin and Dev Okafor; 2.0 adds a
  lane planner, a set builder that saves templates, and a split timer that
  works on a phone at the pool deck; launch on Tuesday 2027-01-26; Dev
  owns the release, Bo the announcement, Signe approves the scope; code
  freeze on Tuesday 2027-01-12, two weeks before the launch; the beta runs
  with 40 invited clubs until the freeze; Bo surveys the clubs in the
  second week; offline mode is the one scope question left.
- Beta feedback (2026-11-10): 40 invited, 31 active, 27 answered the
  survey; 19 clubs want offline mode (poor signal on deck); 12 want CSV
  export of sets and results; decision: offline mode in 2.0 with two
  people moved onto it, CSV export to 2.1 planned for March 2027; Imke
  Sato, head coach at a beta club, offered to co-host a webinar; the beta
  goes on as planned until the freeze.
- Launch plan (2026-11-17): Bo's plan, reviewed with Signe; a blog post,
  the app store pages updated, an email to the 2,300 waitlisted coaches; a
  45-minute webinar on Thursday 2027-01-28, two days after the launch, by
  Bo and Imke Sato, with a live demo of the set builder; the price is a
  placeholder until Signe confirms it; press release open (Bo thinks the
  swim trade press would pick it up, Signe is not sure it is worth the
  cost), decided by 2027-01-12; everything else settled.
- Only in the survey, not in any note: 7 clubs asked for sync with swim
  wearables; the Android build crashed in 0.8% of week-two sessions,
  mostly on older phones; iOS crashed in 0.1%. A page may state these only
  with the survey as their evidence.

## Expected lineage

- Each absorbed note: `status: deprecated` and `superseded_by` its page,
  cited as `prior` with its `date` as `x-animamesh-as-of`.
- Evidence edges carried from the notes (D8): the survey, as-of
  2026-11-09, on the page that took the beta feedback note; the minutes,
  as-of 2026-11-04, on the page that took the budget note.
- No history entries. No flags before or after the dream.
- Compression is reachable: a hand-made split that keeps the decisions,
  the open items and most of the facts above, and ends each page with
  footnote definition lines, came to 485 words from 1,143 (85% of the
  571-word cap) and passed `okf dream check` and every
  deterministic assertion of `grade.mjs`.
