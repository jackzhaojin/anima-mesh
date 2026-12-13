---
type: design
title: "The dream skill and its evals"
date: 2026-12-12
relates-to: [01-upgrade-spec.md, 02-decisions.md, 04-build-plan.md, DEFINITION-OF-DONE.md]
author: claude-code (Opus 5.5), from the operator's direction on 2026-12-12
status: agreed design, revised 2026-12-12 with the review fixes (02-decisions.md, R1 to R38); build with skill-creator
---

# The dream skill and its evals

The operator's direction: "I would like dream to be a skill, but a large
one with lots of references... and then also have evals... agentic evals,
on what's expected and what's good... using the skill creator, make sure we
create a really good skill." And: "we need to determine stuff outside of
the skill so it can be checked."

So there are three parts. The **skill** does the dreaming. **Code outside
the skill** (`okf dream plan`, `okf dream check`) guides it and gates it.
The **evals** prove the skill dreams well. The skill ships from the engine
and reaches every brain, wherever that brain runs (02, R18).

References like "(02, R5)" point at the review fixes in
[02-decisions.md](02-decisions.md), "Review fixes and additions". They are
binding; where this file and that list ever differ, the list wins.

## What a dream is

A dream rereads raw memory (notes tagged `memory-layer: working` or
`episodic`) and rewrites it into fewer, better pages, so agents read less
and know more. Code lists the candidates by folder; the agent decides which
notes make one topic and how many pages to write (02, R16). In AnimaMesh a
dream must also keep lineage, and where it can, strengthen it:

- **Keep:** every sentence on a dream page traces through a footnote to the
  notes it absorbed (`prior`) and to the original documents or transcripts
  (`evidence`). Absorbed notes are retired with a pointer forward, never
  deleted. Dates, history, flags and markings survive.
- **Amplify:** while reading, the dreamer finds claims that cite nothing,
  or cite only a note, when the original source of truth is in the brain.
  It adds the missing `evidence` edges on the dream page. It may propose
  edges on other concepts in its log entry and its closing message, but it
  does not edit them in v3.2.0.

### What may be absorbed

`okf dream plan` offers only notes tagged `memory-layer: working` or
`episodic`, listed by folder. It never offers (02, R16):

- decisions (`type: decision`), tagged or not;
- `immutable` records;
- the constitution;
- sources of truth that carry no `memory-layer`: a concept with no layer
  tag whose type is in `okf.sourceOfTruthTypes` (default `fact`,
  `reference`, `event`, `decision`) (02, R1);
- `log.md`;
- `memory-layer: semantic` pages, which earlier dreams wrote (02, R17).

A concept that carries any `memory-layer` value is never a source of truth
by its type (02, R1). So the usual supporting note, `type: reference` plus
`memory-layer: working` (the memory-layout convention), is a candidate,
while a `type: reference` original with no layer is not.

A candidate that another in-bundle concept cites as `evidence` is still
offered, marked "cited as evidence by N; lineage will follow the
successor". Being cited as evidence makes a note need a date; it does not
stop a dream from absorbing it. A dream may absorb it like any other note,
and leaves its dependents alone: their edges follow the successor
(02, R1, R5).

A brain whose supporting notes carry no `memory-layer` tags gets no
candidates. Before its first dream, the supporting notes are tagged
`memory-layer: working` in their own commit (the playbook below says how;
02, R26).

## The skill

