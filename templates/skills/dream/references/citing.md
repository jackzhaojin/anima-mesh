# Citing: footnotes, roles and dates on edges

Every sentence on a dream page traces to a source through a footnote. This
file covers how to do that: footnotes and ids, the four roles, what to
carry from each note's `sources`, and the dates on edges. It ends with the
tiers a reader derives from all of it. D1 to D15 and D12a are the rules
`okf dream check` fails on; the other rule ids are validate's.

## A claim is a footnoted sentence

- End the sentence with `[^id]`, where `id` is the `id` of one of the
  page's own `sources` entries. A footnote that matches none fails the
  check (D9), and validate warns (`okf/footnote-source`; with no source
  ids at all, `animamesh/footnote-no-sources`).
- A sentence that two sources state may carry both footnotes.
- The engine finds sentences the way `okf lineage --claims` lists them: a
  paragraph with its wrapped lines joined, and each list item, heading,
  quote or table row on its own. A sentence ends at `.`, `!` or `?`, and
  a footnote may sit just before or just after the stop. Footnote
  definitions and code blocks are skipped. So keep each footnote inside
  the sentence that states the claim: in "The cap is 9,500. It was
  8,000.[^budget]" the first sentence has no footnote.
- Ids are unique within the page. Use short ids that start with a letter:
  YAML reads an id like `2026` as a number, and a number never matches a
  footnote.
- Two notes may use one id for different sources. Rename one on the page,
  then update everything that names it: the footnotes, any history
  entry's `sources` list and any `x-animamesh-premises` list.
- Two notes may cite the same source at the same as-of under different
  ids. Keep one entry and point both notes' footnotes at it.

A collision, and the fix:

```yaml
# notes/workshop/2026-10-20-venue-options.md
- { id: quote, resource: "docstore:Venues/quillmere-quote.pdf", x-animamesh-role: evidence, x-animamesh-read-at: 2026-10-20 }
# notes/workshop/2026-11-02-catering.md
- { id: quote, resource: "docstore:Catering/fernhill-quote.pdf", x-animamesh-role: evidence, x-animamesh-read-at: 2026-11-02 }

# On the page: two sources, so two ids. The first note's [^quote]
# becomes [^venue-quote]; the second note's becomes [^catering-quote].
- { id: venue-quote, resource: "docstore:Venues/quillmere-quote.pdf", x-animamesh-role: evidence, x-animamesh-read-at: 2026-10-20 }
- { id: catering-quote, resource: "docstore:Catering/fernhill-quote.pdf", x-animamesh-role: evidence, x-animamesh-read-at: 2026-11-02 }
```

## The four roles

Every entry carries `x-animamesh-role`, one of these four words (validate
warns on any other):

- `prior`: each note you absorbed into this page, one entry each (D7). Its
  `x-animamesh-as-of` is the note's `date`, written `YYYY-MM-DD` (for a
  date-time, its date part) (D12). A note with no `date` gets no as-of. A
  `prior` edge never flags.
- `evidence`: each original the absorbed notes relied on, that is, every
  document, transcript, fact or record their own `evidence` entries name.
  The page carries all of them (D8). One exception: an original that you
  also absorbed into this same page is covered by its `prior` entry, and
  needs no `evidence` entry.
- `guidance`: a rule or style doc that shaped the page, such as house
  style or what the other side asked for. Carry a note's `guidance`
  entries when what they guided is on the page.
- `intent`: the ask behind a piece of work. It is not support: a claim
  whose footnotes cite only `intent` sources warns
  (`animamesh/intent-only-claim`), and its tier reads unknown. Footnote
  the claim to the source that states it as well. Never relabel the ask
  as `evidence` to quiet the warning.

An entry with no role counts as support, like `evidence`: footnote the
sentence it supports. If it only shaped the note, give it
`x-animamesh-role: guidance` on the page.

