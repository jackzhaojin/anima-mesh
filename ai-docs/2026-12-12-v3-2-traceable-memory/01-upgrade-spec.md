---
type: spec
title: "v3.2.0 upgrade spec: traceable memory"
date: 2026-12-12
relates-to: [INTENT.md, 02-decisions.md, 03-current-state.md, 04-build-plan.md, 05-dream-skill-and-evals.md, DEFINITION-OF-DONE.md, GOAL.md]
author: claude-code (Opus 5.5), from a 12-question grilling with the operator
status: agreed 2026-12-12; revised 2026-12-12 with the review fixes (02-decisions.md, R1 to R39); the build follows 04-build-plan.md
---

# v3.2.0 upgrade spec: traceable memory

An agreed minor release (operator direction, 2026-12-12). Target: tag
before 2026-12-28, for a live demo on 2027-01-04. Why it exists:
[INTENT.md](INTENT.md). How each choice was made: [02-decisions.md](02-decisions.md).
What the code does today: [03-current-state.md](03-current-state.md).

The review fixes in 02-decisions.md ("Review fixes and additions", R1 to
R38) are binding. This spec restates them in full where a builder will
look, and cites them briefly, for example "(02, R5)". Where this file and
the R-list ever disagree, the R-list wins: fix this file and record it.

Key names below are the intended names. The build may adjust one if the
code shows a clash, and records the change in 02-decisions.md. Rule ids
named here are the ones 02-decisions.md names; any other v3.2 check is
described in words, and the build picks its id.

Code, skills, the sample brain and the docs ship together. Each brain uses
the engine's skills wherever it runs, on a laptop or a locked-down one, so
the skills and the docs are part of the release, not extras.

Work packages ([04-build-plan.md](04-build-plan.md), 02, R28): WP1 is
section 1; WP2 is the code half of section 2 (`okf dream plan` and
`okf dream check`); WP3 is the dream skill, skill install and evals; WP4 is
section 3; WP5 is section 4; WP6 is the sample brain, the docs and the
tag; WP7 is the rollout and the first real dream; WP8 is the story film.

## Ground rules

- **Agentic first.** Model proposes, code disposes. Skills write, merge and
  summarize; code plans, checks, counts and reports.
- **Optional or warn-first (02, R7).** Every rule v3.2 adds is a warning,
  everywhere, with one exception: `animamesh/undated-truth` becomes an
  error, and only when all of these hold:
  - the profile is `animamesh` (never the plain `okf` profile);
  - the bundle's root `index.md` carries the 3.2 marker
    `x-animamesh-okf-profile: "3.2"` (the string "3.2", or the number 3.2
    from unquoted YAML), which `okf migrate --to 3.2 --write` sets on an
    existing brain and `init` writes on a new one;
  - the concept is not frozen (see below).

  `checkConformance` reads the marker from the root index itself and takes
  `opts.sourceOfTruthTypes`. `validate`, the edit hook and upgrade-check U3
  pass the instance's `okf.sourceOfTruthTypes`; run, heartbeat, direction
  and init use the default list. `conformance.ts` exports `V32_RULES`, the
  set of every rule id v3.2 adds (`animamesh/undated-truth`,
  `animamesh/edge-as-of`, `animamesh/history`,
  `animamesh/footnote-no-sources`, `animamesh/unsourced-output`,
  `animamesh/actor-member`, and every other new check). The post-run
  verifier (`verifyConformanceBundle`, `verifiers-core.ts:26-41`) runs
  after every local and cloud run (`run-core.ts:392`,
  `direction-core.ts:283`) and turns every `V32_RULES` issue into a warning
  before it computes `ok`, so no run, beat or direction can fail on a v3.2
  rule. The error shows only in `validate` (run by hand), in the edit hook
  of a marked brain, and in upgrade-check U3.
- **The edit hook stays quiet in an unmarked brain (02, R3).** A brain
  whose edit hook was installed from an engine source checkout runs that
  checkout's `src/okf-hook.ts` from the working tree, not a tag, and the
  hook exits 2 with "fix it now" on any finding, warnings included. So
  every commit on `main` reaches those hooks at once, before any pin bump.
  Rule: in a brain without the marker, the edit hook drops every
  `V32_RULES` finding; with the marker, it reports them. Every rule that
  lands before the tag must leave an unmarked brain's hook output unchanged
  from v3.1.0, with a test. `validate` may show new warnings in an
  unmarked brain, since a person runs it by hand.
- **OKF compliant.** Everything v3.2 writes passes the plain `okf` profile.
  New keys are `x-animamesh-*`, under section 7 of `docs/okf-v0.3.md`
  ("Extension keys and house keys"), not SPEC section 7, which is Actors
  (02, R15). House keys keep their names.
- **Runs anywhere.** Node only, no new executable, no network, no new
  runtime dependency. Brains without git (synced storage) get every
  feature: anything that compares before and after takes a baseline folder
  where a git brain would use a commit.
- **Never delete knowledge.** Compaction retires; it never removes.
- **One file, one lineage.** A file's frontmatter `sources` is its whole
  lineage. Body claims cite into it with footnotes.
- **No file sprawl.** Facts are edited in place with dated history.
- **Public engine stays instance-agnostic.** Every fixture, example and
  eval is fictional.
