# Worked example: dreaming a small workspace

A full before and after on a fictional pottery studio's brain. Every
command output below is real: this brain was dreamed with the engine and
the check passed. Use it as the shape to copy; your notes, topics and
numbers will differ.

Contents: the workspace before; step 1, the plan; step 2, grouping; steps
3 and 4, the page; step 5, retiring; step 6, amplify; step 7, the log
entry; step 8, the check.

## Before: the workspace

Three working notes in `notes/open-day/`, written over seven weeks, and
one fact they cite. The fact changed in place after the first note was
written, so that note's edge is flagged.

```markdown
---
type: fact
title: Community hall hire
date: 2026-11-15
generated: { by: human:nell, at: "2026-11-15T09:30:00-05:00" }
x-animamesh-history:
  - { as_of: 2026-09-01, was: "Hall hire is 180 for the day." }
sources:
  - { id: notice, resource: "hall committee price notice, 2026-11-15", author: human:nell }
---

# Community hall hire

Hall hire is 240 for the day, from 2026-11-15.[^notice]

[^notice]: The hall committee's price notice
```

```markdown
---
type: reference
title: Open day budget
memory-layer: working
date: 2026-10-04
generated: { by: human:nell, at: "2026-10-04T18:00:00-04:00" }
sources:
  - { id: hall, resource: ../../facts/hall-hire.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }
---

# Open day budget

First pass at the money for the winter open day. I want to keep the
whole thing to 400, because anything over 500 needs my own yes under the
constitution and I would rather not argue with myself in December.

The big cost is the hall. The community hall is 180 for the day,[^hall]
which is still cheaper than renting the church room twice. After that it
is small stuff: clay and glaze for the demo wheel, maybe 90 if Jo throws
four or five pots; printed flyers, 60 for the usual run from the print
shop; tea and biscuits, about 40. So 180 + 90 + 60 + 40 = 370, which
leaves 30 spare for anything I have forgotten. I thought about a banner
but it is not worth it this year.

[^hall]: Community hall hire, as of 2026-09-01
```

```markdown
---
type: reference
title: Open day volunteers
memory-layer: working
date: 2026-10-18
generated: { by: human:nell, at: "2026-10-18T20:10:00-04:00" }
---

# Open day volunteers

Talked to everyone after Thursday class. Jo is happy to run the demo
wheel in the morning, 10:00 to 13:00, and Sam will take over from 13:00
to 16:00 so Jo can have a break and look round. Priya offered to cover
the door and to sell raffle tickets, which she did last year too and
enjoyed. Nobody has offered to make the tea yet. I asked twice. If no
one turns up I will have to do it myself, which means nobody is free to
talk to people about classes, and that is the whole point of the day.
```

```markdown
---
type: reference
title: Open day plan
memory-layer: working
date: 2026-11-20
generated: { by: human:nell, at: "2026-11-20T09:15:00-05:00" }
sources:
  - { id: hall, resource: ../../facts/hall-hire.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-11-15 }
---

# Open day plan

Decided this morning: the open day is Saturday 2026-12-06, 10:00 to
16:00, in the community hall. Booked it.

The hall committee put the price up, so the hall is now 240 for the
day,[^hall] not the 180 I budgeted. Rather than go over 400 I cut the
flyer run in half, so flyers are 30 instead of 60, and dropped the spare.
New sum: 240 + 90 + 30 + 40 = 400, exactly on budget.

Still open: who makes the tea. Asked again at class, no luck.

[^hall]: Community hall hire, as of 2026-11-15
```

## Step 1: the plan