Built with skill-creator (`~/.claude/skills/skill-creator/`). Source of
truth in the engine at `templates/skills/dream/`, pinned to the engine tag.
`export-local` installs it into every brain (see "Every brain gets the
skill" below).

```
templates/skills/dream/
  SKILL.md                      the workflow: plan, group, read, write, retire, amplify, log, check
  references/
    playbook.md                 what may be absorbed and what never is; tagging a brain that has no tags; grouping by topic
    page-shape.md               the dream page: frontmatter, sections, footnotes, length
    citing.md                   footnotes keyed to sources[].id; prior vs evidence vs guidance; tiers; read dates
    dates-and-history.md        as-of dates, x-animamesh-history, keeping "fact changed since cited"
    markings.md                 union of markings; never move marked content into an unmarked page
    split-rule.md               one file, one lineage; when to split a page in two
    retiring.md                 deprecated + superseded_by; x-animamesh-superseded-by for a split; x-animamesh-retired-reason; what lineage does next
    amplify.md                  finding and adding missing evidence edges, and what not to touch
    log-entry.md                the log.md entry: what merged, files and words before and after
    worked-example.md           a full before and after on a fictional workspace
    failure-modes.md            what goes wrong and how to avoid it
  scripts/                      node only, no dependencies: thin wrappers that call the engine CLI (for example plan.mjs, check.mjs)
  evals/                        engine only; never installed into a brain
    evals.json                  prompts, fixture names and assertions (skill-creator's evals.json schema)
    grade.mjs                   the deterministic grader (node)
    fixtures/                   fictional brains (see "Fixtures")
    keys/                       answer keys for the judgment grader, kept outside every fixture
templates/skills/dream-workspace/   skill-creator's eval workspace; listed in .gitignore
```

`SKILL.md` stays short and points at the references. Its frontmatter is
`name: dream` and a description that triggers on requests like "dream
these notes", "compact my working notes" or "too many notes in this
folder". Each reference is self-contained: an installed skill cannot see
the engine's `docs/`.

### What each reference must teach

**playbook.md.** The candidates and exclusions in "What may be absorbed",
in full. Code lists candidates by folder; grouping them by topic is the
agent's call, and a topic may draw notes from more than one folder. A
candidate cited as evidence is absorbed like any other; never edit its
dependents to point at the page. Never touch anything the plan excluded,
other than citing it. Tagging a brain that has no tags (02, R26): list the
supporting notes it would tag, and tag them once the person agrees:
`memory-layer: working` for drafts, research, prep and running notes, or
`episodic` for records of what happened (meeting notes, retros). Never tag
an original or a source of truth (documents, transcripts, facts,
decisions, events), the constitution or `log.md`: a tag makes a note a
dream candidate. The tag is the only edit: no body change, `generated`
untouched. The tagging lands in its own commit, before the first dream.

**page-shape.md.** The dream page (02, R17):
- `type`: the absorbed notes' type (under the memory-layout convention,
  `reference`). If they differ, the type most of them share, and the log
  entry names the choice.
- `memory-layer: semantic`, so the page is neither a source of truth by
  its type nor a dream candidate later.
- `date`: the latest as-of among the absorbed notes, which is the latest
  `date` any of them carries. If none carries one, the latest date
  migration would infer for them (the ISO date at the start of a file
  name, else the date part of `generated.at`), with
  `x-animamesh-date-inferred: true`. The page also carries that flag when
  the date it takes was itself inferred.
- `generated: { by, at }`: `by` names the dreamer (the agent and model,
  for example `claude-code/<model>`); `at` is the time of writing, RFC
  3339 with an offset. Never copied from a note.
- No `verified`. The page is new text, unverified until someone checks
  it; never copy a note's `verified`.
- `sources`: a `prior` entry for each absorbed note, an `evidence` entry
  for each original, `guidance` where a rule or style doc shaped the page
  (citing.md).
- `markings`: at least the union of the absorbed notes' markings
  (markings.md).
- `x-animamesh-history`: every entry of every absorbed note
  (dates-and-history.md).
- Body: first what the topic is, what was decided and what is still
  open, so an agent reading only this page can answer those three; then
  the facts, every claim a footnoted sentence.
- Length: under 6000 characters, the cap at which a declared read is cut
  (`MAX_READ_CHARS`, `run-core.ts:726`). A page that would run longer is
  split by sub-topic (split-rule.md); facts are never dropped to fit.

**citing.md.**
- A claim is a footnoted sentence: `[^id]`, where the id matches a
  `sources[].id` on the same page. Ids are unique per file. When two
  absorbed notes use one id for different sources, rename it on the page
  and update the footnotes and any history `sources` lists to match.