- **"Frozen" has one meaning (02, R15a):** what `okf migrate` already never
  edits, a concept that is `immutable: true`, the constitution (or an
  inherited one), or a `mirror-of` copy (`migrate.ts:218`). Lineage's quiet
  rule is a different test and is always written out in words: a citing
  concept that is deprecated or `immutable` (`lineage.ts:96`).
  Upgrade-check U8 keeps its own narrower list, immutable or constitution
  (`upgrade-check.ts:101-104`).
- **Worker redeploy.** The read and lineage changes live in modules the
  heartbeat Worker imports (`run-core.ts`, conformance), so v3.2.0
  redeploys the Worker. The Worker builds from the engine working tree, so
  it is deployed only from a clean checkout at the v3.2.0 tag (02, R3).
  Shared code stays in `*-core.ts` modules or other Workers-safe modules
  such as the new `src/okf/facts.ts` (invariant 7).
- **Docs move with the code (02, R29).** Every work package updates the
  docs its change touches, in the same commit. See "Docs to update".

## 1. Dream-safe lineage and dated facts

**What a source of truth is (02, R1).**
- A concept that carries any `memory-layer` value (`working`, `episodic`
  or `semantic`) is never a source of truth by its type.
- A source of truth is a concept with no `memory-layer` whose `type` is in
  `okf.sourceOfTruthTypes` in `animamesh.config.json` (default `fact`,
  `reference`, `event`, `decision`; a configured list replaces the
  default), plus any concept that another in-bundle concept cites with
  `x-animamesh-role: evidence`. Only resolved in-bundle edges count;
  untyped, `brain://` and external edges do not.
- Why the `memory-layer` exception: the memory-layout convention
  (`docs/memory-layout.md`) types every supporting note `type: reference`
  plus `memory-layer`. A rule by type alone would make every working note
  a source of truth and leave `okf dream plan` nothing to offer.
- Being cited as evidence makes a note need a date. It does not stop a
  dream from absorbing it, because lineage follows the successor.
- The concept's `date` (house key) is its **as-of**: when the fact was true
  or observed. `generated.at` stays the recorded time.
- "Dated" means `date` is `YYYY-MM-DD`, or an RFC 3339 date-time with an
  offset. A month alone (`2026-12`) is undated.
- An undated source of truth warns `animamesh/undated-truth`. It becomes an
  error only as the ground rules say: a marked brain, the `animamesh`
  profile, a concept that is not frozen. `decision` and `event` concepts
  must already carry a date (`animamesh/dated`, an error today,
  `conformance.ts:303-306`), so `animamesh/undated-truth` skips what that
  rule covers.

**Facts change in place, with history (02, R21).**
```yaml
date: 2026-12-01            # the current as-of
x-animamesh-history:
  - { as_of: 2026-10-01, was: "Rate 140 per hour", sources: [rate-card-2026], recorded: 2026-10-02T09:00:00-04:00 }
sources:
  - { id: rate-card-2027, resource: "docstore:Pricing/rate-card-2027.pdf", x-animamesh-role: evidence, x-animamesh-read-at: 2026-12-01 }
  - { id: rate-card-2026, resource: "docstore:Pricing/rate-card-2026.pdf", x-animamesh-role: prior }
```
- The body states the current value; `date` is the current as-of.
- Each `x-animamesh-history` entry has four fields:
  - `as_of`: `YYYY-MM-DD`, required;
  - `was`: a one-line string, required;
  - `sources`: optional; ids of this file's own `sources` entries (keep an
    old source as a `prior` entry so its id still resolves);
  - `recorded`: optional; an RFC 3339 date-time with an offset.
- Entries are oldest first. Each `as_of` is earlier than the next entry's
  and earlier than the concept's `date`.
- History entries use plain `as_of`, not `x-animamesh-as-of`, because they
  already sit inside an `x-animamesh-*` key.
- `validate` checks the shape, as warnings (`animamesh/history`).
- An edit that changes the as-of appends a history entry; a correction to
  the same as-of does not. That rule needs a before and an after, which
  `validate` and the edit hook never see, so upgrade-check U5 and
  `okf dream check` enforce it.
- `x-animamesh-date-inferred: true` marks a `date` that migration guessed.
  A person who confirms the date deletes the key. `okf lineage --flagged`
  prints how many inferred dates remain.
- `superseded_by` stays for whole-concept replacement only. A new file is
  made only when one fact splits into two subjects.

