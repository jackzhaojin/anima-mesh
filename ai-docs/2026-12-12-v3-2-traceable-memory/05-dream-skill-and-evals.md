---
type: design
title: "The dream skill and its evals"
date: 2026-12-12
relates-to: [01-upgrade-spec.md, 04-build-plan.md, DEFINITION-OF-DONE.md]
author: claude-code (Opus 5.5), from the operator's direction on 2026-12-12
status: agreed design; build with skill-creator
---

# The dream skill and its evals

The operator's direction: "I would like dream to be a skill, but a large
one with lots of references... and then also have evals... agentic evals,
on what's expected and what's good... using the skill creator, make sure we
create a really good skill." And: "we need to determine stuff outside of
the skill so it can be checked."

So there are three parts. The **skill** does the dreaming. **Code outside
the skill** (`okf dream plan`, `okf dream check`) guides it and gates it.
The **evals** prove the skill dreams well.

## What a dream is

A dream rereads raw memory (working and episodic notes) and rewrites it into
fewer, better pages, one per topic, so agents read less and know more. In
AnimaMesh a dream must also keep lineage, and where it can, strengthen it:

- **Keep:** every sentence on a dream page traces through a footnote to the
  notes it absorbed (`prior`) and to the original documents or transcripts
  (`evidence`). Absorbed notes are retired with a pointer forward, never
  deleted. Dates, history and markings survive.
- **Amplify:** while reading, the dreamer finds claims that cite nothing,
  or cite only a note, when the original source of truth is in the brain.
  It adds the missing `evidence` edges on the dream page. It may propose
  edges on other concepts in its report, but it does not edit them in
  v3.2.0.

## The skill

Built with skill-creator (`~/.claude/skills/skill-creator/`). Source of
truth in the engine at `templates/skills/dream/`. `export-local` installs it
into each brain at `.claude/skills/dream/`, with the `.agents/skills` link
for Codex.

```
templates/skills/dream/
  SKILL.md                      the workflow: plan, read, group, write, retire, check, log
  references/
    playbook.md                 what may be absorbed and what never is; grouping by topic
    page-shape.md               the dream page: frontmatter, sections, footnotes, length
    citing.md                   footnotes keyed to sources[].id; prior vs evidence vs guidance; tiers
    dates-and-history.md        as-of dates, x-animamesh-history, "fact changed since cited"
    markings.md                 union of markings; never move marked content into an unmarked page
    split-rule.md               one file, one lineage; when to split a page in two
    retiring.md                 deprecated + superseded_by; x-animamesh-superseded-by for a split; retired-reason
    amplify.md                  finding and adding missing evidence edges, and what not to touch
    log-entry.md                the log.md entry: what merged, files and words before and after
    worked-example.md           a full before and after on a fictional workspace
    failure-modes.md            what goes wrong (invented facts, dropped numbers, laundered inferences) and how to avoid it
  scripts/
    (node only; thin wrappers that call the engine CLI, e.g. plan and check)
  evals/
    evals.json                  prompts, input fixtures and assertions (skill-creator schema)
    fixtures/                   fictional workspaces (see below)
```

`SKILL.md` stays short and points at the references. The skill runs in a
local Claude Code session: the edit hook checks each write, and
`okf dream check` must pass before the commit.

### The workflow the skill teaches

1. Run `okf dream plan` and read it: candidates, undated sources, flagged
   claims, marked notes, sizes. Code chose the candidates; the agent chooses
   how to group them.
2. Read every candidate in a group, and the sources of truth they cite.
3. Write one dream page per topic (or more where the split rule says so):
   fresh `generated`, footnoted claims, `prior` edges to every absorbed note,
   `evidence` edges to the originals, the union of markings, every date and
   history entry carried over.
4. Retire each absorbed note: `status: deprecated` plus `superseded_by`.
5. Amplify: add missing `evidence` edges on the dream page.
6. Add the `log.md` entry.
7. Run `okf dream check`. Fix and rerun until it passes. Then commit.