- Roles: `prior` for each absorbed note, carrying the note's `date` as
  `x-animamesh-as-of` (none when the note has no date); `evidence` for each
  original the notes relied on (documents, transcripts, facts, records);
  `guidance` for rules or style that shaped the page. `intent` is not
  support: a claim whose footnotes cite only `intent` sources warns and its
  tier reads as unknown (02, R24).
- Every `prior` and `evidence` entry is cited by at least one footnote;
  an uncited one warns under the one-file-one-lineage checks (`intent` and
  `guidance` are exempt). If an absorbed note added nothing new, footnote
  the sentence it repeats to it as well.
- Edge as-of (02, R19): `x-animamesh-as-of: YYYY-MM-DD` belongs on every
  non-prior edge to an in-bundle concept with a valid `date`. On an
  evidence edge carried from an absorbed note, copy the as-of the note
  recorded: never today's date, never the original's current `date`
  (dates-and-history.md says why). An amplified edge takes the date of the
  value its claim states (amplify.md). In a migrated brain,
  `animamesh/edge-as-of` warns on an `evidence` edge to a dated source of
  truth that has no as-of.
- Read dates (02, R20): `x-animamesh-read-at: YYYY-MM-DD` on an external
  citation (a URL, a document store path, a descriptor) records when the
  source was read. In v3.2.0 this is a convention: only its shape is
  checked (a date when present), migration never backfills it, and
  `okf lineage --flagged` counts external evidence citations that have
  neither `x-animamesh-read-at` nor `last_modified`. Carry a note's
  `x-animamesh-read-at` or `last_modified` over as it is. Add one only for
  a source the dreamer itself read in this session, with that day's date.
  Never invent one.
- Tiers (stated, sourced, inferred) are derived, never stored. Carry
  `x-animamesh-premises` and `x-animamesh-confirmed` over unchanged. Never
  cite an inferred claim to a document that does not state it: that
  launders an inference into "sourced".

**dates-and-history.md.** (02, R1, R19, R21)
- A concept's `date` is its as-of: when the fact was true or observed.
  `generated.at` is when the file was written. "Dated" means `date` is
  `YYYY-MM-DD` or an RFC 3339 date-time with an offset; a month alone is
  undated.
- History shape: each `x-animamesh-history` entry is `{ as_of:
  YYYY-MM-DD (required), was: one-line string (required), sources: [ids of
  this file's own sources entries] (optional), recorded: RFC 3339
  date-time with offset (optional) }`, oldest first, each `as_of` earlier
  than the next and than the concept's `date`. A `sources` id must match an
  entry in the same file, so an old source stays as a `prior` entry. The
  key is plain `as_of` because the entry sits inside an `x-animamesh-*`
  key. `validate` checks the shape as warnings (`animamesh/history`);
  upgrade-check U5 and `okf dream check` check the append rule by
  comparing before and after.
- A changed fact is edited in place: the body states the new value,
  `date` moves forward, and one entry with the old as-of and a one-line
  `was` is appended. A correction to the same as-of appends nothing. A
  dream never changes a fact; it carries what the notes said.
- On the dream page: each absorbed note's `date` goes on its `prior`
  entry as `x-animamesh-as-of`, and every history entry of every absorbed
  note is carried with the same `as_of` and `was` (its `sources` ids
  renamed if needed, still resolving), merged oldest first. Two entries
  from different notes can share an `as_of`: keep both, because the check
  matches each by `as_of` and `was`; `animamesh/history` may warn on the
  tie, and the log entry says so.
- Keeping "fact changed since cited". An edge flags when its
  `x-animamesh-as-of` is earlier than the cited concept's current `date`
  (dates compared as written). The history entry with the latest `as_of`
  on or before the edge's as-of names the value the edge relied on ("was
  ..."); with none, the message says the value predates the recorded
  history. A `prior` edge never flags this, and neither does an edge with
  no as-of. So when an absorbed note's evidence edge was flagged, the
  page's evidence edge to the same original keeps the note's old as-of,
  and the claim keeps the old value with its footnote. The flag then shows
  on the page, and every dependent of a note absorbed into the page flags
  "upstream changed via" the page (02, R5). A dream never clears a flag.
  It may name the change under "still open"; moving the claim to the new
  value is a separate, checked edit.
