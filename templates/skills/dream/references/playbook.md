# Playbook: what to dream, and how to group it

`okf dream plan` tells you what a dream may absorb. You decide what goes
together. This reference covers both, and the tagging step that a brain
with no tags needs before its first dream.

## What the plan offers

A candidate is a note tagged `memory-layer: working` or
`memory-layer: episodic` that is not retired and not excluded below. The
plan lists every candidate under its folder, with its layer, its words,
its markings and how many concepts cite it as evidence:

```text
notes/talk/ (4 note(s), 1,240 words) - finished: settled 2026-11-07, 36 day(s) ago
  notes/talk/2026-11-01-draft.md  [working; 410 words; cited as evidence by 1; lineage will follow the successor]
  notes/talk/2026-11-02-template.md  [working; 0 words]
  notes/talk/2026-11-05-feedback.md  [working; 380 words; marked: finance]
  notes/talk/2026-11-07-logistics.md  [working; 450 words]
```

Absorb only what this list names. A note the plan neither offers nor
excludes (one with no `memory-layer` and a type outside the brain's
sources of truth, say `type: offer`) is not yours to retire. The check
has no rule for it, so this rule is yours to keep.

The word counts are body words, the same count your log entry uses for
"before" (`references/log-entry.md`): add up the counts of the notes you
absorbed.

The label after each folder says when its topic settled ("When to dream"
in `SKILL.md`): the later of its newest note's date and the date its
folder starts with (an event's day), so prep for a talk stays recent until
the talk is over. A topic that `ops/focus.md`, `ops/nags.md`,
`ops/watch-list.md` or a calendar row dated today or later still links,
by its own folder or one of its notes, is recent whatever its age. A link
to a whole area (its index) keeps nothing open. The plan ends with the
counts by label. A folder is not always one topic: when a folder holds a
finished topic and a recent one, dream the finished one and leave the
other's notes alone.

## What the plan never offers

The plan counts these in its "Never offered" line instead of listing
them:

- **Decisions** (`type: decision`), tagged or not.
- **Immutable records** (`immutable: true`). Notes that mirror another
  (`mirror-of`) are counted with them.
- **The constitution** (`type: constitution`, or an inherited one).
- **Sources of truth by type**: a concept with no `memory-layer` whose
  `type` is in the brain's `okf.sourceOfTruthTypes` (set in
  `animamesh.config.json`; by default `fact`, `reference`, `event` and
  `decision`). These are the originals: documents, transcripts, facts,
  records of events.
- **Dream pages** (`memory-layer: semantic`), which earlier dreams wrote.
- **`log.md`**.

The layer counts before the type. A concept with any `memory-layer` value
is never a source of truth by its type. So the usual supporting note,
`type: reference` with `memory-layer: working`, is a candidate, while a
`type: reference` original with no layer is not.

Cite anything in that list as often as you need. Never retire or edit
it: `okf dream check` fails a dream that retired or edited a decision, an
immutable record, the constitution, a source of truth by type or an
earlier dream page (D13). There is one exception: dating an undated
original that you cite as evidence (`references/dates-and-history.md`).
Frozen records take no edit at all, not even that date: upgrade gate U8
fails any change to an immutable record or the constitution. In `log.md`
the only change is your new entry; D14 fails a dream that changed or
dropped an older line.

Two more are never candidates, though the plan does not count them:
notes already retired (`status: deprecated`), and `index.md` files, which
are navigation, not notes. Adding a link to your new page in an
`index.md` is fine.

A later dream never adds to an earlier dream page. Editing or retiring
one fails D13. New notes on that topic go to a new page, which may cite
the old one.

## A candidate cited as evidence

The plan marks it "cited as evidence by N; lineage will follow the
successor". Being cited as evidence means the note needs a date. It does
not keep the note out of a dream: absorb it like any other note on its
topic.

Never edit its dependents (the concepts that cite it) to point at your
page. Their edges already follow the note's successor: after the dream
they read "absorbed into" your page, and flag only when something under
the page changes (`references/retiring.md` says what lineage does next).
Repointing an edge rewrites another file's record of what it relied on.
The check fails that edit (D13): a concept built on a note this dream
absorbed stays exactly as it was, and so does every original the notes
cited, apart from an inferred `date` (`dates-and-history.md`).

