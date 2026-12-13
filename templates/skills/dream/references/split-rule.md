# The split rule

One topic, one page. This reference says when to write two pages instead
of one, what a note split across two pages needs, and what to do when a
page runs too long for an agent to read.

## One file, one lineage

A file's `sources` list is its whole lineage: every edge that says what
the file was built from. Its claims cite into that list. A claim is a
sentence with a footnote, `[^id]`, and the id matches a `sources[].id` in
the same file. D9 fails a footnote on your page that matches none.

So a page holds one topic. When two parts of a page rest on sources that
have nothing to do with each other, they are two topics, and they get two
pages.

`validate` guards the rest with warnings. `okf dream check` does not
fail on them; fix them anyway, with the one exception below:

- `animamesh/uncited-source`: an `evidence`, `prior` or untyped source
  that no footnote cites. Footnote the sentence it supports. Never drop
  the source, and never relabel it `guidance` to quiet the warning, even
  though its message offers that: D7 needs every `prior` entry on your
  page, and D8 every `evidence` edge your notes had. (A split leaves one
  case you cannot footnote; see below.)
- `animamesh/intent-only-claim`: a sentence whose footnotes cite only
  `intent` sources. An ask is not support: cite what the sentence rests
  on.
- `animamesh/footnote-no-sources`: footnotes in a file that has no
  `sources[].id` for them to name.
- `animamesh/split-candidate`: the next section.

These checks skip retired notes and frozen records. Never edit a note you
retired to quiet a warning.

## When to write two pages

Topic comes first, and it is your judgment. Unrelated topics never share
a page, even when their notes share a folder. A talk and an office move
whose notes sit side by side in `notes/talk/` make
`topics/talk-prep.md` and `topics/office-move.md`.

`validate` has a backstop for a dream page that mixes topics:
`animamesh/split-candidate`, "its claims fall into 2 groups that share no
sources". It groups the page's footnoted sentences by their support
sources only (`evidence`, `prior` and untyped; never `intent` or
`guidance`). Two sources join when one sentence cites both, when one
cites the other, or when both cite a common concept. A group counts only
when it holds an original, an `evidence` or untyped source; a group of
`prior` sources alone never counts. The warning fires when two or more
counted groups each hold two or more claims.

- It fires when two topics' evidence never meets. Read the groups it
  names. Two topics get two pages. If they really are one topic, keep
  the page and say why in the log entry.
- Silence proves nothing. Two topics pass it quietly when their notes
  happen to share one source, cite no originals at all, or give fewer
  than two sentences each. You still split them.
- A page that mixes marked and unmarked notes may also split by marking
  (`references/markings.md`).

## A note split across pages

Keep each note whole on one page when you can. Split a note only when
its parts belong to different topics: a logistics note that sets both
the talk venue and the office move date, say.

When you split one:

1. Retire it with every page in `x-animamesh-superseded-by` (D3;
   `references/retiring.md`).
2. Each page cites it as `prior` (D7), with the note's `date` as the
   `x-animamesh-as-of` (D12).
3. Each page carries what its part needs, and between them the pages
   carry all of the note:
   - the `evidence` edges for the part it took, at the as-of the note
     recorded; every edge the note had is on at least one of the pages
     (D8, D12a), and a flagged edge stays flagged where it lands (D12b);
   - the history entries for the part it took; every entry is on at
     least one of the pages (D11);
   - every marking the note carries, on every page (D10). A marked note
     never puts any part of itself on an unmarked page.
4. Footnote each claim to the sources of its own part, so every entry on
   a page supports one of its sentences.

```yaml
# notes/talk/2026-11-07-logistics.md, retired
status: deprecated
x-animamesh-superseded-by:
  - ../../topics/talk-prep.md
  - ../../topics/office-move.md
date: 2026-11-07
sources:
  - { id: venue, resource: ../../facts/venue.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-15 }
  - { id: lease, resource: ../../facts/lease.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-20 }
```

```yaml
# topics/talk-prep.md, part of its sources
  - { id: logistics, resource: ../notes/talk/2026-11-07-logistics.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-07 }
  - { id: venue, resource: ../facts/venue.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-15 }
  - { id: lease, resource: ../facts/lease.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-20 }
# its claim: The hall holds 80 people.[^logistics][^venue]
```

```yaml
# topics/office-move.md, part of its sources
  - { id: logistics, resource: ../notes/talk/2026-11-07-logistics.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-07 }
  - { id: lease, resource: ../facts/lease.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-20 }
  - { id: venue, resource: ../facts/venue.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-15 }
# its claim: The office moves on 2026-12-15.[^logistics][^lease]
```

Each path is written from its own file's folder: the note says
`../../facts/venue.md`, a page says `../facts/venue.md`. Here `lease` on
the talk page and `venue` on the move page are the two uncited edges.

Lineage reports and checks every successor. A concept that cited the
logistics note now reads "absorbed into topics/talk-prep.md,
topics/office-move.md", and flags "upstream changed via" whichever page
has an edge that flags.

## A page too long to read

Agents get the first 12000 characters of each file they read through
`reads:`, frontmatter included, and the harness cuts the rest. A fact
past that point is invisible to them.

- Keep each page's whole file under 12000 characters; D16 fails a page
  past it. The frontmatter counts: each `sources` entry is about 100 to
  150 characters, so a page that absorbs ten notes spends about 1,500 on
  them. Measure it: `wc -m topics/talk-prep.md`.
- Tighten first (`page-shape.md`, "Length"). At half its notes' words,
  one topic of a dozen notes fits on one page. A page over the cap is
  almost always a page that kept the notes' wording.
- Split only a page that still runs over once it is tight, and only by
  sub-topics an agent would read on their own (a year of renovation
  becomes `topics/renovation-kitchen.md` and
  `topics/renovation-garden.md`, each a full page). One event, one talk or
  one deal stays one page.
- Never drop a fact to fit: no number, date, name, decision, open item,
  history entry or footnote.
- Each note goes whole to the sub-topic it belongs to. A note that feeds
  both is a split note (above).