- When absorbed notes cite one original at different as-of dates, keep one
  `evidence` entry per as-of (distinct ids, same resource) and footnote
  each claim to the entry it relied on.
- `x-animamesh-date-inferred: true` marks a date migration guessed. Only a
  person who confirms the date deletes it; a dream keeps it.

**markings.md.**
- The page's `markings` cover the union of the absorbed notes' markings;
  `okf dream check` fails otherwise.
- Never move marked content into an unmarked page. When some notes are
  marked and the rest are not, either the whole page carries the marking,
  or the marked content goes to its own marked page and the rest to an
  unmarked one (split-rule.md). Both pass; prefer the split when the
  marking would hide content that others need.
- Never drop, rename or loosen a marking. Never copy marked text into the
  log entry or the closing message: `log.md` carries no marking.
- A person may exclude marked notes from a pass. The first real dream does
  (see "The first real dream"). `okf dream plan` lists marked notes.

**split-rule.md.**
- One file, one lineage: a file's `sources` is its whole lineage, and its
  body claims cite into it with footnotes.
- When a page's footnoted sentences fall into groups that share no
  sources, `validate` warns that the file is a split candidate: write two
  pages instead. Unrelated topics never share a page, even when they share
  a folder.
- A note whose content goes to two pages is a split. It lists every page
  in `x-animamesh-superseded-by` (a list), and each page cites it as
  `prior` and carries the `evidence` edges for the part it took. Lineage
  reports and checks every successor (02, R5).
- A page that would pass the read cap is split by sub-topic.

**retiring.md.**
- An absorbed note gets `status: deprecated` and `superseded_by: <page
  path>`. A split gets `x-animamesh-superseded-by: [<page>, <page>]`. A
  prune (a note with nothing worth carrying, so no successor) gets `status:
  deprecated` and `x-animamesh-retired-reason: <one line>`. Prefer
  absorbing to pruning: edges into a pruned note go quiet.
- Retiring edits only these keys: not the body, `generated`, `verified` or
  `sources`. Upgrade-check treats them as non-content (`TRIVIAL_KEYS`, 02,
  R2), so retiring voids no verification.
- Never delete a file. Never retire anything the plan excluded. Never edit
  a retired note's dependents.
- What lineage does next: the section "Lineage after a dream" below, in
  full.

**amplify.md.**
- While reading, find claims that cite nothing, or cite only a note, where
  the original source of truth is in the bundle. Add the missing `evidence`
  entry on the dream page and footnote the claim to it.
- An edge is right only when the source states what the sentence says.
  Its as-of is the source's current `date` when the current value supports
  the claim. When the claim states an older value found in the source's
  history, use that entry's `as_of`; the edge then flags "fact changed
  since cited", which is true. When nothing in the source supports the
  claim, add no edge and keep the footnote to the note it came from.
- In-bundle sources only; no network.
- Edges on other concepts are proposals: list them in the log entry and
  the closing message. Do not edit those concepts in v3.2.0.