**Edge dates (02, R19, R20).**
- `x-animamesh-as-of` on a `sources` entry is a `YYYY-MM-DD` date: the
  cited concept's as-of that the citing file relied on. It sits next to the
  existing `last_modified` snapshot, which keeps its job ("upstream
  changed").
- It belongs on every non-prior edge to an in-bundle concept with a valid
  `date`. After migration, `animamesh/edge-as-of` warns on an `evidence`
  edge to a dated source of truth that has no as-of (never an error).
- A dream page's `prior` entries carry it too: each absorbed note's `date`,
  for the record (`okf dream check` requires it, section 2). Like every
  `prior` edge, they never flag "fact changed".
- **New flag: "fact changed since cited".** An edge flags when its as-of is
  earlier than the cited concept's `date`. Dates are compared as written
  (the date part of a date-time), with no time-zone math.
- The message names the value the edge relied on: the history entry with
  the latest `as_of` on or before the edge's as-of ("was ..."). With no
  such entry, the message says the value predates the recorded history.
- A `prior` edge never flags "fact changed". An edge without an as-of never
  flags "fact changed"; "upstream changed" still applies to it.
- `x-animamesh-read-at` on an entry that cites an external record (URL,
  document store, descriptor) records when it was read. In v3.2.0 it is a
  convention, not a rule: most edges in real brains point outside the
  bundle, so a required read date would flood. Only its shape is checked
  (a date when present). Migration never backfills it. The dream skill and
  the working agreement tell agents to add it. `okf lineage --flagged`
  counts external `evidence` citations that have neither
  `x-animamesh-read-at` nor `last_modified`. (This narrows Q2; listed under
  "Needs the operator's eye" in 02.)

**Lineage follows the successor (02, R5).** Today every edge into a
deprecated concept goes quiet (`lineage.ts:106`), so a dream would silence
lineage. In v3.2:
- **Successors.** A deprecated concept's successor is named by
  `superseded_by` (one path) or `x-animamesh-superseded-by` (one path or a
  list, for a split). Successors are followed through chains to live
  concepts, at most 8 hops, cycle-safe. A successor that does not resolve
  reads as retired (upgrade-check U9 fails it).
- **The label.** An edge into a deprecated concept that has a successor
  shows "absorbed into <successor(s)>". The label is information, not a
  flag. For a split, every successor is reported and checked.
- **No date or time compare with a successor.** Such an edge never
  compares dates or times with the successor. A dream page has a fresh
  `generated.at`, and its `date` is the latest as-of of all it absorbed;
  comparing either would flag every dependent of an older note right
  after each dream.
- **The one flag it can raise.** It flags only "upstream changed via
  <successor>", when any of the successor's own non-prior edges flags. So
  when an original changes, the dream page's edge to that original flags,
  and every dependent of an absorbed note flags through the page.
- **Recursion.** A non-prior edge recurses into the successor; a `prior`
  edge recurses into the note itself, to show history.
- **Quiet (never flags).** `prior` edges; every edge of a citing concept
  that is deprecated or `immutable` (`lineage.ts:96`); and edges into a
  deprecated concept with no successor, which show "retired". Today's
  quiet rule ignores the role, so a `prior` edge into a live concept can
  flag now (02, R15); in v3.2 the role counts.
- **Where it lives.** `successors()` goes in a new Workers-safe
  `src/okf/facts.ts` and lands in WP1, with the list form of
  `x-animamesh-superseded-by`. Lineage, agent reads, the trust section,
  every `supersededBy()` user (upgrade-check U9) and `TRIVIAL_KEYS` use it.
  WP2 adds only the shape check, `x-animamesh-retired-reason` and the dream
  check rules.
- **Tests.** Named WP1 test: two notes with different dates absorbed into
  one page; a dependent of the older note does not flag until an original
  under the page changes. `test/okf-lineage.test.ts:60-68` checks a
  `prior` edge, which stays quiet: keep it unchanged and green (02, R14).
- **Docs in the same commit (02, R14, R29).** The broad quiet rule is
  written in `docs/okf-v0.3.md:299-300` and in the `lineage.ts:39-40`
  comment. WP1 updates both, and the matching lines in `docs/lineage.md`.

**The ripple (02, R6).** `okf lineage --flagged` lists the direct flags,
then a "built on flagged concepts" section: every concept downstream of a
flagged edge, transitively and cycle-safe, with the path back to the flag.
This is how "the flag reaches whatever was built on it" (INTENT).

**`okf lineage` contract (02, R22).**
- `okf lineage <path> [--depth n] [--json] [--strict]` shows one concept's
  tree, as today, with the new flags and labels.
- `okf lineage --flagged [--json] [--strict]` reports the whole bundle.
- A path together with `--flagged`, or neither, is a usage error (exit 2).
  WP4 adds a third form, `okf lineage --claims <path>` (section 3).
- Exit 0, except that `--strict` exits 1 on any direct flag. The ripple
  does not count.
- JSON carries `schema: "anima-mesh/lineage@1"`. Each edge keeps today's
  `LineageEdge` fields (`id`, `resource`, `title`, `role`, `target`,
  `upstreamChanged`, and `node` and `cycle` in a tree) and adds fields for
  the new flags and labels: the edge's as-of, "fact changed" (cited and
  current as-of, and the old value), the successors it was absorbed into,
  "retired", and the successor an "upstream changed via" flag came
  through. The build names the fields and documents the shape with the
  CLI.
- The `--flagged` text has one block per citing concept, in today's line
  style, for example (fictional paths):

  ```
  offers/2026-12-harborlight-quote.md
    <- evidence: facts/rate-card.md  [fact changed since cited: as of 2026-10-01, now 2026-12-01; was "Rate 140 per hour"]
    <- guidance: notes/pricing-call.md  [absorbed into topics/pricing.md; upstream changed via topics/pricing.md]
  ```

  Then the "built on flagged concepts" section, one line per concept with
  the path back to the flag. Then one summary line with these counts:
  flagged edges; concepts that carry them; concepts built on them; edges
  into absorbed or replaced concepts (information, not a flag); external
  `evidence` citations with no read date; inferred dates still to confirm.

