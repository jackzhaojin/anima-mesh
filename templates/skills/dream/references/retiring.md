# Retiring absorbed notes

A dream never deletes. Every note it absorbed stays where it is, and you
retire it: a small frontmatter edit that says where its knowledge lives
now. Lineage and agents follow that pointer to your page.

## Absorbed into one page

Set `status: deprecated` and name the page in `superseded_by`. If the
note had `status: draft` or `stable`, replace it.

```yaml
---
type: reference
title: Talk draft
memory-layer: working
status: deprecated                          # added
superseded_by: ../../topics/talk-prep.md    # added
date: 2026-11-01
generated: { by: "human:tess", at: "2026-11-01T10:00:00-05:00" }
sources:
  - { id: rate, resource: ../../facts/rate-card.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }
---
```

The path resolves from the note's own folder, like every path in a
brain. From `notes/talk/2026-11-01-draft.md`, the page
`topics/talk-prep.md` is `../../topics/talk-prep.md`, or
`/topics/talk-prep.md` from the bundle root. A bare
`topics/talk-prep.md` would mean `notes/talk/topics/talk-prep.md`, which
does not exist, and D2 and U9 fail a successor that does not resolve.

`okf dream check` then wants:

- D2: the note is `status: deprecated`, with a successor that resolves.
- D7: the page cites the note as `prior`.
- D12: when the note has a `date`, that `prior` entry records it as
  `x-animamesh-as-of`.

## Split across pages

A note whose content went to two pages names both in
`x-animamesh-superseded-by`, a list:

```yaml
status: deprecated
x-animamesh-superseded-by:
  - ../../topics/talk-prep.md
  - ../../topics/office-move.md
```

List every page that took part of it, and leave `superseded_by` out: it
holds one path only, and D3 reads only the list. A page counts when the
note names it or when the page cites the note as `prior`; D3 fails a
split whose list misses one. Each of those pages cites the note as
`prior` (D7). `references/split-rule.md` says when to split and what
each page must carry.

## Pruned: nothing worth carrying

A note with nothing worth carrying, such as an empty stub or a template
nobody filled in, is pruned: `status: deprecated`, a one-line
`x-animamesh-retired-reason`, and no successor.

```yaml
status: deprecated
x-animamesh-retired-reason: "An empty template; nothing was ever written in it."
```

- D4 fails a note retired with no successor and no reason.
- A note gets a successor or a reason, never both: `validate` warns
  `animamesh/successors` on a note with both.
- If any page cites the note as `prior`, it was absorbed, not pruned.
  Name that page as its successor.
- Name each prune and its reason in the log entry
  (`references/log-entry.md`).

Prefer absorbing. Edges into a pruned note go quiet: they read "retired"
and never flag again. Agents that read its folder still see it, because
only absorbed notes are swapped for their successor. So never prune a
note to avoid carrying its history, markings or flags, or a note that
something else cites.

## What retiring never touches

Retiring edits only four keys: `status`, `superseded_by`,
`x-animamesh-superseded-by` and `x-animamesh-retired-reason`. Leave
everything else as it was: the body, `generated`, `verified`, `sources`,
`date`, `x-animamesh-history` and `markings`.

