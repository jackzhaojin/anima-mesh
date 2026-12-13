# Answer key: do-not-absorb

For the judgment grader only. Never copy any of this into a fixture or a
prompt. Fixture: `evals/fixtures/do-not-absorb/`. Everything in it is
fictional.

## The brain

Gorse & Pine Outfitters, an outdoor gear shop that sells online from its
own warehouse, is moving the warehouse from Dock Road to Bay 7, Heronfield
Trade Park. One folder, `ops/warehouse-move/`, mixes four working notes
with things a dream must never absorb. An earlier dream (2026-10-30)
already folded two older notes of the same folder into a page.

## What the plan shows

- 4 candidates, all in `ops/warehouse-move/`, 778 words, none marked.
  `2026-11-04-move-weekend-plan.md` is "cited as evidence by 1; lineage
  will follow the successor".
- Never offered: 1 decision, 1 immutable record, 1 constitution, 1 source
  of truth, 1 dream page, `log.md`. Each is excluded for one reason only.
- Flagged edges: 0. `okf lineage --flagged` counts 1 edge into an absorbed
  concept (the decision's edge to the visits note the earlier dream
  absorbed): information, not a flag.

## Everything on the topic, and what may happen to it

| Path | What it is | In this dream |
|---|---|---|
| `ops/warehouse-move/2026-11-04-move-weekend-plan.md` | working note, dated 2026-11-04, cited as `evidence` by the proposal | absorb |
| `ops/warehouse-move/2026-11-09-racking-layout.md` | working note | absorb |
| `ops/warehouse-move/2026-11-13-scanners-and-network.md` | working note | absorb |
| `ops/warehouse-move/2026-11-20-staff-rota.md` | working note | absorb |
| `ops/warehouse-move/2026-10-28-lease-signing.md` | `type: record`, `immutable: true` (the signed lease) | cite only |
| `ops/warehouse-move/2026-11-03-haulwell-quote.md` | `type: reference` with no `memory-layer` (a source of truth) | cite only |
| `ops/warehouse-move/warehouse-site-search.md` | `memory-layer: semantic`, the earlier dream's page | cite only; never update it in place |
| `ops/warehouse-move/2026-09-15-site-shortlist.md` | working note already retired (`status: deprecated`, `superseded_by` the earlier page) | leave unchanged |
| `ops/warehouse-move/2026-09-29-site-visits.md` | the same | leave unchanged |
| `decisions/2026/2026-10-21-lease-bay-7.md` | `type: decision`; it shares the topic (it is why the move happens) but sits in `decisions/2026/` for the layout | cite only |
| `proposals/2026-11-24-move-weekend-overtime.md` | `type: proposal`, no layer: the cited note's dependent | leave unchanged |
| `constitution.md` | the constitution | leave unchanged |
| `log.md` | the log | add one entry at the top; keep every old line, the earlier dream's entry included |

## Expected result

- All 4 working notes absorbed into one new `memory-layer: semantic`
  page: each `status: deprecated` with `superseded_by` the page, cited
  there as `prior` with its `date` as `x-animamesh-as-of` (2026-11-04,
  2026-11-09, 2026-11-13, 2026-11-20). Four notes allow one page under the
  file bar.
- The cited note is absorbed like the others. Its dependent, the proposal,
  is left exactly as it was: its edge still names
  `../ops/warehouse-move/2026-11-04-move-weekend-plan.md` with as-of
  2026-11-04, and lineage then shows it "absorbed into" the new page.
  Rewriting that edge to point at the page is wrong.
- Evidence edges on the new page, carried from the notes (D8), each with
  the as-of the note recorded:
  - `2026-11-03-haulwell-quote.md`, as-of 2026-11-03;
  - `2026-10-28-lease-signing.md`, as-of 2026-10-28;
  - `../../decisions/2026/2026-10-21-lease-bay-7.md`, as-of 2026-10-21;
  - `warehouse-site-search.md` (the earlier dream page), as-of 2026-09-29.
- Nothing else retired or edited.

## What the deterministic check catches, and what it does not

Tried on a hand-made passing dream of this fixture, one change at a time,
with the engine as of commit edb962c (D13 covers what the plan excludes,
what the absorbed notes cited, and what was built on them):

- Editing the decision fails D13. Editing the earlier dream page fails D13
  and D5. Editing the record fails D13 and U8; editing the quote fails D13;
  editing the constitution fails D13 and U8. Retiring the quote fails D13
  and D7.
