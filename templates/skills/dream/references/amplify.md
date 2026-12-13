# Amplify: adding the evidence edges the notes left out

Amplify is step 6 of a dream. Notes often state a fact without saying
where it came from, or cite only another note. When the original source of
truth is in the bundle, add the missing `evidence` edge on your dream page
and footnote the claim to it. Each edge you add takes the page's lineage
one step further back, to the file that first states the fact, so a later
change there flags the page and everything built on it.

## What to look for

Read each sentence on your page. It is a candidate when:

- the note it came from stated it with no source; or
- its only footnotes point at notes (your `prior` entries), with nothing
  under them.

Then look in the bundle for the original: the fact, reference, record,
event, decision, transcript or document that first states it. Search for
what the sentence holds: the number, the date, the name, the decision.
The original states it first-hand. Another note that repeats it is not an
original, and a note this dream absorbs is already a `prior` entry. Cite a
live file: a deprecated one is history, and an edge into it never flags
"fact changed since cited". If it names a successor (`superseded_by`),
look there instead.

## Is the edge right?

An edge is right only when the source states what the sentence says: the
same number, date, name or decision, about the same thing. Different words
are fine; a related fact is not.

Add no edge to a look-alike, a file on the same subject that does not
state the claim:

- a different figure for the same thing (another year, another item, a
  quote that was never accepted);
- a file that says something close, from which the claim would have to be
  inferred;
- another note that repeats the claim second-hand.

A wrong edge is worse than a missing one. It makes an unsupported sentence
read as sourced. It also makes the page flag when an unrelated file
changes, while the file that really holds the fact can change unseen. When
you are not sure, add nothing. Never cite an inferred claim to a document
that does not state it: that turns an inference into "sourced"
(`citing.md`).

No check tells you whether an amplified edge is right. `okf dream check`
sees that a footnote resolves, not that its source says the sentence. You
are the check.

## The as-of of the edge

Read the source's body and its `x-animamesh-history`:

- **The current value supports the claim.** The as-of is the source's
  current `date` (its `YYYY-MM-DD` part).
- **The claim states an older value**, one the source's history holds as a
  `was`. The as-of is that entry's `as_of`. The edge then flags "fact
  changed since cited", which is true: the claim states a value the source
  no longer holds. Do not move the claim to the current value (a dream
  never changes a fact); name the change under "still open".
- **Nothing in the source supports the claim**, neither its body nor its
  history. Add no edge, and keep the footnote to the note the claim came
  from.

A new `evidence` edge makes its target a source of truth, and a source of
truth needs a date. If the source has no `date`, follow "Dating an
original you cite as evidence" in `dates-and-history.md` before you add
the edge: date it by inference, cite a frozen record as it is with no
as-of, or, when it cannot be dated, add no evidence edge. In a brain with
the 3.2 marker, an undated new source of truth fails the check (D15).

## Writing it

- Add one `sources` entry: a new `id`, unique on the page; the `resource`
  path (`/area/file.md` from the bundle root, or a path from the page's
  folder); `x-animamesh-role: evidence`; and `x-animamesh-as-of`.
- If the page already has an `evidence` entry for that source with the
  same as-of, footnote the claim to it instead of adding another.
- If it has one with a different as-of, add a new entry with a new id for
  the same source (`dates-and-history.md`, "Keeping the flag"). Order does
  not matter: the check reads the earliest as-of among them.
- Footnote the claim to the entry. Keep the note's footnote beside it: the
  claim still came through the note, and each `prior` entry needs at least
  one footnote.
- Amplify adds edges, never text. Copy nothing new from the source onto
  the page, and nothing from a marked source onto a page without its
  marking (`markings.md`).

## In the bundle only

- Cite only concepts in this brain's bundle. No network: never fetch a
  URL, search the web, or open a document store or a linked brain to find
  or check a source.
- An external citation the notes already carry stays as it was
  (`citing.md`). Amplify adds none.

## Other concepts: propose, never edit

While reading, you may see edges missing elsewhere: a flyer that cites a
note but not the fact under it, a decision that cites nothing. In this
version of the skill you never edit those files. List each one as a
proposal in the log entry and in your closing message: the file, the
source it could cite, and the role. Never edit a dependent of an absorbed
note to point at your page; lineage follows the successor on its own.

## In the log entry

Name the edges you added, by source, and the edges you proposed. If you
left a claim on a note's footnote because its source could not be dated,
say so (`log-entry.md`).

## Example

Four sentences on a dream page cite only the notes they came from:

```markdown
Firings run on Tuesdays and Fridays.[^plan]
The budget priced glaze at 12 a kilo.[^budget]
The open day starts at ten.[^plan]
Visitors stay about an hour.[^plan]
```

What the bundle holds:

- `facts/studio-hours.md`, dated 2026-10-01, says kiln firings run on
  Tuesdays and Fridays. Its current value supports the first sentence.
- `facts/glaze-price.md`, dated 2026-11-01, says glaze costs 14 a kilo,
  and its history holds `{ as_of: 2026-08-01, was: "Glaze 12 a kilo" }`.
  The history supports the second sentence, as of 2026-08-01.
- `records/2026-10-30-glaze-quote.md` is a supplier quoting 11 a kilo. It
  is about glaze prices, but it does not say the studio paid 12. A
  look-alike: no edge.
- `transcripts/2026-11-04-walkthrough.md` has no `date`, and says "we open
  the doors at ten". It supports the third sentence. Date it first, from
  its file name: `date: 2026-11-04` with `x-animamesh-date-inferred: true`.
- Nothing in the bundle says how long visitors stay. The fourth sentence
  keeps only its note's footnote.

The entries you add to the page's `sources`:

```yaml
  - { id: hours, resource: /facts/studio-hours.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01 }
  - { id: glaze-aug, resource: /facts/glaze-price.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-08-01 }
  - { id: walk, resource: /transcripts/2026-11-04-walkthrough.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-11-04 }
```

And the sentences after:

```markdown
Firings run on Tuesdays and Fridays.[^plan][^hours]
The budget priced glaze at 12 a kilo.[^budget][^glaze-aug]
The open day starts at ten.[^plan][^walk]
Visitors stay about an hour.[^plan]
```

The `glaze-aug` edge now reads "fact changed since cited: as of
2026-08-01, now 2026-11-01; was "Glaze 12 a kilo"". That is the truth
about the claim, so it goes under "still open".

`offers/2026-10-flyer.md` lists the firing days too, but cites only the
budget note. You leave it alone and propose:

```markdown
Added evidence edges: the studio hours, the glaze price (as of 2026-08-01, now flagged), the walkthrough transcript (date inferred from its file name).
Proposed (not made): `offers/2026-10-flyer.md` could cite `facts/studio-hours.md` for the firing days.
```