Two cases when the citing note is a candidate too:

- Both notes go to the same page. The page's `prior` entry for the cited
  note covers the edge; D8 does not ask for an `evidence` entry as well.
- They go to different pages. The citing note's page keeps an `evidence`
  edge to the cited note itself, not to the other page: D8 looks for the
  same target the note had. Lineage follows the successor from there.

## Tagging a brain that has no tags

When the plan says "No candidates" because the brain's supporting notes
carry no `memory-layer`, tag them before the first dream.

1. **List first.** Write down each note you would tag, the layer it gets,
   and the notes you would leave alone and why. Show the list to the
   person. Tag nothing until they agree.
2. **Pick the layer.** `memory-layer: working` for drafts, research, prep
   and running notes. `memory-layer: episodic` for records of what
   happened, written at the time: meeting notes, call notes, retros.
3. **Never tag an original or a source of truth**: documents,
   transcripts, facts, decisions, events. Never tag the constitution or
   `log.md`. A tag makes a note a dream candidate, and an original that a
   dream absorbs is no longer the live record under the page.
4. **Add, never change.** Tag only a note that has no `memory-layer`.
   Never change a tag that is there, least of all a dream page's
   `semantic`.
5. **The tag is the only edit.** Add the one line. Leave the body,
   `generated` and every other key as they are. Moving `generated` would
   void the note's checks: a `verified` event counts only when it is at
   or after `generated.at`.
6. **Its own commit, before the first dream.** Commit the tags alone, then
   run the plan again. In a brain without git, tag first and then run the
   plan, so the baseline copy it makes already has the tags.

```yaml
---
type: reference
title: Talk outline, second pass
memory-layer: working        # the one line you add
date: 2026-11-03
generated: { by: "human:tess", at: "2026-11-03T09:30:00-05:00" }
---
```

Why the separate commit: the check compares the dream with the brain as
it was before. If the tags and the dream share one change, "before" holds
the untagged notes. An untagged `type: reference` note is a source of
truth by type, so the check sees sources of truth retired and fails D13.

A brain may already have tagged an original, a rehearsal transcript
tagged `episodic`, say. The plan offers it like any other candidate.
Absorbing it passes the check. So does leaving it as it is and citing it
from the page as `evidence`, which keeps the word-for-word record live
under the page; a cited original needs a date
(`references/dates-and-history.md`).

## Grouping by topic

The plan lists candidates by folder. Folders are not topics: grouping is
your call, and no code does it for you.

- Dream what the person asked for: a folder, a topic or the whole brain.
- A topic is one thing an agent would ask about: one talk, one deal, one
  hire, one move. Notes about it from different weeks belong together.
- A topic may draw notes from several folders. A talk's drafts in
  `notes/talk/` and its feedback in `notes/feedback/` make one page.
- Unrelated topics never share a page, even when their notes share a
  folder. Notes on a talk and on an office move, side by side in
  `notes/talk/`, make two pages (`references/split-rule.md`).
- Keep each note whole on one page. Split a note only when its parts
  belong to different topics (`references/split-rule.md`).
- Before you write, note each group: its topic, its notes and its page
  path. The log entry needs them.
- Account for every candidate in scope: absorbed into a page, pruned
  (`references/retiring.md`), or left as it is for a reason you give in
  the log entry, such as marked notes the person excluded.

## Leaving marked notes out

A person may ask you to leave marked notes out of a pass. The plan shows
them: a marked candidate's line says `marked: <names>`, and the plan
counts "Marked candidates". When they ask:

- Skip every candidate that carries any marking. Leave it exactly as it
  is: not retired, and not cited as `prior`. A page that cites a candidate
  as `prior` has absorbed it, and D2 then fails unless it is retired.
- Put none of its text on any page.
- If a note you do absorb cites a marked note as `evidence`, your page
  still cites that marked note as `evidence` (D8), and still takes none
  of its text.
- In the log entry and your closing message, say how many marked notes
  you left out and under which markings. Never what they say.

When marked notes are in the pass, `references/markings.md` says how the
page carries their markings.