**Agent reads skip absorbed notes (02, R12, R23).** Compaction must really
shrink what agents read.
- Today: declared reads (`declaredReadsContext`, `run-core.ts:758-800`)
  read raw text with no frontmatter. The deprecated list in agent context
  is in `knowledgeTrustSection` (`run-core.ts:638-652`, capped by
  `MAX_TRUST_LIST` at `:612`); it already names a string `superseded_by`
  (`:640-645`).
- In v3.2, reads use the bundle the run already loads.
- A declared file that is absorbed is replaced by its live successor(s),
  under the heading "<decl> (absorbed into <successor>; showing
  <successor>)".
- A declared folder drops absorbed notes before the 20-file cap
  (`MAX_DIR_FILES`, `run-core.ts:727`), then adds live successors that are
  not already listed, within the cap, with one line naming the skipped
  notes.
- Instance-root reads (drafts) are never skipped.
- The trust section lists only deprecated concepts with no resolvable
  successor, and collapses the rest into one line: "N absorbed or
  replaced; read the replacement".
- Explicit read-requests stay literal in v3.2.0.

**Migration is opt-in (02, R8).**
- Command: `okf migrate --to 3.2`. It is a dry run by default; `--write`
  applies it. "Dry run" in these docs always means without `--write`.
  In an unmarked brain, plain `okf migrate` (no `--to 3.2`) does today's
  v0.3 step only.
- Before a brain carries the marker, `okf migrate --check` and
  upgrade-check U2 do not count pending 3.2 backfills, so a plain pin bump
  stays green. Once the marker is set, they include the 3.2 step.
- How it runs: `migrateBundle` first collects every concept's type,
  `date`, `memory-layer`, frozen state and the evidence targets, and passes
  them to `migrateFile` (which sees one file at a time today).
- **Date backfill**, on each undated source of truth that is not frozen:
  the ISO date at the start of the file name, else the date part of
  `generated.at` as written (its own offset, not UTC). Write `date:` after
  `title:`, and `x-animamesh-date-inferred: true` on the next line.
  Anything else is a listed leftover, to date by hand. A `date` in another
  form (a month alone, say) is reported, never rewritten.
- **Edge backfill**, on each non-prior edge to an in-bundle concept with a
  valid `date`: `x-animamesh-as-of` takes the cited concept's current
  `date`. In a flow mapping, insert `, x-animamesh-as-of: YYYY-MM-DD`
  before the closing `}`; in a block mapping, add a line. When the citing
  concept's `generated.at` is earlier than the cited date, or it has no
  `generated`, do not backfill: list it.
- Frozen files are reported, never edited. The existing post-condition
  (re-parse and compare) applies to every rewrite.
- **The marker** `x-animamesh-okf-profile: "3.2"` goes on the root
  `index.md`, right after `okf_version` (an `x-*` key OKF allows there). It
  is held, like today's `version-held`, while any non-frozen source of
  truth is still undated or any path leftover (`path-ambiguous`,
  `path-root`) remains, so migration never creates an error.
- Migrate never edits `verified` or `generated`, so it voids no
  verification (only a move of `generated.at` does).
- Tests: extend the migrate tests that already exist in
  `test/okf-v03.test.ts` (02, R15).

**`okf upgrade-check` gets a 3.2 mode (02, R2).** Today U0 fails any
baseline that already declares `okf_version` 0.3, and every v3.1 brain
does. In v3.2:
- U0 passes when the baseline is pre-v0.3, or when the baseline lacks the
  marker and the bundle now carries it. A baseline that already has the
  marker fails U0. While migrate holds the marker, U0 fails with "the 3.2
  marker is held: migrate listed N leftovers; fix them and rerun
  `okf migrate --to 3.2 --write`", which names the real cause.
- U1 also requires the marker, whenever the baseline already declared
  0.3 (the 3.2 mode).
- U5 accepts a `date` that was absent and is now set together with
  `x-animamesh-date-inferred: true`, and a `date` that moved forward
  together with a new `x-animamesh-history` entry whose `as_of` equals the
  old date. Any other move of `date` still warns.
- `substance()` (`upgrade-check.ts:79-99`) ignores `x-animamesh-as-of` and
  `x-animamesh-read-at` on source entries, and an inferred `date` with its
  flag. `TRIVIAL_KEYS` (`upgrade-check.ts:56`) gains
  `x-animamesh-superseded-by` and `x-animamesh-retired-reason`.
- Tests: a v3.1 brain migrated to 3.2 passes U0 to U11 with no FAIL; a
  baseline that already has the marker fails U0.

**The working agreement and new brains (02, R25).** The scaffold's
`standardsPack`, written into every new brain's CLAUDE.md, still teaches
that `date` is the domain date and that a changed fact becomes a new dated
event. WP1 rewrites it:
- `date` is the as-of;
- a changed fact is edited in place with an `x-animamesh-history` entry;
- edges to dated facts carry `x-animamesh-as-of`;
- external citations carry `x-animamesh-read-at`.

The rollout copies the same lines into each existing brain's CLAUDE.md in
the migration commit. New brains come out of `init` dated and carrying the
marker, and `init` output passes every check, with no new findings under
the plain `okf` profile (invariant 5; 02, R37).

**Acceptance.**
- A fact changed in place flags every claim that cited its old as-of, in
  `okf lineage` and in `--flagged`, naming the old value from history.
- Whatever was built on a flagged claim appears under "built on flagged
  concepts", with the path back to the flag.