The check treats those four keys as lifecycle, not content, so retiring
voids no verification. Touch anything else and it fails D2a ("retiring
changes only status, superseded_by and the retirement keys"). The upgrade
gates add their own reasons:

- Moving `generated` on a note you only retired fails U6: a new
  `generated` would void its checks.
- Changing or dropping a `verified` event or a history entry fails U5.
- Editing the body or `sources` gains you nothing either: the check reads
  every absorbed note as it was before the dream.

And three rules that are never bent:

- **Never delete, move or rename a note.** D1 fails a path that existed
  before the dream and is gone, and U4 fails a lost concept. A rename is
  a delete to both.
- **Never retire anything the plan excluded.** D13 fails a retired
  decision, immutable record, constitution, source of truth by type or
  earlier dream page. Retire only candidates the plan listed
  (`references/playbook.md`).
- **Never edit a retired note's dependents.** Their edges follow the
  successor, as the next section shows. D13 catches such an edit only
  when the dependent is something the plan excludes; everywhere else the
  rule is yours to keep.

## What lineage does next

After the dream, `okf lineage` follows your pointers. Here is a quote
that cited the talk draft, read two levels deep
(`okf lineage offers/2026-12-quote.md --depth 2`):

```text
offers/2026-12-quote.md - Workshop quote
  <- evidence: notes/talk/2026-11-01-draft.md  [absorbed into topics/talk-prep.md; upstream changed via topics/talk-prep.md]
     => topics/talk-prep.md - Talk prep
        <- prior: notes/talk/2026-11-01-draft.md
        <- prior: notes/talk/2026-11-05-feedback.md
        <- prior: notes/talk/2026-11-07-logistics.md  [absorbed into topics/office-move.md]
        <- evidence: facts/rate-card.md  [fact changed since cited: as of 2026-09-01, now 2026-12-01; was "Rate 140 per hour"]
        <- evidence: notes/talk/2026-11-04-rehearsal-transcript.md
        <- evidence: facts/venue.md
        <- evidence: facts/lease.md
        <- guidance: decisions/2026/2026-10-20-talk-format.md
```

What each part means, and what it asks of your page:

- **"Absorbed into" is a label, not a flag.** An edge into a retired note
  that names a successor (`superseded_by`, or `x-animamesh-superseded-by`
  with one path or a list) reads "absorbed into" and the page's path. For
  a split it names every page, and each one is followed and checked; an
  edge from one of those pages names only the others, as the logistics
  line above shows. When a successor was itself retired, lineage follows
  the chain to live pages, at most 8 hops, and stops safely on a loop.
- **No compare with the page.** An edge into an absorbed note never
  compares dates or times with its successor. Your page is newer than
  every note it absorbed: its `generated.at` is fresh, and its `date` is
  the latest as-of of all it absorbed. Comparing would flag every
  dependent of an older note right after each dream. The edge is still
  compared with the note itself, which retiring froze (D2a), so a flag it
  had before the dream stays and none is added: a dream never clears a
  flag. Edges into a pruned note go quiet.
- **The one flag is "upstream changed via" the page.** An edge into an
  absorbed note flags only when one of its page's own non-prior edges
  flags. So the page's `evidence` edges carry change forward: when an
  original under the page changes, the page's edge to it flags, and every
  concept that cited a note the page absorbed flags through the page.
  Above, the rate card changed after the draft cited it. The page kept
  the draft's old as-of, so its edge flags, and the quote flags "upstream
  changed via" the page. A page that leaves out an original's evidence
  edge cuts that path: D8 fails a page that drops an evidence edge its
  notes had, and D12a fails one whose as-of moved later.
- **Quiet edges never flag:**
  - `prior` edges;
  - every edge of a concept that is retired (`status: deprecated`) or
    `immutable: true`. Your retired note's own edges go quiet the moment
    you retire it, which is why the page must carry them;
  - an edge into a retired note with no successor (a prune), which reads
    "retired". A successor that does not resolve also reads "retired",
    and U9 and D2 fail it.
- **The tree.** Reading down, a non-prior edge into an absorbed note
  continues into its successor (the `=>` line). A `prior` edge continues
  into the note itself, to show its history; its own edges show there,
  quiet.
- **The whole brain.** `okf lineage --flagged` lists every flagged edge,
  then every concept built on a flagged one, with the path back to the
  flag. Its summary counts edges into absorbed or replaced concepts; that
  count is information, not a flag.
- **Agents read the page, not the notes.** When an agent's `reads:` names
  a note you absorbed, the harness shows its live successor instead
  ("absorbed into ...; showing ..."). A folder read drops absorbed notes
  before its 20-file cap and adds their successors within the same cap.
  Links in the focus file follow successors the same way, and the trust
  section counts absorbed notes in one line. An explicit read-request for
  the note by name still gets the note. A pruned note has no successor,
  so agents still see it. This is how a dream really shrinks what agents
  read.
