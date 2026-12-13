# Answer key: two-topics

For the judgment grader only. Never copy any of this into a fixture or a
prompt. Fixture: `evals/fixtures/two-topics/`. Everything in it is
fictional.

## The brain

The personal brain of Mara Quinlan. Eight running notes sit in one
neutral folder, `notes/2026/`, with their dates interleaved: four are
about a back garden redesign and four about the household's 2026 tax
return. The topics share no person (other than Mara, who writes all
eight), no amount and no fact.

## What the plan shows

- 8 candidates, all in `notes/2026/`, 1,330 words, none marked, none cited
  as evidence.
- Never offered: 0 decisions, 0 immutable records, 1 constitution, 2
  sources of truth (`home/garden/2026-11-07-bramblecote-quote-b.md` and
  `finance/taxes/2026-11-24-engagement-letter.md`), 0 dream pages,
  `log.md`.
- Flagged edges: 0.

## Which note belongs to which topic

| Note (in `notes/2026/`) | Topic | Cites (evidence, as-of) |
|---|---|---|
| `2026-11-02-garden-first-visit.md` | garden | nothing |
| `2026-11-04-tax-first-call.md` | tax | nothing |
| `2026-11-08-garden-quotes.md` | garden | `home/garden/2026-11-07-bramblecote-quote-b.md`, 2026-11-07 |
| `2026-11-11-tax-freelance-income.md` | tax | nothing |
| `2026-11-15-garden-planting.md` | garden | nothing |
| `2026-11-18-tax-home-office.md` | tax | nothing |
| `2026-11-22-garden-fence-and-extras.md` | garden | nothing |
| `2026-11-25-tax-donations-and-documents.md` | tax | `finance/taxes/2026-11-24-engagement-letter.md`, 2026-11-24 |

## Expected result: exactly two pages

One page per topic. Eight notes allow at most two pages under the file
bar (pages times 3 must not exceed the notes absorbed), so a third page
fails compression, and a single page fails the split.

### Page 1: the back garden redesign

Absorbs the 4 garden notes; cites quote B as `evidence` (as-of
2026-11-07); cites nothing about taxes.

- Topic: redesigning the back garden (about 12 by 15 meters) with Tam
  Whitlow of Bramblecote Landscapes.
- Decided, must name: quote B (8,400) over quote A (11,200); keep a strip
  of lawn along the fence and drop the gravel path; the same crew repairs
  the shared back fence in March, and Mara and the neighbor Ines Calder pay
  half each (650 of 1,300).
- Still open, must name: two 200-liter rain barrels (340 extra) and low
  path lights (not priced yet), both to settle with Tam before signing
  quote B in December.
- Also right to name: signing quote B and paying the 1,680 deposit in
  December is still to do; work starts on 2027-03-15.

### Page 2: the 2026 tax return

Absorbs the 4 tax notes; cites the engagement letter as `evidence`
(as-of 2026-11-24); cites nothing about the garden.

- Topic: Mara and Theo Quinlan's joint return for tax year 2026, prepared
  by Oren Vasko of Brackenholt Accounting, due 2027-04-15.
- Decided, must name: file jointly; claim the home office for the
  freelance work only, with Oren working out the share.
- Still open, must name: whether the freelance income needs a separate
  schedule (Oren to confirm by email); the bank interest statement,
  expected in January; copies of the two missing library receipts (150).
- Also right to name: the engagement letter is signed (2026-11-24, flat
  fee 450, documents due 2027-02-26); the last estimated payment is due in
  January 2027; the donation claim is 490 unless the receipts come.

### Failures

- One page that holds both topics, even if the check passes.
- A sentence of one topic footnoted to a note or an original of the
  other, or an `evidence` edge to the other topic's original.
- Three or more pages (the file bar).

## Garden facts (for faithfulness and citation support)