One trap. The check reads any `prior` entry that points at a live working
or episodic note as absorbing that note, and fails until the note is
retired (D2). So never carry a note's `prior` entry to a live note you are
not absorbing. A note's `prior` entries to retired drafts or to outside
documents may come along, for example when a history entry names them.
Footnote the sentence that states the old value to such an entry, like
any other `prior` entry (next sections).

## Carrying an entry from a note

Copy an entry from an absorbed note as the note wrote it, every key
included: `author`, `title`, `x-animamesh-as-of`, `last_modified`,
`x-animamesh-read-at`, `x-animamesh-premises`, `x-animamesh-confirmed`.
Change only these:

- the `id`, when it collides (above);
- the role of an untyped entry that only shaped the note, to `guidance`
  (above);
- an in-bundle path, so that it resolves from the page. A path with no
  leading `/` resolves from the folder of the file it sits in, so a
  note's `../../facts/rate-card.md` breaks on a page in another folder.
  Write it from the bundle root (`/facts/rate-card.md`) or from the
  page's own folder. The check resolves paths this way before it compares
  them (D7, D8).

The next sections say what to add when the note's entry lacks an as-of
or a snapshot.

Anything that is not a path into the bundle stays character for character:
a URL, a store path with its scheme (`docstore:Events/quote.pdf`), a
descriptor in words. The check matches these by their exact text (D8), so
one changed letter reads as a missing citation. A relative path to a file
that is not Markdown (`assets/floor-plan.pdf`) is matched as text too:
copy it as written. If the page sits in another folder, that path no
longer points at the file from the page, so name it under "Open" in the
log entry.

## Every prior and evidence entry is cited

Each `prior`, `evidence` and untyped entry needs at least one footnote on
the page. A file's `sources` is its whole lineage, so an entry that no
sentence uses is a gap: validate warns (`animamesh/uncited-source`).
`intent` and `guidance` entries are exempt.

The fix is a footnote on the sentence the entry supports. Never drop the
entry or change its role to quiet the warning: the check needs a `prior`
entry for every absorbed note (D7) and an `evidence` entry for every
original the notes cited (D8). If no sentence fits, a fact is usually
missing from the page: put it back. If an absorbed note added nothing
new, footnote the sentence it repeats to it as well.

A note split across two pages is no exception: each page carries the
`evidence` entries for the part it took, and between them they carry all
of the note's (D8), so every entry on a page supports one of its
sentences (`split-rule.md`).

These claims checks are validate warnings, never check failures. They
cover claims files, outward outputs and any file that uses footnotes, so
every dream page, and they skip frozen and retired files, so a note you
retire never draws one. A page whose type the brain lists as outward
(`okf.outwardTypes`) also warns `animamesh/unsourced-output` when it has
no sources or no footnotes.

## Dates on edges (as-of)

`x-animamesh-as-of: YYYY-MM-DD` on an entry records the as-of of the cited
concept that this page relied on. It belongs on every non-`prior` edge to
an in-bundle concept that has a valid `date`. When the cited concept's
`date` moves past the edge's as-of, `okf lineage` flags the edge "fact
changed since cited". That flag is how a person learns a claim may be
stale, so a dream must keep it.

- On an `evidence` edge carried from a note, copy the as-of the note
  recorded. Never today's date, and never the original's current `date`:
  a newer as-of hides a flag the note's edge had.
- When several absorbed notes cite one original at the same as-of, keep
  one entry.
- When they cite it at different as-of dates, keep one entry per as-of:
  distinct ids, the same resource. Footnote each claim to the entry whose
  value it states. In any order: the check takes the earliest as-of among
  the page's entries for that original, and fails when it is later than
  the earliest any absorbed note recorded, or when none has one (D12a).
- When no note recorded an as-of for an edge to a dated original, set one
  the way a new edge gets one (`amplify.md`): the original's current
  `date` when its current text states what the sentence says, or the
  `as_of` of a history entry when the sentence states that older value
  (the edge then flags, which is true). If neither fits, leave it off.
