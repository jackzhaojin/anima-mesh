---
type: spec
title: "v3.2.0 upgrade spec: traceable memory"
date: 2026-12-12
relates-to: [INTENT.md, 02-decisions.md, 03-current-state.md, 04-build-plan.md, 05-dream-skill-and-evals.md]
author: claude-code (Opus 5.5), from a 12-question grilling with the operator
status: agreed 2026-12-12; the build follows 04-build-plan.md
---

# v3.2.0 upgrade spec: traceable memory

An agreed minor release (operator direction, 2026-12-12). Target: tag
before 2026-12-28, for a live demo on 2027-01-04. Why it exists:
[INTENT.md](INTENT.md). How each choice was made: [02-decisions.md](02-decisions.md).
What the code does today: [03-current-state.md](03-current-state.md).

Key names below are the intended names. The build may adjust one if the
code shows a clash, and records the change in 02-decisions.md.

## Ground rules

- **Agentic first.** Model proposes, code disposes. Skills write, merge and
  summarize; code plans, checks, counts and reports.
- **Optional or warn-first.** A new rule warns on a plain pin bump. It
  becomes an error only after a brain runs the v3.2 migration, and only on
  the laptop (`validate`, the edit hook). The cloud verifier treats every
  v3.2 rule as a warning, so a beat can never fail on one.
- **OKF compliant.** Everything v3.2 writes passes the plain `okf` profile.
  New keys are `x-animamesh-*` (OKF v0.3 §7). House keys keep their names.
- **Runs anywhere.** Node only, no new executable, no network, no new
  runtime dependency. Brains without git (synced storage) get every
  feature.
- **Never delete knowledge.** Compaction retires; it never removes.
- **One file, one lineage.** A file's frontmatter `sources` is its whole
  lineage. Body claims cite into it with footnotes.
- **No file sprawl.** Facts are edited in place with dated history.
- **Public engine stays instance-agnostic.** Every fixture, example and
  eval is fictional.
- **Worker redeploy.** The read and lineage changes live in modules the
  heartbeat Worker imports (`run-core.ts`, conformance), so v3.2.0
  redeploys the Worker. Shared code stays in `*-core.ts` modules (invariant 7).

## 1. Dream-safe lineage and dated facts

**Lineage follows the successor.** Today every edge into a deprecated
concept goes quiet (`lineage.ts:106`). In v3.2 an edge into a deprecated
concept that has a successor (`superseded_by` or
`x-animamesh-superseded-by`) reports "absorbed into <successor>" and checks
drift against the successor. `prior` edges and frozen concepts (deprecated
or `immutable` themselves) stay quiet.

**Reads skip absorbed notes.** Declared directory reads and the deprecated
list in agent context skip a deprecated concept that has a successor and
include the successor (`run-core.ts:758-800`, `:611`). Compaction then
really shrinks what agents read.

**Every source of truth is dated.**
- The concept's `date` (house key) is its **as-of**: when the fact was true
  or observed. `generated.at` stays the recorded time.
- A source of truth is a concept whose type is in a default list (`fact`,
  `reference`, `event`, `decision`, overridable in config), plus any concept
  another concept cites as `evidence`.
- A `sources` entry that cites a dated fact records the as-of it relied on:
  `x-animamesh-as-of`, next to the existing `last_modified`.
- A `sources` entry that cites an external record (URL, document store,
  descriptor) records when it was read: `x-animamesh-read-at`.
- An undated source of truth warns (`animamesh/undated-truth`), and becomes
  an error after migration.

**Facts change in place, with history.**
```yaml
date: 2026-12-01            # the current as-of
x-animamesh-history:
  - { as_of: 2026-10-01, was: "Rate 140 per hour", sources: [rate-card-2026], recorded: 2026-10-02T09:00:00-04:00 }
sources:
  - { id: rate-card-2027, resource: "docstore:Pricing/rate-card-2027.pdf", x-animamesh-role: evidence, x-animamesh-read-at: 2026-12-01 }
  - { id: rate-card-2026, resource: "docstore:Pricing/rate-card-2026.pdf", x-animamesh-role: prior }
```
- The body states the current value. `was` is one line.
- An edit that changes the as-of appends a history entry; a correction to
  the same as-of does not.
- `superseded_by` stays for whole-concept replacement only. A new file is
  made only when one fact splits into two subjects.

**New flag: "fact changed since cited".** An edge whose
`x-animamesh-as-of` is older than the cited fact's current `date`, or older
than a history entry, flags. `okf lineage` gains `--json` and a
bundle-wide `--flagged` report. Exit codes stay 0 unless `--strict`.