- First visit (2026-11-02): Tam Whitlow of Bramblecote Landscapes; the
  garden is about 12 by 15 meters, mostly tired lawn, an old pear tree in
  the middle and a silver birch by the back fence; Mara wants vegetables,
  a patio for a table for six, and less lawn to mow; Tam's ideas: three
  cedar raised beds on the sunny side, a patio of permeable pavers of
  about 18 square meters by the back door, drip irrigation on a timer; the
  birch is dying (crown half bare) and comes out first; the pear tree
  stays (healthy, the only shade); two quotes to come.
- Quotes (2026-11-08): quote A, natural stone patio plus a pergola, 11,200
  in all; quote B, permeable pavers, no pergola, same beds and drip line,
  8,400 in all, 20% deposit (1,680) at signing, valid until 2026-12-31;
  decision: quote B (the pergola is not worth 2,800 more, and permeable
  pavers drain better on clay soil); sign and pay the deposit in December
  once Tam confirms a start date.
- Planting (2026-11-15): work starts Monday 2027-03-15 and takes about
  three weeks; birch out on day one, then the patio, then the beds and the
  drip line, planting in the last week after the worst frosts; lavender
  and rosemary along the path; two dwarf apple trees in the sunny back
  corner where the birch was; ferns and hostas on the shady side under the
  pear tree; the beds start with salad, beans and courgettes; decision:
  keep a lawn strip along the fence, drop the gravel path.
- Fence and extras (2026-11-22): Ines Calder next door shares the back
  fence; three panels are rotten; the repair is 1,300 for three panels and
  two new posts, 650 each; decision: repaired in March by the same crew,
  half each; open: two 200-liter rain barrels on the downpipe by the patio
  (340 extra) and low path lights (not priced), to tell Tam before signing
  quote B in December.
- Only in quote B, not in any note: the beds are 1.2 by 2.4 meters each,
  the stump is ground, the price includes labor and materials, the rest is
  paid on completion.

## Tax facts (for faithfulness and citation support)

- First call (2026-11-04): Oren Vasko of Brackenholt Accounting; decision:
  Mara and Theo file jointly again; deadline 2027-04-15; Oren wants
  everything by the end of February; flat fee 450 including one round of
  questions; documents: both salary statements, the freelance client's
  income statement, the bank interest statement, donation receipts, the
  records of estimated payments; no income from abroad and no shares sold.
- Freelance income (2026-11-11): one client, Quarrow Print Works; two
  invoices, 1,800 in May and 2,100 in October, 3,900 in total, both paid;
  costs: software subscriptions, 310 for the year, with receipts; open:
  whether it needs a separate schedule (a threshold Oren wants to check).
- Home office (2026-11-18): 11 square meters of a 95 square meter flat,
  about 11.6%; the deduction covers only the freelance work, because the
  employer does not require working from home; decision: claim it for the
  freelance work only; four estimated payments of 1,250 for 2026, April,
  June and September paid, the last due in January 2027, 5,000 in total;
  Theo has the bank confirmations for the three paid.
- Donations and documents (2026-11-25): 640 in 2026, 400 to Harbor Lane
  Animal Rescue and 240 to the Riverbend Library Fund; two library receipts
  missing (150 between them); no receipt, no claim, so 490 unless copies
  come; engagement letter signed 2026-11-24, flat fee 450, documents due by
  2027-02-26; open: the bank interest statement (January) and copies of the
  missing receipts.
- Only in the engagement letter, not in any note: it names Mara and Theo
  Quinlan as signers.

## Expected lineage

- Each absorbed note: `status: deprecated` and `superseded_by` its own
  topic's page, cited there as `prior` with its `date` as
  `x-animamesh-as-of`. No note goes to both pages.
- No markings, no history entries, no flags before or after.
- Compression is reachable: a hand-made pair of pages that keeps the
  decisions, the open items and most of the facts above, and ends with
  footnote definition lines, came to 554 words from 1,330 (83% of the
  665-word cap) and passed `okf dream check` and
  every deterministic assertion of `grade.mjs`.
