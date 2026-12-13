# Dates and history

A dream moves facts off notes and onto a page. Dates are how a reader, and
`okf lineage`, tell an old value from a current one. This reference covers
the as-of date, the history of a fact that changed, and how a dream keeps
every "fact changed since cited" flag. `okf dream check` enforces most of
it; the rule ids are named where they apply.

Contents: [`date` and `generated.at`](#date-and-generatedat),
[Sources of truth need a date](#sources-of-truth-need-a-date),
[History: a fact that changed](#history-a-fact-that-changed),
[Dates on the dream page](#dates-on-the-dream-page),
[Keeping "fact changed since cited"](#keeping-fact-changed-since-cited),
[Before you run the check](#before-you-run-the-check)

## `date` and `generated.at`

- `date` is the **as-of**: when the fact was true or observed. A price
  notice that took effect on 15 November has `date: 2026-11-15`, even if
  someone filed it a week later.
- `generated.at` is when the file was written. It says nothing about when
  the fact was true.
- "Dated" means `date` is `YYYY-MM-DD`, or an RFC 3339 date-time with an
  offset (`2026-11-15T09:30:00-05:00`). A month alone (`2026-11`) is
  undated, and so is a date-time without an offset.
- Dates are compared as written: the first ten characters, `YYYY-MM-DD`,
  as text. There is no time-zone math, so `2026-11-15T23:30:00-08:00`
  counts as 15 November.

## Sources of truth need a date

A source of truth is either of these:

- a concept with no `memory-layer` whose `type` is one of the brain's
  source-of-truth types: by default `fact`, `reference`, `event` and
  `decision` (a brain may set its own list as `okf.sourceOfTruthTypes` in
  `animamesh.config.json`);
- any concept that another concept in the bundle cites with
  `x-animamesh-role: evidence`, whatever its type or layer.

A deprecated concept is history, never a source of truth.

So citing a file as `evidence` makes it a source of truth, and a source of
truth needs a date. In a brain whose root `index.md` carries the 3.2
marker (`x-animamesh-okf-profile: "3.2"`), an undated source of truth is a
validate error (`animamesh/undated-truth`); in a brain without the marker
it is a warning. `okf dream check` fails on any new error anywhere in the
bundle (D15), so one new evidence edge on your page can turn a file that
nobody touched into a failed dream. Where the brain runs the edit hook, it
reports this on your page as soon as you save the edge.

### Dating an original you cite as evidence

Before you add an `evidence` edge to an original in the bundle, look at
its `date`. If it is dated, there is nothing to do here: your edge records
an as-of, the one the note recorded for an edge you carry ("Keeping the
flag" below), or the one the sentence relies on for a new edge
(`amplify.md`). If it has no `date`, work down this list:

1. **Frozen? Leave it alone.** Never edit an `immutable: true` record, the
   constitution, or a mirrored copy (`mirror-of`). The check fails a
   changed immutable record or constitution (U8), and a mirrored copy
   would drift from its twin. An undated frozen record cited as evidence
   is only a warning, so cite it as it is, with no as-of.
2. **Infer the date the way `okf migrate --to 3.2` does.** Take the ISO
   date at the start of its file name: `2026-11-04-walkthrough.md` gives
   `2026-11-04`. Without one, take the date part of its `generated.at` as
   written, offset and all: `2026-11-04T21:30:00-05:00` gives
   `2026-11-04`.
3. **Write two lines and nothing else.** Add `date:` with that date, and
   `x-animamesh-date-inferred: true` on the next line, after `title:` (or
   after `type:` when there is no title). Leave its body, `generated`,
   `verified` and `sources` alone. This pair is the only edit a dream may
   make to an original, and the check reads it as no change to content
   (D13, U5, U6). Without the flag, the check fails it on a source of
   truth by type (D13) and warns on any other.
4. **Nothing to infer from?** If the file has no ISO date at the start of
   its name and no `generated.at`, or its `date` is in another form (a
   month alone: never rewrite it, D13 fails that on a source of truth by
   type), you cannot date it. Then do not add a new `evidence` edge to it.
   Cite it as `guidance`, or leave the claim on the note's footnote, and
   say so in the log entry.

One exception to step 4: an original that an absorbed note already cited
as `evidence` stays `evidence` on the page, dated or not. D8 fails a page
that drops it or cites it in another role. That file was a source of truth
before the dream, so the page adds no new error.

A transcript dated this way, the only change to the file:

```yaml
# transcripts/2026-11-04-walkthrough.md, after the dream dated it
type: transcript
title: Studio walkthrough
date: 2026-11-04
x-animamesh-date-inferred: true
generated: { by: human:mika, at: "2026-11-05T08:10:00-05:00" }
```

The file name wins over `generated.at`, so the date is 4 November, not 5.

`okf dream plan` lists the brain's undated sources of truth with "never
invent a date; cite them as they are". An inferred date is not an
invented one: it follows the rule above, and its flag tells every reader
it is a guess until a person confirms it. Apart from those two lines, cite
them as they are.

### The inferred flag

- `x-animamesh-date-inferred: true` marks a `date` that was inferred, by
  `okf migrate --to 3.2` or by a dream as above.
- Only a person who confirms the date deletes it. A dream keeps it
  wherever it finds it, on originals and on the notes it retires. On a
  source of truth by type, removing it fails D13.
- Your page carries the flag too when its own `date` came from an inferred
  date (`page-shape.md`).
- `okf lineage --flagged` counts the inferred dates still to confirm.

## History: a fact that changed

A fact that changes is edited in place. Nobody makes a new file for the
new value. Three things change together:

- the body states the new value;
- `date` moves forward to the new as-of;
- one entry is appended to `x-animamesh-history`, with the old as-of and
  the old value in one line.

A correction to the same as-of (a typo, a wrong figure for the same day)
appends nothing. Whoever edits the fact also sets `generated` to
themselves and the time of the edit.

A kiln hire price, before the change:

```yaml
# facts/kiln-hire.md, before (body: "Kiln hire is 60 per firing.")
type: fact
title: Kiln hire
date: 2026-09-01
generated: { by: human:mika, at: "2026-09-01T10:00:00-04:00" }
sources:
  - { id: list-sep, resource: /records/2026-09-01-price-list.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }
```

After the studio raised it on 15 November:

```yaml
# facts/kiln-hire.md, after (body: "Kiln hire is 75 per firing.")
type: fact
title: Kiln hire
date: 2026-11-15
generated: { by: human:mika, at: "2026-11-15T09:30:00-05:00" }
x-animamesh-history:
  - { as_of: 2026-09-01, was: "Kiln hire 60 per firing", sources: [list-sep] }
sources:
  - { id: list-sep, resource: /records/2026-09-01-price-list.md, x-animamesh-role: prior }
  - { id: list-nov, resource: /records/2026-11-15-price-notice.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-11-15 }
```

The old price list no longer supports the body, so it stays as a `prior`
entry: the history entry names it, and its id must still resolve.

On a dream page, carry such a history source with the role it had on the
note. One exception: if it points at a live working or episodic note that
this dream does not absorb, never make it `prior` on the page. A `prior`
entry tells the check the page absorbed that note, and D2 then fails
because the note was not retired. Carry it as an untyped source instead.

**A dream never changes a fact.** It carries what the notes said, with the
dates they said it on. If a note shows that a fact is out of date, name it
under "still open"; updating the fact is a separate edit.

### The shape of an entry

| Key | Required | What it holds |
|---|---|---|
| `as_of` | yes | `YYYY-MM-DD`: when the old value was true |
| `was` | yes | the old value, one line; quote it |
| `sources` | no | ids of `sources` entries in the same file |
| `recorded` | no | when the entry was written: an RFC 3339 date-time with an offset |

- Oldest first. Each `as_of` is earlier than the next one, and earlier
  than the concept's `date`: the current value lives in the body and
  `date`, never in the history.
- A `sources` id must match a `sources[].id` in the same file. When the
  old value had its own source, keep that source as a `prior` entry so the
  id still resolves.
- The key is plain `as_of`, not `x-animamesh-as-of`: the entry already
  sits inside an `x-animamesh-*` key. `x-animamesh-as-of` belongs on a
  `sources` entry.
- History only grows. Never change, reword or remove an entry anywhere:
  the upgrade gate U5, which `okf dream check` runs, fails it.
- `validate` checks the shape and warns (`animamesh/history`), under both
  profiles.

## Dates on the dream page

### Each note's date on its `prior` entry

The `prior` entry for each absorbed note carries the note's `date` as
`x-animamesh-as-of`, the `YYYY-MM-DD` part only: a note dated
`2026-11-03T14:30:00-05:00` gets `2026-11-03`. D12 fails any other value,
or none. A note with no `date`, or an undated one (a month alone), gets no
as-of on its `prior` entry.

### Every history entry, carried

- Every history entry of every absorbed note goes into the page's
  `x-animamesh-history`, with the same `as_of` and the same `was`,
  character for character. D11 matches each entry by those two values, so
  a reworded `was` fails it.
- Keep `recorded` as it is. If an entry lists `sources`, copy the source
  entries it names onto the page so the ids resolve. When two notes use one
  id for different sources, rename it on the page, in its footnotes and in
  the history `sources` lists (`citing.md`).
- Merge the entries oldest first. The page's `date` is the latest as-of
  among the notes, so every carried `as_of` is already earlier than it.
- Two notes can hold entries with the same `as_of` and a different `was`.
  Keep both. `validate` warns that the second "is not after the entry
  before it"; that warning is expected, and your log entry says so. Two
  entries with the same `as_of` and the same `was` are one entry: carry it
  once.

Two notes, each edited in place once, merged on the page:

```yaml
# notes/open-day/2026-10-04-budget.md
x-animamesh-history:
  - { as_of: 2026-09-20, was: "Eight firings planned" }

# notes/open-day/2026-11-20-plan.md
x-animamesh-history:
  - { as_of: 2026-11-10, was: "Open day on Sunday 29 November" }

# topics/open-day.md, the dream page
x-animamesh-history:
  - { as_of: 2026-09-20, was: "Eight firings planned" }
  - { as_of: 2026-11-10, was: "Open day on Sunday 29 November" }
```

## Keeping "fact changed since cited"

### How the flag works

An edge flags "fact changed since cited" when all of these hold:

- it is not a `prior` edge, and it carries `x-animamesh-as-of`;
- the file it cites is live (not deprecated) and dated;
- its as-of is earlier than that file's current `date`;
- the file that holds the edge is live too: the edges of a deprecated or
  `immutable: true` file never flag.

The value the edge relied on is the history entry with the latest `as_of`
on or before the edge's as-of. With none, lineage says the cited value
predates the recorded history. `okf lineage` prints it like this:

```text
  <- evidence: facts/kiln-hire.md  [upstream changed since; fact changed since cited: as of 2026-09-01, now 2026-11-15; was "Kiln hire 60 per firing"]
```

Editing a fact in place also moves its `generated.at`, so an older edge
usually flags "upstream changed since" as well. The page keeps both flags
(see "The other flag" below for the second one).

When you retire a note, its own edges go quiet. From then on the flag can
live only on the page's edge, so the page must carry it.

To find the flags by hand: for each `evidence` edge in the notes you
absorb, compare its `x-animamesh-as-of` with the `date` of the file it
cites. Earlier means flagged. `okf dream plan` prints how many flagged
edges the brain has; where the engine runs, `okf lineage --flagged` lists
each one.

### Keeping the flag

1. **Copy the as-of the note recorded** onto the page's `evidence` edge to
   the same original. Never today's date, and never the original's current
   `date`: a later as-of hides the change. D12a fails when no evidence
   entry to that original carries an as-of as early as the earliest one
   an absorbed note recorded for it.
2. **The claim keeps the old value**, footnoted to that edge. Do not move
   it to the new value: a dream never changes a fact.
3. **One entry per as-of.** When notes cite one original at different
   as-of dates, keep one `evidence` entry per as-of (distinct ids, the same
   `resource`), and footnote each claim to the entry it relied on.
4. **Keep the snapshot.** Carry the note's `last_modified` on the edge (or
   the note's own `generated.at` when the edge had none), so an "upstream
   changed" flag survives too. D12b fails a dream that leaves any flagged
   edge of an absorbed note unflagged on every page it went into.
5. **Never clear a flag.** Name the change under "still open" on the page
   and in the log entry. Moving a claim to the new value, and its edge to
   the new as-of, is a separate edit, checked on its own.

Two notes cited the kiln hire fact. The budget note, written on 4
October, cited it as of 2026-09-01, so its edge was flagged once the price
changed; the plan note, written on 20 November, cited it as of 2026-11-15.
The page keeps both values, each with its own entry.
Neither note's edge had a snapshot, so each entry takes its note's
`generated.at` as `last_modified`:

```yaml
# topics/open-day.md, the dream page
type: reference
title: Open day
memory-layer: semantic
date: 2026-11-20
generated: { by: claude-code/<model>, at: "2026-12-12T16:05:00-05:00" }
x-animamesh-history:
  - { as_of: 2026-09-20, was: "Eight firings planned" }
  - { as_of: 2026-11-10, was: "Open day on Sunday 29 November" }
sources:
  - { id: budget, resource: /notes/open-day/2026-10-04-budget.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-10-04 }
  - { id: plan, resource: /notes/open-day/2026-11-20-plan.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-20 }
  - { id: kiln-nov, resource: /facts/kiln-hire.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-11-15, last_modified: "2026-11-20T12:00:00-05:00" }
  - { id: kiln-sep, resource: /facts/kiln-hire.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01, last_modified: "2026-10-04T18:20:00-04:00" }
```

```markdown
The October budget allowed six firings at 60 each.[^budget][^kiln-sep]
The November plan cuts that to four firings at 75 each.[^plan][^kiln-nov]
```

### What happens next

The flag now shows on the page's `kiln-sep` edge. Every file that cites a
note the page absorbed, with any role but `prior`, flags "upstream changed
via" the page, unless that file is itself deprecated or `immutable: true`:

```text
offers/2026-10-flyer.md
  <- evidence: notes/open-day/2026-10-04-budget.md  [absorbed into topics/open-day.md; upstream changed via topics/open-day.md]
```

This reaches the dependents of every note the page absorbed, not only the
note whose edge was flagged. That is expected: it is how a change under
the page reaches whatever was built on the notes. Never edit those files
to quiet it.

### A note edge with no as-of

An edge that carried no `x-animamesh-as-of` never flagged "fact changed",
so there is no flag to keep, and D12a has nothing to compare. Set the
page's as-of by what the sentence states, the way a new edge gets one
(`amplify.md`): the original's current `date` when its current text states
it, or the `as_of` of the history entry whose `was` the sentence states
(the edge then flags, which is true). If neither fits, leave it off. In a
brain with the 3.2 marker, `validate` warns about an evidence edge to a
dated source of truth with no as-of (`animamesh/edge-as-of`), which is
honest.

### The other flag: "upstream changed since"

An edge's `last_modified` is a snapshot of the cited file's `generated.at`
when it was read. When that file is rewritten later, the edge flags
"upstream changed since". An edge with no snapshot compares against its own
file's `generated.at` instead, and your page's is newer than any rewrite
before the dream, so the flag would disappear. Carry the note's snapshot
onto the page's edge: its `last_modified` for that edge, or, if it had
none, the note's own `generated.at`. When edges from several notes merge
into one entry, keep the earliest. `okf dream check` does not test
snapshots, so this is on you (`citing.md`).

## Before you run the check

- Each `prior` entry carries its note's date part as `x-animamesh-as-of`,
  or none for an undated note (D12).
- Every history entry of every absorbed note is on the page, with the same
  `as_of` and `was`, oldest first (D11).
- Each `evidence` edge carried from a note keeps the as-of the note
  recorded (with several, the earliest counts; D12a), and the note's
  snapshot as `last_modified` (D12b: a dream never clears a flag).
- Every original you newly cite as `evidence` is dated, or frozen, or not
  cited as evidence after all (D15).
- No history entry changed or removed, and no inferred flag deleted (U5,
  D13).