**Migration.** `okf migrate` (to 3.2):
- backfills `date` on undated sources of truth from the file name, the
  existing `date:` or `generated.at`, and marks each backfill inferred
  (`x-animamesh-date-inferred: true`);
- backfills `x-animamesh-as-of` on edges from the cited concept's date;
- sets the migration marker `x-animamesh-okf-profile: "3.2"` on the bundle
  root `index.md` (an `x-*` key OKF allows there);
- treats every key it adds as non-content, so no verification is voided.
  `okf upgrade-check` learns the same exclusions (`substance()`,
  `upgrade-check.ts:79-99`).

**Acceptance.**
- A fact changed in place flags every claim that cited its old as-of, in
  `okf lineage` and in `--flagged`.
- An absorbed note's dependents still flag when the original changes.
- A migrated scratch copy of each real brain validates with no new errors
  and loses no verification.

## 2. Dreaming (agentic first)

**The `dream` skill.** A large skill built with skill-creator: SKILL.md
plus `references/` (playbook, page shape, citing and footnotes, dated
history, markings, the split rule, the log entry, worked examples) and
`scripts/` where code helps. Full design: [05-dream-skill-and-evals.md](05-dream-skill-and-evals.md).
- The engine is the source of truth: `templates/skills/dream/`, pinned to
  the engine tag.
- `export-local` installs it into each brain's `.claude/skills/dream/`,
  with the `.agents/skills` link for Codex. This is new engine work:
  `export-local` handles agents only today.
- Scripts are node CLI calls through the engine path `export-local`
  already knows. No Python.

**`okf dream plan`** (code, guidance only):
- lists candidates: notes tagged `memory-layer: working` or `episodic`,
  grouped by folder and topic;
- never offers decisions, `immutable` records, the constitution, sources of
  truth or `log.md`;
- reports undated sources, flagged claims, marked notes and sizes (files,
  words, estimated tokens);
- writes nothing into the bundle. It writes a baseline outside the bundle
  (the `upgrade-check --baseline` mechanism) so a brain without git can
  prove nothing was deleted.

**`okf dream check`** (code gate, run before every commit):
- nothing deleted (against git, or the plan's baseline);
- every absorbed note is `status: deprecated` with a successor; a split
  uses `x-animamesh-superseded-by: [paths]`; a prune with no successor
  carries `x-animamesh-retired-reason`;
- the dream page has a fresh `generated.at` (never copied from its inputs),
  names the dreamer in `generated.by`, cites each absorbed note as `prior`
  and each original document or transcript as `evidence`;
- every claim on the dream page is a footnote that resolves;
- the dream page carries the union of the absorbed notes' markings;
- every date and history entry in the absorbed notes is still present;
- `log.md` has an entry with files and words before and after;
- `validate` is clean for every touched file.
It reuses the upgrade-check gates where they fit (U4 to U11) and exits
non-zero on any failure.

**Evals.** Agentic evals on fictional fixtures, run on demand through
skill-creator's eval loop (with-skill against a baseline, a grader
subagent, plus a node script for the deterministic assertions), outside
`pnpm verify` because they call a real model.
`okf dream check` is a hard pass or fail inside every eval run. The
deterministic dream check has unit tests inside `pnpm verify`. Rubric and
bar: [05-dream-skill-and-evals.md](05-dream-skill-and-evals.md).

**v3.2.0 runs dreams in a local session only.** You run the skill in
Claude Code; the edit hook checks each write; `okf dream check` gates the
commit. Scheduled cloud dreaming is later.

**Acceptance.**
- The skill passes its evals at the agreed bar.
- A dream over a fictional ten-note workspace yields fewer files and words,
  `okf lineage` on the dream page reaches every original, and
  `okf dream check` passes.
- Deleting an absorbed note, dropping a marking or losing a history entry
  makes `okf dream check` fail.

## 3. Claims and multiplayer

**A claim is a footnoted statement.** Claims live inside the output by
default: a sentence carrying `[^id]`, where the id resolves to that file's
own `sources`. A separate `type: claims` file is optional, for claims that
several outputs reuse.