```text
$ node .claude/skills/dream/scripts/plan.mjs
okf dream plan - 3 candidate note(s) (working or episodic memory), by folder

notes/open-day/ (3 note(s), 348 words)
  notes/open-day/2026-10-04-budget.md  [working; 145 words]
  notes/open-day/2026-10-18-volunteers.md  [working; 104 words]
  notes/open-day/2026-11-20-plan.md  [working; 99 words]

Never offered: 0 decision(s), 0 immutable record(s), 1 constitution(s), 1 source(s) of truth with no memory-layer, 0 dream page(s) (memory-layer: semantic), and log.md.

Flagged edges in the brain: 1 (okf lineage --flagged). A dream keeps every flag it touches.
Marked candidates: 0. A dream page carries the union of its notes' markings, or the marked notes get a page of their own.

Sizes: candidates 3 file(s), 348 words, ~440 tokens; whole bundle 5 file(s), 378 words, ~490 tokens.

Baseline: the bundle as it is now, copied to $TMPDIR/anima-mesh-dream-riverside-2026-12-02-1000
Before the commit: okf dream check --baseline $TMPDIR/anima-mesh-dream-riverside-2026-12-02-1000
```

Write down the baseline path: this brain has no git, so the check needs
it. One flagged edge: see which with `okf lineage --flagged`.

```text
$ anima-mesh okf lineage --flagged --instance .
notes/open-day/2026-10-04-budget.md
  <- evidence: facts/hall-hire.md  [upstream changed since; fact changed since cited: as of 2026-09-01, now 2026-11-15; was "Hall hire is 180 for the day."]
```

## Step 2: grouping

All three notes are one topic, the winter open day: the budget, the
people and the plan for one event. One page, `topics/open-day.md`. Had
the folder also held notes on, say, the kiln repair, those would get a
page of their own (`split-rule.md`).

## Steps 3 and 4: read, then write the page

What the page does, line by line:

- `type: reference`, the notes' type; `memory-layer: semantic`.
- `date: 2026-11-20`, the latest as-of among the notes.
- `generated` is the dreamer's own: who wrote it and when. Nothing is
  copied from a note, and there is no `verified`.