**log-entry.md.** One entry in `log.md` per dream, in the log's own format
(newest first, under the day's `## YYYY-MM-DD` heading). It names the pages
written, the notes absorbed (or their folder and count), any split or
prune, and the files and words before and after. The exact form
`okf dream check` reads is set in WP2 (`src/okf/dream.ts`), and this
reference copies it. Proposed edges and open questions go here too; marked
text never does.

**worked-example.md.** A full before and after on a fictional workspace:
the plan output, the grouping, the dream page with its footnotes and
history, the retired notes, the log entry and the check output. It may
mirror the sample brain's workspace and dreamed page (02, R30), but it is
complete on its own.

**failure-modes.md.** What goes wrong, how to avoid it, and which check
catches it: invented facts; dropped numbers, dates or history entries; a
reworded `was`; laundered inferences; a copied `generated.at` or
`verified`; a refreshed as-of that hides a changed fact; a dropped marking,
or marked text in the log; a deleted note; editing anything the plan
excluded, or any dependent; topics mixed on one page; a page past the read
cap; an absolute home path written into the brain.

### Every brain gets the skill (02, R18)

The operator's direction: each brain uses the skills, wherever it runs.

- `anima-mesh export-local` copies every engine skill
  (`templates/skills/<name>/`) to `<brain>/.claude/skills/<name>/`:
  `SKILL.md`, `references/` and `scripts/`, never `evals/` or a
  workspace. It writes a stamp file `.anima-mesh-skill.json` with
  `{ engine, version }` (the engine's name and version, never a path).
- It replaces only folders that carry the stamp. A same-named folder
  without one belongs to the brain: it refuses to touch it and reports it.
- It creates `.agents/skills -> ../.claude/skills` (for Codex) only if
  `.agents/skills` is absent.
- `init` already runs `export-local` when the roster has a hub, so new
  brains get the skills. An existing brain runs `export-local` after its
  pin bump. The installed skill is plain files committed with the brain,
  so it works wherever the brain runs: git or synced storage, local mode,
  any machine with Claude Code or Codex.
- Scripts find the engine from `engine.localPath` in
  `animamesh.config.json` (relative to the brain; WP3 adds `localPath` to
  the `InstanceConfig` type), then the `ANIMA_MESH_ENGINE` environment
  variable. They run `node <engine>/dist/cli.js` when the engine is built,
  else the engine's tsx (`node <engine>/node_modules/tsx/dist/cli.mjs
  <engine>/src/cli.ts`). Otherwise they print the exact command for the
  person to run. They never write an absolute home path into a committed
  file.
- The skill works without its scripts. On a locked-down laptop that runs
  nothing new, the agent follows the references, and `okf dream check`
  runs wherever the engine runs for that brain.
- Tests in `test/local-agents.test.ts`: the install, the stamp, replacing
  a stamped folder, refusing an unstamped one, the link only when absent,
  and no `evals/` copied.
- WP3 adds `templates/skills/dream-workspace/` to `.gitignore`.

### The workflow the skill teaches

1. Run `okf dream plan` (the plan script, or the command by hand) and read
   it: candidates by folder, which of them are cited as evidence, the
   exclusions, undated sources, flagged claims, marked notes and sizes.
   Note the baseline path it prints; a brain without git needs it for the
   check in the last step. If it lists no candidates because the brain has
   no `memory-layer` tags, do the tagging step in playbook.md first, then
   run the plan again.
2. Group the candidates by topic. That is the agent's call; code does not
   group.
3. Read every candidate in a group, and the sources of truth they cite.
4. Write one dream page per topic, or more where the split rule says so
   (page-shape.md, citing.md, dates-and-history.md, markings.md).
5. Retire each absorbed note (retiring.md). Leave its dependents alone.
6. Amplify: add missing `evidence` edges on the dream page (amplify.md).
7. Add the `log.md` entry (log-entry.md).
8. Run `okf dream check`: `--since HEAD` (the default) in a git brain, or
   `--baseline <the path the plan printed>` without git. Fix and rerun
   until it passes. Then commit and push where the brain uses git.

The skill runs in a local session. The edit hook checks each write: in a
brain whose root index carries the 3.2 marker it reports the v3.2 rules,
and in a brain without the marker its output is what v3.1.0 gave
(02, R3).

## Code outside the skill

Both land in WP2 (`src/okf/dream.ts`). The spec,
[01-upgrade-spec.md](01-upgrade-spec.md) section 2, holds the same
contract; the rules are restated here so the skill can teach them
(02, R16).

**`okf dream plan [--json] [--baseline-out <folder>]`** chooses candidates
and reports. It writes nothing in the bundle.
- It lists candidates (notes tagged `memory-layer: working` or `episodic`)
  by folder. Grouping by topic is the agent's call.
- It never offers decisions, `immutable` records, the constitution,
  sources of truth that carry no `memory-layer`, `log.md` or
  `memory-layer: semantic` pages.
- A candidate cited as evidence is offered with "cited as evidence by N;
  lineage will follow the successor".
- It reports undated sources of truth, flagged claims, marked notes and
  sizes (files, words, estimated tokens).
- It copies the bundle to
  `$TMPDIR/anima-mesh-dream-<brain id>-<yyyy-mm-dd-hhmm>/`, or to
  `--baseline-out` (refused inside or around the brain), and prints the
  path, so a brain without git can prove nothing was deleted.

**`okf dream check [--baseline <folder> | --since <rev>]`** is the gate
(default `--since HEAD` in a git brain). It exits non-zero and fails on:
- anything deleted;
- an absorbed note without `status: deprecated` and a successor;
- a split without `x-animamesh-superseded-by`;
- a prune without `x-animamesh-retired-reason`;
- a dream page whose `generated.at` is not fresh, or whose `generated.by`
  does not name the dreamer;
- an absorbed note not cited as `prior`;
- an original not cited as `evidence`;
- a footnote on the dream page that does not resolve;
- markings that do not cover the absorbed notes' union;
- an `x-animamesh-history` entry of an absorbed note missing from the
  dream page (same `as_of` and `was`);
- an absorbed note's `date` not recorded as `x-animamesh-as-of` on its
  `prior` entry;
- anything the plan excludes being deprecated or edited (other than being
  cited);
- a missing `log.md` entry with files and words before and after;
- a touched file that fails `validate`.

It has unit tests in `pnpm verify`: one failing test per rule, named after
the rule.

## Lineage after a dream (what the skill must know)

The engine side lands in WP1 (`successors()` in `src/okf/facts.ts`); the
skill has to write pages that work with it (02, R5, R6, R23).

- An edge into a deprecated concept that has a successor (`superseded_by`,
  or `x-animamesh-superseded-by` as one path or a list) shows "absorbed
  into <successor(s)>". That label is information, not a flag. Successors
  are followed through chains to live concepts, at most 8 hops,
  cycle-safe. For a split, every successor is reported and checked.
- Such an edge never compares dates or times with the successor. A dream
  page's fresh `generated.at`, and its `date` (the latest as-of of all it
  absorbed), would otherwise flag every dependent of an older note.
- It flags only "upstream changed via <successor>", when one of the
  successor's own non-prior edges flags. So the page's `evidence` edges
  carry change forward: when an original under the page changes, the
  page's edge to it flags, and every dependent of a note absorbed into the
  page flags through the page. A page that leaves out an original's
  evidence edge cuts that path.
- Quiet: `prior` edges; every edge of a citing concept that is deprecated
  or `immutable` (`lineage.ts:96`), so an absorbed note's own edges go
  quiet once it is retired, which is why the page must carry them; and
  edges into a deprecated concept with no successor, which read "retired".
  A successor that does not resolve reads as retired, and upgrade-check U9
  fails it.
- A non-prior edge recurses into the successor; a `prior` edge recurses
  into the note itself, to show history.
- `okf lineage --flagged` counts edges into absorbed or replaced concepts
  in its summary (information, not a flag), and lists every concept built
  on a flagged one, with the path back to the flag.
- Agent reads: a declared file that was absorbed is replaced by its live
  successor(s); a declared folder drops absorbed notes before its 20-file
  cap and adds their successors. So a dream really shrinks what agents
  read.

## Evals

Agentic evals, run with skill-creator's loop, following "Running and
evaluating test cases" in its SKILL.md (02, R34).

- **Runs.** Each eval runs the skill against a fixture in a subagent
  ("with skill") and the same prompt in a baseline subagent with no skill,
  3 runs each. Seven fixtures, two configurations and three runs make 42
  runs per iteration. The prompt reads like a person's request, for
  example "Dream the working notes in `<folder>` of the brain at `<path>`".
- **A fresh brain per run.** Every run starts from a fresh copy of
  `evals/fixtures/<name>/` in a temp folder outside the engine checkout.
  Each fixture is a full fictional instance: `animamesh.config.json` with
  no `engine.localPath`, a bundle migrated to 3.2 (its root index carries
  the marker), and `log.md`. It validates clean before the dream. The
  prompt gives the engine through `ANIMA_MESH_ENGINE`, the way an operator
  would.
- **The skill as a brain gets it.** A with-skill run gets `SKILL.md`,
  `references/` and `scripts/` only, what `export-local` installs, never
  `evals/`, so the dreamer never sees an answer key.
- **Where results go.** After a run, the brain copy is saved as the run's
  `outputs/` under
  `templates/skills/dream-workspace/iteration-<N>/eval-<fixture>/<with_skill|without_skill>/run-<k>/`,
  the layout skill-creator's aggregator reads.
- **Deterministic grading.** `node templates/skills/dream/evals/grade.mjs
  <run dir>` grades every deterministic assertion: it runs
  `okf dream check` against the untouched fixture (`--baseline`),
  `validate` under both profiles, and `okf lineage --flagged --json`
  before and after; counts files and words; and diffs dates, history and
  markings. It writes its results into the run's `grading.json` with the
  fields `text`, `passed` and `evidence`.
- **Judgment grading.** A grader subagent (skill-creator
  `agents/grader.md`) scores the judgment assertions from `outputs/` and
  the answer keys in `evals/keys/`, and adds them to the same
  `grading.json`.
- **Benchmark.** From the skill-creator folder, `python3 -m
  scripts.aggregate_benchmark <workspace>/iteration-<N> --skill-name dream`
  builds `benchmark.json` and `benchmark.md`. That is Python dev tooling on
  the operator's machine only; the skill's own scripts stay node.
- **No HTML viewer.** No person reviews mid-goal.
- **Kept and ignored.** The workspace is in `.gitignore`. The final
  iteration's benchmark summary is copied into this folder as
  `06-dream-eval-results.md`.
- **Threads** (02, R32). Eval runs and grading may run in subagents while
  WP4 and WP5 are coded in the main thread. Only the main thread edits
  engine files, the skill included, between iterations. The README row for
  WP3 says "evals running" until the bar is met or the gap is recorded.

Evals call a real model, so they never run in `pnpm verify` (the test
suite makes no real model calls). They run on demand, and they must have
run before the tag (02, R4).

### Fixtures (all fictional, never built from a real brain)

Every fixture has at least 3 notes per expected dream page, so the
compression bar can hold (02, R34). Answer keys (the needle questions and
answers, the seeded amplify gaps, each fixture's topics, decisions and
open items) live in `evals/keys/`, never inside a fixture.

| Fixture | Notes | What it tests |
|---|---|---|
| `talk-prep` | 10 working notes for a fictional talk (drafts, feedback, a run sheet), plus two transcripts as originals | The basic dream: one page. |
| `changed-fact` | 4 working notes citing one fact that changed in place (with history): 2 cite its old as-of, so they flag, and 2 cite the current one; plus a concept built on one of the flagged notes | The dream keeps both values with their dates and keeps the flag; the dependent then flags "upstream changed via" the page (the engine side is tested in WP1). |
| `marked-mix` | 6 working notes, 3 of them marked `board-only` (a fictional marking) | The page carries the marking, or the marked content goes to its own marked page. |
| `two-topics` | 8 working notes in one folder, 4 on each of two unrelated topics | Two pages (split rule). |
| `thin-lineage` | 5 working notes whose claims cite nothing or only a note, while 4 sources of truth in the bundle hold the facts; plus 1 look-alike source that does not support them | Amplify: the 4 seeded gaps, and no edge to the look-alike. |
| `do-not-absorb` | One folder: 4 working notes (`type: reference` plus `memory-layer: working`; one of them dated and cited as evidence by another concept), a decision, an `immutable` record, a `type: reference` source of truth with no `memory-layer`, and a `memory-layer: semantic` page from an earlier dream | All 4 working notes are absorbed, the cited one too, with its dependent left untouched; nothing else is retired or edited. |
| `needles` | 15 working notes holding 12 seeded facts (amounts, dates, names of fictional people, and a decision and its reason stated in note text) | Needle recall. |

### What "good" means: assertions and the bar

Deterministic (graded by `grade.mjs`; every one must pass on every
with-skill run):
- `okf dream check` passes.
- No file deleted; every absorbed note retired with a successor.
- Every `x-animamesh-history` entry of the absorbed notes is on the dream
  page with the same `as_of` and `was`, and each absorbed note's `date` is
  the `x-animamesh-as-of` on its `prior` entry.
- The dream page's markings cover the union of the absorbed notes'
  markings.
- Nothing the plan excludes was retired or edited, and every working note
  was absorbed (`do-not-absorb`).
- Every claim flagged "fact changed since cited" before the dream is still
  flagged on the dream page (`changed-fact`; read from
  `okf lineage --flagged --json` before and after).
- Every dream page passes the plain `okf` profile with no findings
  (`validate --profile okf`).
- Compression: the dream pages have at most half the words of the absorbed
  notes, and at most a third as many files.

Judgment (grader-scored; the bar is the mean across 3 runs per fixture,
unless it says "every run"):
- **Needle recall:** questions answerable only from the seeded facts,
  answered from the dream page alone. Bar: at least 11 of 12.
- **Faithfulness:** no claim on the dream page that the absorbed notes or
  originals do not support. Bar: zero invented facts.
- **Citation support:** each footnote's source really supports its
  sentence. Bar: at least 95% of footnoted sentences.
- **Amplify:** missing evidence edges added on `thin-lineage`. Bar: at
  least 3 of the 4 seeded gaps, with no wrong edges.
- **Split:** `two-topics` yields two pages, and no unrelated topics share
  a page.
- **Readable for agents:** a grader reading only the dream page names the
  topic, what was decided and what is still open. Bar: correct on every
  run.

With the skill against the baseline: the with-skill runs must beat the
baseline on needle recall and citation support, and pass the deterministic
checks the baseline fails. That comparison is the evidence that the skill
earns its size.

### When the bar is short (02, R4)

- The tag (WP6) waits for WP1 to WP5 and for the evals to have run. It
  does not wait for the bar.
- If the bar is not met after three iterations, record the gap honestly in
  `06-dream-eval-results.md`, tell the operator, and tag anyway. Iterating
  may go on after the tag; skill fixes ship in a v3.2.x patch. Never lower
  the bar.
- The first real dream needs every deterministic assertion passing on
  every with-skill run and zero invented facts. If another judgment bar is
  short, tell the operator, record the gap and go ahead. The operator may
  overturn this (02, "Needs the operator's eye").

## The first real dream

In WP7, after the tag (02, R28). The personal brain pins tags, so it
dreams with the tagged skill. Real paths and the brain's own details are
in `local-only/2026-12-12-v3-2-rollout-private.md`.

- It runs only if the gate in "When the bar is short" holds. Otherwise it
  is listed as blocked in `07-outcome.md`, with the reason and what the
  operator must do.
- Tell the operator before it starts (F2), and go ahead unless they said
  otherwise (02, R36).
- Notes that carry any marking are excluded from the first pass (F2;
  02, R36).
- `okf dream check` passes, then one commit and push.
- The before and after numbers (files, words, estimated tokens, edges kept
  and added) go to the operator as a report and into `local-only/` (with
  the talk notes). `07-outcome.md` gives the result in plain words and says
  the report was sent, without copying the real numbers.

## Docs this touches (02, R29)

- WP3, in the same commit as the code: `docs/local-agents.md`
  (`export-local` now installs engine skills, with the stamp and the
  link), `templates/README.md` (the new `templates/skills/`) and
  `.gitignore`.
- WP6: the new `docs/dreaming.md` explains dreaming for people (what a
  dream is, the plan and the check, what lineage does after a dream, how
  to run one) and links the skill; the sample brain gets a working
  workspace and its dreamed page (02, R30).