## Code outside the skill

- **`okf dream plan`** chooses candidates and reports. It writes nothing in
  the bundle, and writes a baseline outside it for brains without git.
- **`okf dream check`** is the gate. Its rules are in
  [01-upgrade-spec.md](01-upgrade-spec.md#2-dreaming-agentic-first). It has
  unit tests in `pnpm verify`.

## Evals

Agentic evals, run with skill-creator's loop. Each eval runs the skill
against a fixture in a subagent ("with skill") and a baseline run without
it. A grader subagent (skill-creator `agents/grader.md`) scores the
judgment assertions. A node script grades the deterministic ones, running
`okf dream check`, counting files and words, and diffing dates and
markings. skill-creator's `aggregate_benchmark.py` builds the benchmark.
The workspace (`templates/skills/dream-workspace/`) is gitignored. The
benchmark summary of the final iteration is copied into this folder as
`06-dream-eval-results.md`.

Evals call a real model, so they never run in `pnpm verify` (the test
suite makes no real model calls). They run on demand, and before the tag.

### Fixtures (all fictional, never built from a real brain)

| Fixture | What it tests |
|---|---|
| `talk-prep` | 10 working notes for a fictional talk: drafts, feedback, a run sheet, two transcripts as originals. The basic dream. |
| `changed-fact` | Notes that cite a fact which changed in place (with history). The dream must keep both values with their dates and keep the flag. |
| `marked-mix` | Some notes marked `finance`. The dream page must carry the marking, or split marked content into its own marked page. |
| `two-topics` | Notes on two unrelated topics in one folder. The dream must produce two pages (split rule). |
| `thin-lineage` | Notes with claims that cite nothing though the source of truth is in the bundle. Tests amplify. |
| `do-not-absorb` | A folder that mixes working notes with a decision, an immutable record and a source of truth. Only the notes may be absorbed. |
| `needles` | 12 seeded facts (amounts, dates, names of fictional people, a decision and its reason) spread across 15 notes. |

### What "good" means: assertions and the bar

Deterministic (script-graded; every one must pass on every run):
- `okf dream check` passes.
- No file deleted; every absorbed note retired with a successor.
- Every date and history entry from the absorbed notes is present on the
  dream page.
- The dream page's markings cover the union of the absorbed notes'
  markings.
- Nothing outside the candidates was absorbed (`do-not-absorb`).
- Compression: the dream pages have at most half the words of the absorbed
  notes, and at most a third as many files.

Judgment (grader-scored; the bar is the mean across 3 runs per fixture):
- **Needle recall:** questions answerable only from the seeded facts,
  answered from the dream page alone. Bar: at least 11 of 12.
- **Faithfulness:** no claim on the dream page that the absorbed notes or
  originals do not support. Bar: zero invented facts.
- **Citation support:** each footnote's source really supports its
  sentence. Bar: at least 95% of footnoted sentences.
- **Amplify:** missing evidence edges added on `thin-lineage`. Bar: at
  least 3 of the 4 seeded gaps, with no wrong edges.
- **Split:** `two-topics` yields two pages; no unrelated topics share a
  page.
- **Readable for agents:** a grader reading only the dream page can say
  what the topic is, what was decided and what is still open.

With the skill against the baseline: the with-skill runs must beat the
baseline on needle recall and citation support, and pass the deterministic
checks the baseline fails. That comparison is the evidence that the skill
earns its size.

If the bar is not met after three iterations, record the gap honestly in
`06-dream-eval-results.md`, keep iterating, and tell the operator rather
than lower the bar.

## The first real dream

After the evals pass, on the operator's personal brain:
- notes marked `family`, `finance` or `health` are excluded from the first
  pass;
- `okf dream check` passes, then one commit and push;
- the before and after numbers (files, words, estimated tokens, edges kept
  and added) go to the operator as a report and into the talk notes.