**One file, one lineage: three checks.**
1. A footnote that resolves to no `sources[].id` fails (today's rule).
2. A source that no footnote cites warns. `intent` and `guidance` sources
   are exempt.
3. A file whose footnoted sentences fall into groups that share no sources
   warns as a **split candidate**. The dream skill, or the author, splits it.

These checks apply to claims files, outward outputs (types in a config
list) and any file that already uses footnotes. Older prose files are not
flagged. Many sourced files in real brains have no footnotes, and flagging
them would tempt sessions into rewrites that void their checks.

**Tiers are derived, never stored**, the same way trust tiers are:
- **stated:** the cited source has `author: human:<id>`;
- **sourced:** the cited source is a record or a concept;
- **inferred:** a descriptor source that names its premises:
  `{ id: length, resource: "inferred from slot and run sheet", x-animamesh-premises: [slot, run-sheet] }`.

The weakest tier propagates through the graph. A claim that cites an
inferred concept reads as inferred. A missing tier reads as unknown and is
never flagged. A human confirmation adds
`x-animamesh-confirmed: { by: human:<id>, at }` to the source entry and keeps
the origin. `okf lineage --claims <path>` prints each claim with its tier.
This is an advisory report with no gate: `author` is typed text, so a tier
is only as honest as the writer until identities are signed.

**Actor check.** `validate` warns (`animamesh/actor-member`) when
`generated.by`, `verified[].by` or `sources[].author` names a `human:` id
that is not a member or a member alias. It also warns on an agent actor
that matches no pattern in `identity.agents` (for example
`["claude-code/*", "codex/*"]`). `anima-mesh/*` and `process:anima-mesh-*`
are always allowed. Members gain `aliases`.

**`okf credit <path>`.** Rolls up who contributed what to one output:
`sources[].author`, footnote counts per source, `generated.by` of the cited
concepts, walked through the graph. It reads no git.

**Docs.** Reword the "medium" lineage section of `docs/okf-v0.3.md`
(`:245-251`): v3.2 adds coverage checks on the existing footnote
convention, not per-claim derivation graphs.

**Acceptance.**
- A fictional output shows all three tiers, a confirmed inferred claim and
  an `okf credit` table with two people and two agents.
- An agent that writes as a non-member `human:` id gets a warning from the
  edit hook.

## 4. OpenTelemetry (opt-in, off by default)

- Config: `telemetry: { traces: "files" }`. Absent means off.
- **(a) Engine runs** (`run`, local `heartbeat`) write the run's spans,
  built from the ledger, as OTLP JSON files in `traces/` next to the
  ledger, under the same rules as the ledger.
- **(b) Claude Code sessions.** When enabled, the edit hook appends one
  tool-call span per Edit or Write to a per-session trace file: session id,
  tool, file, time. It never records prompt or file text.
- `okf trace <id>` prints a trace in the terminal. `okf lineage` shows which
  sessions or runs wrote a concept, by joining trace files on the file path.
- No SDK, no network, no live export. Span and attribute names follow the
  current OpenTelemetry GenAI conventions, checked before building.

**Acceptance.** With telemetry on, a session edit shows up in
`okf lineage` as "written in session <id>", and `okf trace` prints its
tool calls. With it off, nothing is written.

## 5. After the tag (v3.2.x patches)

- `okf prov export` (PROV-JSON; the role sits on a qualified Usage or in
  `prov:type`, not on Derivation).
- Brain-to-brain pull requests: `contribute` and `ask` request concepts
  published in the sender's own bundle and shared; same owner only; the
  receiving brain's owner or approver accepts in a local session as
  `status: draft` with `brain://` sources back; tasks live in
  `ops/nags.md`; notify is derived from cross-brain drift.
- Cross-brain lineage over sibling checkouts, and the markings coverage
  rule (a concept's markings cover its sources' markings).
- `okf size` with budgets per area or agent.
- Later still: direction intent edges via `(runId, action)` in the Worker,
  scheduled cloud dreaming, signed identities.

## Sample brain

Fictional worked examples for everything shipped:
- members with aliases;
- dated sources of truth;
- a fact that changed in place, with history and a flagged claim;
- a workspace to dream, and its dreamed page;
- an output with all three tiers;
- a CI test (`test/sample-brain.test.ts`) that loads the sample and
  asserts the examples hold.

## Docs to update

CHANGELOG (a `v3.2.x` section), README status, `docs/lineage.md`,
`docs/okf-v0.3.md`, `docs/memory-layout.md`, a new `docs/dreaming.md`, and
the `brain-setup` skill where it teaches conventions.

## Rollout

1. The operator's personal brain: pin bump, `okf migrate`, Worker redeploy
   (recorded in the operator's Cloudflare history), first backlog dream.
2. The company brain: after the talk, on its own ref bump.
3. A brain on a locked-down company laptop: written steps only.
