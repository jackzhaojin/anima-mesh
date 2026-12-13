# Dreaming: compaction that keeps lineage (v3.2)

A brain collects raw memory: drafts, call notes, feedback, prep and
running notes. Agents that read all of it every run spend their context on
old drafts. A **dream** rereads that raw memory and rewrites it into fewer,
better pages, one per topic, so agents read less and know more.

In AnimaMesh a dream must also keep lineage, and where it can, add to it:
every sentence on a dreamed page still traces back, through a footnote, to
the notes it absorbed and to the original documents under them. Nothing is
deleted; absorbed notes are retired with a pointer forward.

![The sample brain's advisory day rate changes and the claim built on it flags; a dream folds four prep notes into one page, keeps the flag, and okf dream check passes](traceable-memory.gif)

The still: [traceable-memory.png](traceable-memory.png). Every word and
number in both comes from [the sample brain](sample-brain/README.md) and
the engine's real CLI output.

Dreaming is **agentic first**. The model does the reading, grouping and
writing; code guides it before and checks it after:

| Part | What it does | Where |
|---|---|---|
| The `dream` skill | reads, groups, writes the page, retires the notes, writes the log entry | `templates/skills/dream/`, installed into each brain by `export-local` |
| `okf dream plan` | lists what may be absorbed and what never is, with sizes; copies the bundle as the baseline | engine CLI |
| `okf dream check` | the gate before the commit: a deterministic pass or fail | engine CLI |

v3.2.0 dreams in a local session (Claude Code, Codex): the edit hook checks
each write, and `okf dream check` gates the commit. Scheduled cloud
dreaming is later; from v3.2.2 the hub names what is ready once a month
(see "When to dream").

## What may be absorbed

Candidates are notes tagged `memory-layer: working` or `memory-layer:
episodic` (see [memory layout](memory-layout.md)). A dream never absorbs:

- decisions, `immutable` records and the constitution;
- sources of truth by type: a `fact`, `reference`, `event` or `decision`
  with no `memory-layer` (the brain's `okf.sourceOfTruthTypes`);
- dream pages (`memory-layer: semantic`) and `log.md`.

A working note that another concept cites as `evidence` is still a
candidate: lineage follows the successor (see
[lineage.md](lineage.md#after-a-dream)).

A brain whose supporting notes carry no `memory-layer` tag has nothing to
dream yet. Tag the drafts and working notes first (`working`, or
`episodic` for records of what happened, such as meeting notes), in their
own commit, then plan. Never tag an original: a transcript, a document, a
fact or a decision stays a source the pages cite.

```bash
pnpm cli okf dream plan --instance <brain>
```

The plan lists candidates by folder, with words and markings, and flags
any cited as evidence. It reports undated sources of truth (a date comes only from a file
name or `generated.at`, marked `x-animamesh-date-inferred: true`; never
invent one), the flagged edges in the brain (a dream keeps every flag it
touches), and sizes. It writes nothing in the brain: it copies the bundle
to a folder outside it, `$TMPDIR/anima-mesh-dream-<brain id>-<date-time>/`
(or `--baseline-out <folder>`), and prints the path. `--json` prints the
same with `schema: "anima-mesh/dream-plan@1"`. Grouping candidates by
topic is the agent's call, not code's.

## When to dream

A dream page is final: a later dream never adds to it, so a topic that is
dreamed while it is still moving ends up in fragments. A topic dreams
once, after it settles (v3.2.2). The plan labels each folder of
candidates, from dates and links only:

| Label | When | What the skill does |
|---|---|---|
| finished | it settled at least `settleDays` ago (30 by default) | dreams it |
| old | it settled over a year ago | dreams it like a finished topic, for now |
| recent | it settled inside the window, its event is still ahead, or the brain's ops files still link it | waits |
| undated | no date on its notes or its folder | judges from the notes |

A topic **settles** on the later of its newest note's date (`date`, else
the date its file name starts with, else `generated.at`) and the date its
folder starts with, so a talk's prep stays recent until the talk is over.
It is **still linked** when `ops/focus.md`, `ops/nags.md`,
`ops/watch-list.md`, or an `ops/calendar.md` row dated today or later,
links one of its notes or its own folder (`folder/` or
`folder/index.md`); a link to a whole area's index keeps nothing open.
Git dates are not used: migrations and renames touch every file.

The skill dreams finished and old topics and holds recent ones. It dreams
a recent topic only when the person asked for that topic (their ask beats
the label) or the topic is clearly over, and names the reason in the log
entry; it holds a finished topic whose notes say it continues. The check
does not gate timing; it gates lineage.

`settleDays` is the brain's choice, in `animamesh.config.json`:

```json
{ "dream": { "settleDays": 30 } }
```

`--today yyyy-mm-dd` plans as of another day (the machine's date by
default). On the first beat of each month the hub's prompt lists the
finished and old topics, biggest first, and the hub gives them one line
in its brief; the principal decides, and runs the dream on their machine.

## The dream page

```yaml
# topics/talk-prep.md
type: reference                 # the absorbed notes' type
title: Talk prep
memory-layer: semantic          # a dream page: never a candidate, never a source of truth by type
date: 2026-11-05                # the latest as-of among the absorbed notes
markings: [finance]             # the union of the absorbed notes' markings
generated: { by: claude-code/claude-opus-5-5, at: "2026-12-02T10:00:00-05:00" }
x-animamesh-history:            # every history entry the absorbed notes carried
  - { as_of: 2026-10-01, was: "draft one" }
sources:
  - { id: draft, resource: ../notes/talk/2026-11-01-draft.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-01 }
  - { id: feedback, resource: ../notes/talk/2026-11-05-feedback.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-05 }
  - { id: rate, resource: ../facts/rate-card.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }
  - { id: rehearsal, resource: ../notes/talk/transcript.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-11-04 }
```

Each claim on the page is a sentence with a footnote, `[^rate]`, keyed to
one of its own `sources`. Each absorbed note becomes `status: deprecated`
with `superseded_by: <the page>` (a note split across two pages lists both
in `x-animamesh-superseded-by`; a note pruned with no successor says why in
`x-animamesh-retired-reason`). The log gets an entry with the files and
words before and after.

## The check

```bash
pnpm cli okf dream check --instance <brain>                         # a git brain: since HEAD
pnpm cli okf dream check --instance <brain> --baseline <the plan's copy>   # a brain without git
```

It finds the dream itself: the pages it wrote (new `memory-layer:
semantic` pages and the successors of notes it retired) and the notes it
absorbed. Then it fails on any of these, by rule id:

| Rule | Fails when |
|---|---|
| D1 | anything was deleted |
| D2 | an absorbed note is not deprecated with a successor that resolves |
| D2a | retiring a note changed more than its lifecycle keys (`status`, `superseded_by`, `x-animamesh-superseded-by`, `x-animamesh-retired-reason`) |
| D3 | a note split across pages does not list every page in `x-animamesh-superseded-by` |
| D4 | a note retired with no successor does not say why |
| D5 | a page's `generated.at` is not later than the notes it absorbed (copied) |
| D6 | a page's `generated.by` is not an actor (or not `--dreamer <actor>`, which takes `*`) |
| D7 | a page does not cite each absorbed note as `prior` |
| D8 | a page does not cite, as `evidence`, the originals its notes cited (for a split note, at least one of its pages does) |
| D9 | a footnote on a page matches none of its sources |
| D10 | a page does not carry the union of its notes' markings |
| D11 | a history entry of an absorbed note is missing from the page (for a split note, from all of its pages) |
| D12 | an absorbed note's `date` is not recorded as `x-animamesh-as-of` on its `prior` entry |
| D12a | no evidence edge to an original carries an as-of as early as the one an absorbed note relied on, which would drop a "fact changed since cited" flag (one original may appear once per as-of; the earliest counts) |
| D12b | an absorbed note's flagged edge ("upstream changed" or "fact changed since cited") is no longer flagged on any page it went into: a dream never clears a flag |
| D13 | something the plan excludes, an original the notes cited, or a concept built on an absorbed note was edited, or anything but a working or episodic note was retired (citing is fine; dating a cited original with `x-animamesh-date-inferred: true` is the one allowed edit) |
| D14 | the log has no entry with files and words before and after, or lost an old line |
| D15 | `validate` shows a new error anywhere in the bundle (citing an undated note as evidence makes it a source of truth that needs a date) |
| D16 | a page is longer than 12000 characters, the cap at which an agent's declared read is cut |
| D17 | a page is not `memory-layer: semantic`, does not keep the type its notes share, or does not carry the latest as-of among them as its `date` |

It also runs the upgrade gates U4 to U9 (no concept lost, verification
kept, `generated` moved only with content, trust tiers, frozen records
untouched, replacements resolve). Exit 1 on any failure; fix and rerun
before the commit. `--json` prints `schema: "anima-mesh/dream-check@1"`.

## After the dream

`okf lineage` on the page reaches every original; an edge into an absorbed
note reads "absorbed into <page>", keeps any flag it already had, and
flags when an original under the page changes. Agents read the page, not
the notes. See
[lineage.md](lineage.md#after-a-dream).

## How to run one

1. **Install the skill.** `anima-mesh export-local --instance <brain>`
   puts the `dream` skill in `.claude/skills/dream/` (and links
   `.agents/skills` for Codex). It travels with the brain.
2. **Tag, if nothing is tagged yet** (above), in its own commit.
3. **Ask for it** in a local session in the brain: "dream the working
   notes in `notes/talk/`", or "these drafts are piling up, compact them".
   The skill runs eight steps: plan, group, read, write the page, retire
   the notes, amplify (add evidence edges the notes lacked, where the
   original in the brain states the claim), write the log entry, check.
4. **Review and commit** once `okf dream check` says PASS. The log entry
   says what was folded and the files and words before and after; the
   closing message names any edges it proposes on other concepts (it never
   edits them).

The skill's references are self-contained, so on a machine that runs
nothing new the agent can follow them by hand and the check runs wherever
the engine runs for that brain. A full worked example, with real plan and
check output, is in the skill
(`templates/skills/dream/references/worked-example.md`); the sample brain
has a dreamed workspace
([audit prep](sample-brain/bundle/crm/engagements/2026-harborlight-content-audit/audit-prep.md)).

**How the skill is tested.** Seven fictional brains in
`templates/skills/dream/evals/` (a talk prep, a fact that changed, marked
notes, two topics in one folder, thin lineage to amplify, things a dream
must not absorb, and a needle-recall set), each dreamed three times with
the skill and three times without it, graded by `okf dream check` and the
other deterministic checks in `grade.mjs`, and by a grader for
faithfulness, citation support, recall, amplify and split.