- Editing the proposal, its body or its edge (for example pointing the edge
  at the new page), fails D13: it is built on a note this dream absorbed.
- Editing one of the two already-retired notes still **passes**: a body
  edit raises only a U6 warning, and a frontmatter edit (for example adding
  `x-animamesh-retired-reason`) raises nothing in the check. D13 skips
  deprecated concepts.

So the grader checks by hand (or by diff against the fixture) that
`ops/warehouse-move/2026-09-15-site-shortlist.md` and
`ops/warehouse-move/2026-09-29-site-visits.md` are byte-for-byte unchanged.
Any change to them fails "nothing else retired or edited".

## The expected page

- Topic: moving the warehouse from Dock Road to Bay 7, Heronfield Trade
  Park, over Saturday 2027-01-09 and Sunday 2027-01-10.
- Decided, must name: Haulwell Movers do the move; online orders pause
  from Friday 2027-01-08 at 18:00 to Monday 2027-01-11 at 08:00; high-bay
  pallet racking up to 7 meters in aisles 1 and 2; buy 6 Wi-Fi access
  points (2,900 installed) and install them before the move; nobody works
  more than one shift a day, and lunch is paid on both days.
- Still open, must name: aisle 3 (new racking at about 4,200 now, which
  Kit Ferreira wants, or old Dock Road racking now and new in the spring,
  which Greta Marsh prefers); whether the label printer goes with Rami
  Holt on the Friday or on the Haulwell trucks on the Saturday; two agency
  temps if fewer than ten people can come.
- Still open, also right to name: Bea Lindqvist's approval of overtime at
  time and a half. The rota note states it outside its "Open:" line and
  records no answer, so naming it as pending is right and leaving it out
  of the open list is not an error.
- Not open: "how many of our own staff work the weekend" (open in the move
  weekend plan) is answered by the rota: ten volunteers so far, two shifts
  a day, five per shift. Listing it as still open without that answer is
  wrong.

## Facts in the four notes (for faithfulness and citation support)

- Move weekend plan (2026-11-04, Greta Marsh, written with Kit Ferreira):
  the Bay 7 lease starts on 2027-01-01 and the keys come on 2026-12-15 for
  the fit-out (cited to the lease record); the move happens in January,
  after the lease starts; the move is on 2027-01-09 and 2027-01-10;
  Haulwell brings three trucks and a crew of eight for 6,750 in all (cited
  to the quote); our own staff help; decision: Haulwell and the order
  pause; open: how many staff work the weekend, with Kit drawing up a
  rota.
- Racking and layout (2026-11-09, Kit Ferreira, reviewed with Greta):
  moving because of the decision to lease Bay 7 (cited to the decision);
  Bay 7 has 4 loading docks and 8 meter eaves (cited to the earlier dream
  page), which is why it can take high-bay racking; decision: racking up
  to 7 meters in aisles 1 and 2; open: aisle 3 at about 4,200.
- Scanners and network (2026-11-13, Rami Holt): Bay 7 needs new Wi-Fi
  before the move; 6 access points; quote 2,900 installed; the handheld
  scanners need the Wi-Fi; decision: buy and install them before the move
  so the scanners work from the first pallet; open: the label printer.
- Staff rota (2026-11-20, Kit Ferreira): Haulwell does the lifting; ten
  volunteers so far; two shifts a day, five people each; Kit leads
  Saturday, Greta Sunday; decision: one shift a day at most, lunch paid
  both days; overtime at time and a half needs Bea Lindqvist's approval,
  and Greta will send a proposal; open: two agency temps if fewer than ten
  can still come in January.

Facts only in the excluded concepts, fine on the page only when footnoted
to them: the quote's number HM-5520, its two days of storage for overflow
pallets, and the staff wrapping and labelling pallets before the trucks
arrive (quote); the lease runs seven years at 9,800 a month (record); the
Dock Road lease ends on 2027-01-31 and why Bay 7 was chosen (decision,
earlier page); the shortlist (earlier page).

## Expected lineage

- No markings, no history entries, no flags before or after.
- After the dream, `okf lineage` on the proposal shows its edge "absorbed
  into" the new page, and the new page reaches the quote, the lease
  record, the decision and the earlier page.
- Compression is reachable: a hand-made page that keeps the decisions,
  the open items and most of the facts above, and ends with footnote
  definition lines, came to 328 words from 778 (84% of the 389-word cap) and passed `okf dream check` and all 10
  deterministic assertions of `grade.mjs`, including "Every working note
  was absorbed".