- A `prior` entry per note, each with the note's `date` as its as-of.
- Two `evidence` entries to the one fact, one per as-of the notes relied
  on. `hall-sep` keeps the budget note's old as-of (2026-09-01) and its
  snapshot (the note's `generated.at`, since its edge had none), so the
  flag survives on the page. `hall` carries the plan note's as-of.
- The body opens with what the topic is, what was decided and what is
  still open. The old hall price stays, footnoted to the old as-of; the
  page never moves a claim to a newer value.
- Every sentence is footnoted, and every `prior` and `evidence` entry is
  cited at least once.
- 149 words against 348 before, and 1,817 characters, far under the
  12000-character cap. The chatter in the notes ("I thought about a
  banner") is dropped; every number, date, name and decision is kept.

```markdown
---
type: reference
title: Winter open day
memory-layer: semantic
date: 2026-11-20
generated: { by: claude-code/claude-opus-5-5, at: "2026-12-02T10:00:00-05:00" }
sources:
  - { id: budget, resource: ../notes/open-day/2026-10-04-budget.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-10-04 }
  - { id: volunteers, resource: ../notes/open-day/2026-10-18-volunteers.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-10-18 }
  - { id: plan, resource: ../notes/open-day/2026-11-20-plan.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-20 }
  - { id: hall-sep, resource: ../facts/hall-hire.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01, last_modified: "2026-10-04T18:00:00-04:00" }
  - { id: hall, resource: ../facts/hall-hire.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-11-15, last_modified: "2026-11-20T09:15:00-05:00" }
---

# Winter open day

The studio's winter open day is Saturday 2026-12-06, 10:00 to 16:00, in
the community hall, booked.[^plan] Decided: the budget holds at 400.[^plan]
Still open: nobody has offered to make the tea.[^volunteers][^plan]

## Budget

The budget is 400, under the 500 that needs Nell's yes.[^budget] The hall
was 180 for the day when it was set[^budget][^hall-sep] and is 240
now.[^plan][^hall] To stay at 400, flyers went from 60 to 30 and the spare
of 30 was dropped.[^plan] Clay and glaze for the demo wheel are about 90,
tea and biscuits about 40.[^budget]

## People

Jo runs the demo wheel from 10:00 to 13:00 and Sam from 13:00 to
16:00.[^volunteers] Priya covers the door and sells raffle
tickets.[^volunteers]

[^budget]: Open day budget, 2026-10-04
[^volunteers]: Open day volunteers, 2026-10-18
[^plan]: Open day plan, 2026-11-20
[^hall-sep]: Community hall hire, as of 2026-09-01
[^hall]: Community hall hire, as of 2026-11-15
```

## Step 5: retire the notes

Each note gains `status: deprecated` and `superseded_by`, and nothing
else: its body, `sources` and `generated` stay as they were.

```markdown
---
type: reference
title: Open day budget
memory-layer: working
status: deprecated
superseded_by: ../../topics/open-day.md
date: 2026-10-04
generated: { by: human:nell, at: "2026-10-04T18:00:00-04:00" }
sources:
  - { id: hall, resource: ../../facts/hall-hire.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }
---
...
```

## Step 6: amplify

Nothing to add here: every claim with an original in the brain already
cites it. In a brain where a note stated the hall price with no edge to
the fact, this is where the page would gain one (`amplify.md`).

## Step 7: the log entry

```markdown
# Bundle log

## 2026-12-02

### Dream: winter open day

Folded 3 working notes from `notes/open-day/` into [Winter open day](topics/open-day.md).
Before: 3 files, 348 words. After: 1 file, 149 words.
Kept: the flagged edge to the hall hire fact (it went from 180 to 240 after the budget was set).
Open: who makes the tea.

## 2026-10-04

### Open day notes started

Budget note for the open day.
```

## Step 8: the check

```text
$ node .claude/skills/dream/scripts/check.mjs --baseline $TMPDIR/anima-mesh-dream-riverside-2026-12-02-1000
okf dream check against $TMPDIR/anima-mesh-dream-riverside-2026-12-02-1000
dream page(s): topics/open-day.md
absorbed: notes/open-day/2026-10-04-budget.md, notes/open-day/2026-10-18-volunteers.md, notes/open-day/2026-11-20-plan.md
PASS D1   nothing deleted
PASS D2   every absorbed note is deprecated with a successor
PASS D2a  retiring changes only status, superseded_by and the retirement keys
PASS D3   a split lists every page in x-animamesh-superseded-by
PASS D4   a prune says why (x-animamesh-retired-reason)
PASS D5   each dream page's generated.at is fresh
PASS D6   each dream page's generated.by names the dreamer
PASS D7   absorbed notes are cited as prior
PASS D8   the originals are cited as evidence
PASS D9   every footnote on a dream page resolves
PASS D10  a dream page carries the union of its notes' markings
PASS D11  every history entry survives on the dream page
PASS D12  each absorbed note's date is recorded on its prior entry
PASS D12a evidence edges keep the earliest as-of the notes relied on
PASS D12b a dream never clears a flag
PASS D13  nothing the plan excludes, nothing the notes cited and nothing built on them was retired or edited
PASS D14  the log has the dream's entry, with files and words before and after
PASS D15  no new validate error anywhere in the bundle
PASS D16  each dream page fits the read cap
PASS U4   no concept lost
PASS U5   verification history kept; dates not moved
PASS U6   generated moves only with content
PASS U7   trust tiers move only for a reason
PASS U8   frozen records untouched
PASS U9   replacements resolve

PASS - the dream kept lineage; commit it
```

The flag moved from the retired note to the page, so anything built on
the old note now flags "upstream changed via" the page:

```text
$ anima-mesh okf lineage --flagged --instance .
topics/open-day.md
  <- evidence: facts/hall-hire.md  [upstream changed since; fact changed since cited: as of 2026-09-01, now 2026-11-15; was "Hall hire is 180 for the day."]

1 flagged edge(s) in 1 concept(s); 0 built on them; 0 edge(s) into absorbed or replaced concepts; 0 external evidence citation(s) with no read date; 0 inferred date(s) to confirm
```

Then commit (and push, in a git brain). Agents that declared
`notes/open-day/` in their `reads:` now read the page instead of the
three notes.