- An absorbed note's dependents still flag when the original changes, and
  not before (the named WP1 test).
- `okf lineage --strict` exits 1 on a flag and 0 without one; a usage
  error exits 2.
- Agent reads show the successor in place of an absorbed note, and the
  trust section collapses absorbed notes into one line.
- An unmarked brain's edit hook output is unchanged from v3.1.0.
- A temp brain built directly with the marker and an undated fact
  (migration would hold the marker, R8) fails `validate` with exit 1, and
  a FakeProvider run on it passes the post-run verifier with the issue
  among its warnings (02, R7).
- A plain pin bump (no `--to 3.2`) keeps `okf migrate --check` and
  upgrade-check U2 green.
- `okf migrate --to 3.2 --write` on a scratch copy of each real brain
  (paths in `local-only/2026-12-12-v3-2-rollout-private.md`) gives no new
  errors and no new warnings other than the v3.2 rules this spec names
  (02, R38), shows no new findings under the plain `okf` profile, and
  passes `okf upgrade-check` in its 3.2 mode, so no verification is lost.
  Scratch copies are made with `rsync` that leaves out `node_modules`,
  `.env*`, `.dev.vars` and `.wrangler` and keeps `.git`, and the check
  reruns after WP5 with the final rules (02, R27).

## 2. Dreaming (agentic first)

**The `dream` skill.** A large skill built with skill-creator: SKILL.md
plus `references/` (playbook, page shape, citing and footnotes, dated
history, markings, the split rule, the log entry, worked examples) and
`scripts/` where code helps. Full design: [05-dream-skill-and-evals.md](05-dream-skill-and-evals.md).
- The engine is the source of truth: `templates/skills/dream/`, pinned to
  the engine tag.
- The playbook teaches tagging supporting notes `memory-layer: working`
  before a first dream: a brain whose supporting notes carry no
  `memory-layer` tags gets no candidates (02, R26).
- The skill must work without its scripts: on a locked-down laptop the
  agent follows the references and runs the check wherever the engine
  runs.

**Skills reach every brain (02, R10, R18).** Each brain uses the engine's
skills wherever it runs, so installing them is part of the release.
- Engine skills live in `templates/skills/<name>/` (the dream skill is the
  first).
- `export-local` copies `SKILL.md`, `references/` and `scripts/` (never
  `evals/` or a workspace) to `<brain>/.claude/skills/<name>/`, with a
  stamp file `.anima-mesh-skill.json` (`{ engine, version }`).
- It replaces only folders that carry the stamp. It refuses, and reports,
  a same-named folder without one, so a brain's own skills are safe.
- It creates `.agents/skills -> ../.claude/skills` (for Codex) only if
  `.agents/skills` is absent.
- This is new engine work: `export-local` handles agents only today, and
  it knows no engine path. Only `okf hook install` has one (`ENGINE_DIR`),
  and it writes it to the per-machine `.claude/settings.local.json`.
- `init` already runs `export-local` when the roster has a hub, so new
  brains get the skills.
- How skill scripts find the engine: `engine.localPath` in
  `animamesh.config.json`, relative to the brain (add `localPath` to the
  `engine` block of the `InstanceConfig` type), then the
  `ANIMA_MESH_ENGINE` environment variable. They run
  `node <engine>/dist/cli.js` when the engine is built, else the engine's
  tsx (`node <engine>/node_modules/tsx/dist/cli.mjs <engine>/src/cli.ts`),
  and otherwise print the exact command for the person to run.
- Scripts are node only, never Python, and never write an absolute home
  path into a committed file.
- `templates/skills/dream-workspace/` (the skill-creator workspace) goes
  into `.gitignore`.

**`okf dream plan [--json] [--baseline-out <folder>]`** (code, guidance
only; 02, R16):
- Lists candidates: notes tagged `memory-layer: working` or `episodic`, by
  folder. Grouping them by topic is the agent's call, not code's.
- Never offers decisions, `immutable` records, the constitution, sources of
  truth that carry no `memory-layer`, `log.md`, or `memory-layer: semantic`
  pages (dream pages).
- A candidate that another concept cites as evidence is still offered,
  with the note "cited as evidence by N; lineage will follow the
  successor".
- Reports undated sources of truth, flagged claims, marked notes and sizes
  (files, words, estimated tokens).
- Writes nothing into the bundle. It copies the bundle to
  `$TMPDIR/anima-mesh-dream-<brain id>-<yyyy-mm-dd-hhmm>/`, or to
  `--baseline-out <folder>` (refused inside or around the brain), and
  prints the path. That copy is the baseline a brain without git uses to
  prove nothing was deleted. This is new code:
  `okf upgrade-check --baseline <folder>` only reads such a copy, and
  nothing in the engine writes one today (02, R11).

**The dream page (02, R17).** It keeps the absorbed notes' type, sets
`memory-layer: semantic` (so it is neither a source of truth by type nor a
dream candidate), and its `date` is the latest as-of among the absorbed
notes. It carries the union of the absorbed notes' markings, a fresh
`generated` naming the dreamer, `prior` entries for the absorbed notes and
`evidence` entries for the originals.