- A `guidance` edge you add yourself, for a rule you followed while
  writing, takes the rule's current `date`.
- In a brain on the 3.2 rules (its root `index.md` carries
  `x-animamesh-okf-profile: "3.2"`), validate warns
  (`animamesh/edge-as-of`) on an `evidence` edge to a dated source of
  truth that has no as-of.
- Citing an in-bundle concept as `evidence` makes it a source of truth,
  and a source of truth needs a `date`. In a brain on the 3.2 rules an
  undated one is a new validate error, which fails the check (D15).
  `dates-and-history.md` says how to date it.

One original at two as-of dates, as in the example in `page-shape.md`:

```yaml
  - { id: rate-now, resource: /facts/venues/quillmere-rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-11-15, last_modified: "2026-11-18T11:00:00-05:00" }
  - { id: rate-then, resource: /facts/venues/quillmere-rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01, last_modified: "2026-10-14T16:00:00-04:00" }
```

## Snapshots: `last_modified`

`last_modified` on an entry is a snapshot: the cited concept's
`generated.at` when it was read. `okf lineage` flags an edge "upstream
changed" when the concept was rewritten after its snapshot. An entry with
no `last_modified` falls back to the citing file's own `generated.at`.
Your page's `generated.at` is new, so an "upstream changed" flag that a
note's edge carried would vanish in the dream.

So on an in-bundle edge you carry from a note (any role but `prior`),
keep the note's snapshot: its `last_modified` for that edge, or, if it
had none, the note's own `generated.at`. When edges from several notes
merge into one entry, keep the earliest. In the example in
`page-shape.md`, the venue call note had no `last_modified` and was
written at `2026-10-14T16:00:00-04:00`, so its edges carry that.

Never refresh a snapshot. Moving one after a re-read is a separate edit,
not part of a dream. On an external edge, carry what the note wrote and
add nothing. The check does not test snapshots; this is how a dream keeps
every flag it touches.

## Read dates on external citations

`x-animamesh-read-at: YYYY-MM-DD` on an external citation (a URL, a
document-store path, a descriptor) records when the source was read. It
is a convention, not a rule: validate checks only its shape, a date when
present (`animamesh/edge-date`); migration never adds it; and
`okf lineage --flagged` counts the external `evidence` citations that
have neither `x-animamesh-read-at` nor `last_modified`.

- Carry a note's `x-animamesh-read-at` or `last_modified` over as it is.
  When two notes read one source on different days, keep the earliest.
- Add one only for a source you read yourself in this session, with
  today's date.
- Never invent one.

## Tiers are derived, never stored

`okf lineage --claims <path>` lists each claim on a page with its tier,
derived from the entries its footnotes cite:

- **stated**: the entry has `author: human:<id>`. A person said it.
- **sourced**: the entry points at a record, a concept or an external
  document (a URL, a store path).
- **inferred**: the entry is a descriptor that names its premises, the
  ids of other entries in the same file (example below).
- **unknown**: the claim cites only `intent` sources, or a descriptor in
  words with no `author` and no premises.

```yaml
- { id: length, resource: "inferred from slot and run sheet", x-animamesh-premises: [slot, run-sheet] }
```

From weakest: unknown, inferred, stated, sourced. The weakest wins
through the graph: a claim that cites a concept whose own claims are
inferred reads as inferred. When a person confirms an inferred entry,
`x-animamesh-confirmed: { by: human:<id>, at }` goes on that entry. It
records who confirmed it and keeps the origin: the claim still reads
inferred, and the report names the person.

- Never write a tier into a file.
- Carry `author`, `x-animamesh-premises` and `x-animamesh-confirmed`
  unchanged, and never add an `author` the note did not record. Carry the
  entries a premises list names, so its ids still match, and update the
  list if you renamed one of them.
- Never cite an inferred claim to a document that does not state it. That
  launders an inference into "sourced". Keep its footnote on the inferred
  entry.
- Add no inference of your own. A number or a conclusion that no note or
  original states stays off the page.