**`okf dream check [--baseline <folder> | --since <rev>]`** (code gate,
run before every commit; 02, R16). The default is `--since HEAD` in a git
brain; a brain without git passes the plan's `--baseline`. It fails on:
1. anything deleted;
2. an absorbed note without `status: deprecated` and a successor;
3. a split without `x-animamesh-superseded-by`;
4. a prune (no successor) without `x-animamesh-retired-reason`;
5. a dream page whose `generated.at` is not fresh (copied from its
   inputs, say);
6. a dream page whose `generated.by` does not name the dreamer;
7. an absorbed note not cited as `prior` on the dream page;
8. an original document or transcript not cited as `evidence`;
9. a footnote on the dream page that does not resolve;
10. markings on the dream page that do not cover the union of the absorbed
    notes' markings;
11. an `x-animamesh-history` entry of an absorbed note missing from the
    dream page (same `as_of` and `was`);
12. an absorbed note's `date` not recorded as `x-animamesh-as-of` on its
    `prior` entry;
12a. an `evidence` edge on the dream page to an original that an absorbed
    note also cited, whose `x-animamesh-as-of` is later than the one the
    note recorded (the earliest, when several did): this is what keeps a
    "fact changed since cited" flag alive through a dream (02, R39);
13. anything the plan excludes being deprecated or edited (being cited is
    fine);
14. no `log.md` entry with files and words before and after;
15. a touched file that fails `validate`.

It exits non-zero on any failure. One failing test per rule, named after
the rule. It reuses upgrade-check gates where they fit: all gates live in
one `checkUpgrade` function today, so WP2 splits it into per-gate
functions. U10 and U11 only warn, so the dream check adds its own failing
rules for the log and lineage (02, R13).

**Evals.** Agentic evals on fictional fixtures, run on demand through
skill-creator's eval loop (with-skill against a baseline, a grader
subagent, plus a node script, `templates/skills/dream/evals/grade.mjs`,
for the deterministic assertions), outside `pnpm verify` because they call
a real model. `okf dream check` is a hard pass or fail inside every eval
run, and every eval dream page passes the plain `okf` profile. The
deterministic dream check has unit tests inside `pnpm verify`. Runner,
rubric and bar: [05-dream-skill-and-evals.md](05-dream-skill-and-evals.md)
(02, R34). The tag waits for WP1 to WP5 and for the evals to have run; if
the bar is unmet after three iterations, tag anyway and record the gap
(02, R4).

**v3.2.0 runs dreams in a local session only.** You run the skill in
Claude Code; the edit hook checks each write; `okf dream check` gates the
commit. Scheduled cloud dreaming is later.

**Acceptance.**
- The evals have run against the bar in 05, and the result, met or a
  recorded gap, is in `06-dream-eval-results.md` (02, R4).
- A dream over a fictional ten-note workspace yields fewer files and words,
  `okf lineage` on the dream page reaches every original, and
  `okf dream check` passes.
- Each failing rule above has its own failing test: deleting an absorbed
  note, dropping a marking or losing a history entry makes
  `okf dream check` fail, and so does every other rule.
- `export-local` installs the skill with its stamp, replaces only stamped
  folders, refuses and reports an unstamped folder of the same name, and
  leaves an existing `.agents/skills` alone.
- `okf dream plan` lists candidates on a migrated scratch copy of each
  real brain, or the outcome names the tagging step that brain needs
  (02, R26).

## 3. Claims and multiplayer

**A claim is a footnoted statement.** Claims live inside the output by
default: a sentence carrying `[^id]`, where the id resolves to that file's
own `sources`. A separate `type: claims` file is optional, for claims that
several outputs reuse.

**One file, one lineage: the checks.** Every one of them is a warning,
and none becomes an error in v3.2.0 (02, R9, R24). The new rule ids are in
`V32_RULES`; today's `okf/footnote-source` is not, and does not change.
1. **A footnote that resolves to no `sources[].id`.** Today's rule
   `okf/footnote-source` stays exactly as it is: a warning that fires only
   when the file has at least one source id (`trust.ts:355-361`). The new
   case, footnotes in a scoped file that declares no source ids, gets its
   own rule, `animamesh/footnote-no-sources`, so the edit hook's filter in
   an unmarked brain (ground rules) neither hides a v3.1 finding nor adds
   a new one. (This corrects Q8's "fails".)
2. **A source that no footnote cites** warns. `intent` and `guidance`
   sources are exempt.
3. **A split candidate.** A file whose footnoted sentences fall into
   groups that share no sources warns as a split candidate. The dream
   skill, or the author, splits it.
4. **An unsourced output.** An outward output (its type is in
   `okf.outwardTypes` in `animamesh.config.json`) with no `sources` or no
   footnotes warns `animamesh/unsourced-output` (Q5's rule).
5. **Intent is not support.** `evidence` and `guidance` sources count as
   support for a claim; `intent` does not. A claim whose footnotes cite
   only `intent` sources warns, and its tier reads as unknown.

Checks 1 (the new case), 2, 3 and 5 apply to claims files, outward
outputs and any file that already uses footnotes; check 4 applies to
outward outputs by definition. Older prose files are not flagged. Many
sourced files in real brains have no footnotes, and flagging them would
tempt sessions into rewrites that void their checks.

**Tiers are derived, never stored**, the same way trust tiers are:
- **stated:** the cited source has `author: human:<id>`;
- **sourced:** the cited source is a record or a concept;
- **inferred:** a descriptor source that names its premises:
  `{ id: length, resource: "inferred from slot and run sheet", x-animamesh-premises: [slot, run-sheet] }`.

The weakest tier propagates through the graph. A claim that cites an
inferred concept reads as inferred. A claim whose footnotes cite only
`intent` sources reads as unknown (check 5). A missing tier reads as
unknown and is never flagged on its own. A human confirmation adds
`x-animamesh-confirmed: { by: human:<id>, at }` to the source entry and keeps
the origin. `okf lineage --claims <path>` prints each claim with its tier.
This is an advisory report with no gate: `author` is typed text, so a tier
is only as honest as the writer until identities are signed.

**Actor check (02, R15).** `animamesh/actor-member` warns in `validate`,
and in the edit hook of a marked brain. It has two halves, and each runs
only when its config block is set:
- **Member half**, only when `identity.members` is set: warns when
  `generated.by`, `verified[].by` or `sources[].author` names a `human:` id
  that is not a member or a member alias. Members gain `aliases`.
- **Agent half**, only when `identity.agents` is set: warns on an agent
  actor that matches no pattern in `identity.agents` (for example
  `["claude-code/*", "codex/*"]`).
- Always allowed: `anima-mesh/*`, `process:anima-mesh-*`, and the
  configured cognition's `<provider>/<model>` (the actor a direction
  writes on a focus update, `direction-core.ts:230`).
- A brain that sets neither block gets no actor warnings (a WP4 test).

**`okf credit <path>`.** Rolls up who contributed what to one output:
`sources[].author`, footnote counts per source, `generated.by` of the cited
concepts, walked through the graph. It reads no git.

**Docs.** Reword the "medium" lineage section of `docs/okf-v0.3.md`
(`:245-251`) in WP4: v3.2 adds coverage checks on the existing footnote
convention, not per-claim derivation graphs.

**Acceptance.**
- A fictional output shows all three tiers, a confirmed inferred claim and
  an `okf credit` table with two people and two agents.
- In a marked brain, an agent that writes as a non-member `human:` id gets
  a warning from the edit hook. In an unmarked brain the hook says nothing
  new (ground rules).
- Older prose files with sources but no footnotes get none of the checks.
- A claim footnoted only to `intent` sources warns and reads as unknown.
- An outward output with no sources or no footnotes warns
  `animamesh/unsourced-output`.

## 4. OpenTelemetry (opt-in, off by default)

- Config: `telemetry: { traces: "files" }`. Absent means off.
- **(a) Engine runs** (`run`, local `heartbeat`) write the run's spans,
  built from the ledger, as OTLP JSON files in `traces/` next to the
  ledger, under the same rules as the ledger.
- **(b) Claude Code sessions.** When enabled, the edit hook appends one
  tool-call span per Edit, MultiEdit or Write on a bundle Markdown file
  (the hook's matcher is `Edit|MultiEdit|Write`, `edit-hook.ts:31`; it
  returns early for anything else) to a per-session trace file in the same
  `traces/` folder as the run traces (02, R37). The span holds the session
  id, tool, file and time. It never records prompt or file text.
- The hook reads only `cwd` and `tool_input.file_path` from its stdin
  today. Reading `session_id` (and the tool name) is new (02, R15).
- Telemetry never blocks an edit: a failure to write a span is swallowed,
  and the hook stays fast.
- `okf trace <id>` prints a trace in the terminal. `okf lineage` shows the
  sessions and runs that wrote a concept, by joining trace files on the
  file path.
- No SDK, no network, no live export. Span and attribute names follow the
  current OpenTelemetry GenAI conventions, checked before building.

**Acceptance.** With telemetry on, a session edit shows up in
`okf lineage` as "written in session <id>", a run's write as "written in
run <id>", and `okf trace` prints the tool calls. With it off, nothing is
written. Local mode still makes no network call.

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

The sample brain is part of the goal, not a side task: code, skills,
sample brain and docs ship together (02, R30). `docs/sample-brain/`
already exists (about 50 concepts, with the Harborlight claims chain).
WP6 extends it and keeps its current chain valid. Every name, number and
date in it stays fictional. Worked examples for everything shipped:
- members with aliases (once the sample gets an `identity.members` block,
  `human:casey` needs an alias against the derived member `casey-lund`);
- dated sources of truth;
- a fact changed in place with history, its flagged claim and the ripple
  ("built on flagged concepts");
- a working workspace and its dreamed page;
- an output with all three tiers and a confirmed inferred claim;
- an `okf credit` example;
- a trace example.

`test/sample-brain.test.ts` is new (no test loads the sample today) and
asserts each example: `validate` clean under both profiles, the flag and
the ripple, the dream check, the tiers and the credit table as documented.
For the dream check it builds the before state in a temp copy by
reversing the sample's dream (drop the dream page and its log entry,
restore the absorbed notes' status), since tests keep no static fixture
files. WP6 may choose another way and record it in 02.

## Docs to update

Docs are incremental (02, R29). Operator, 2026-12-12: "incremental
documentation as well as updating existing ones". Every work package
updates the docs its change touches, in the same commit, along with the
CLI usage text for any new command or flag; WP6 is the full pass over the
whole list. What each package touches (a guide; 04-build-plan.md lists
the docs per package):
- **WP1:** the contradicted lines at once: the quiet rule in
  `docs/okf-v0.3.md:299-300`, the `lineage.ts:39-40` comment, and
  `docs/lineage.md` (the absorbed label, "fact changed since cited", the
  ripple, and its "nothing is back-filled" line at `:152`, since the
  opt-in migration backfills edge as-of dates); the new keys in section 7
  of `docs/okf-v0.3.md`; the as-of and source-of-truth rule in
  `docs/memory-layout.md`; the scaffold's `standardsPack` (R25).
- **WP2:** `okf dream plan` and `okf dream check`; `docs/dreaming.md` may
  start here.
- **WP3:** the skill in `docs/dreaming.md`; skill install in
  `docs/local-agents.md`; `templates/skills/` in `templates/README.md`.
- **WP4:** the "medium" lineage section of `docs/okf-v0.3.md`
  (`:245-251`); claims, tiers and `okf credit` in `docs/lineage.md`.
- **WP5:** `docs/telemetry.md` may start here; trace files next to the
  ledger in `docs/storage.md`; telemetry staying on the machine in
  `docs/local-only.md`.
- **WP6, the full pass.** New docs: `docs/dreaming.md` (finished),
  `docs/upgrading-to-v3.2.md` (generic: pin bump,
  `okf migrate --to 3.2`, `export-local`, Worker redeploy, first dream),
  `docs/telemetry.md`. Updated docs: README status (the film's GIF, still
  and embeds come with WP8's own commit), CHANGELOG (a `v3.2.x` section
  with the upgrade procedure),
  `docs/README.md` (read order and media table), `docs/lineage.md`,
  `docs/okf-v0.3.md`, `docs/memory-layout.md`, `docs/local-agents.md`,
  `docs/local-only.md`, `docs/architecture.md`, `docs/storage.md`, the
  engine CLAUDE.md architecture screen, `templates/README.md`,
  `test/README.md`, and the `brain-setup` skill where it teaches
  conventions.

## Story film

New WP8 (02, R31). It depends only on WP6, may run before or after WP7,
and never gates the tag. It lands on `main` as a docs commit and rolls
into the next v3.2.x tag. Operator, 2026-12-12: "premium motion
graphics... tell this upgrade in one good solid motion graphics that's not
super long".
- **One film** that tells the v3.2 upgrade story. Start from INTENT's
  "What good looks like": a fact changes, the claim built on it flags, a
  dream keeps that flag, and the flag reaches whatever was built on it.
  The HyperFrames storyline step picks the order and cuts what does not
  fit.
- **Shape:** short (about 45 to 75 seconds), silent so the operator can
  narrate it live, 1920 x 1080 at 30 fps.
- **The bar:** it must clearly beat both the v3.0.4 lineage film
  (`docs/lineage-trace.gif`) and the animated HTML explainers made during
  planning.
- **Truthful:** every word and number on screen comes from the sample
  brain or real CLI output of the built engine.
- **How:** rendered locally with HyperFrames (free and local: no cloud
  render, no paid voices or clips), built with the HyperFrames skills:
  storylines, spec, design, build, `hyperframes check`, frame-by-frame QA,
  and a review that names the weakest shot. The skills load only in the
  operator's HyperFrames workspace and need its `hyperframes` launcher,
  not `npx` (details in `local-only/`).
- **Size budget:** the repo gets a short GIF cut (at most about 20 seconds
  and 5 MB, 960 px wide) and a still PNG in `docs/`, embedded in the
  README and `docs/dreaming.md`. The full master goes to the operator's
  video folder, outside the repo.

## Rollout

Specifics (paths, deploy steps) are in
`local-only/2026-12-12-v3-2-rollout-private.md`. "Dry run" means
`okf migrate --to 3.2` without `--write`; the scratch-copy check uses
`--write` on copies (02, R36).

1. **The operator's personal brain (WP7, after the tag; 02, R28).**
   - Pin bump to v3.2.0. Run `okf migrate --to 3.2 --write` on a scratch
     copy first; then on the brain, a dry run, then `--write`, then
     `validate`. Copy the v3.2 lines of the working agreement
     (`standardsPack`) into the brain's CLAUDE.md in the migration commit
     (02, R25). Then `export-local` (installs the dream skill) and
     `okf hook install` if needed.
   - **Worker redeploy (F1).** Tell the operator first, and go ahead unless
     they said otherwise. Deploy only from a clean checkout at the tag,
     and record it in the operator's Cloudflare history with the rollback
     version id.
   - **Beat evidence (02, R35).** After the redeploy, check health. The
     evidence of a working beat is the next scheduled beat in the ledger,
     or a beat the operator fires. The beat token lives in the brain's env
     file, which the session never reads. Neither path is a credentials
     stop.
   - **First backlog dream (F2).** Tell the operator first, and go ahead
     unless they said otherwise. It waits for the eval bar: every
     deterministic assertion passing on every run and zero invented facts;
     if another judgment bar is short, tell the operator, record the gap
     and go ahead (02, R4). Conditions: marked notes excluded,
     `okf dream check` passes, then commit, push, and a before and after
     report (files, words, estimated tokens, edges kept and added).
2. **The company brain:** the scratch-copy check only
   (`okf migrate --to 3.2 --write` on a copy, then `validate`,
   `okf upgrade-check` and `okf dream plan`). Its real brain is untouched
   until after the talk, and then upgrades on its own ref bump.
3. **A brain on a locked-down laptop** (no new executables, maybe no git):
   written upgrade steps only.
