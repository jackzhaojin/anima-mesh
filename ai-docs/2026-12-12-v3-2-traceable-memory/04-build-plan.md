---
type: build-plan
title: "v3.2.0 build plan"
date: 2026-12-12
relates-to: [01-upgrade-spec.md, 02-decisions.md, 05-dream-skill-and-evals.md, DEFINITION-OF-DONE.md, GOAL.md]
author: claude-code (Opus 5.5), operator-directed
status: ready to build; revised 2026-12-12 with the review fixes (02-decisions.md, R1 to R39); progress is tracked in README.md
---

# v3.2.0 build plan

Eight work packages. WP1 to WP7 keep their numbers and run in order. WP8,
the story film, is new: it depends only on WP6, may run before or after
WP7, and never gates the tag (02, R28, R31). Each package ends green
(`pnpm verify`), committed and pushed, with its README progress row
updated in the same commit.

The spec is [01-upgrade-spec.md](01-upgrade-spec.md). The binding fixes
are "Review fixes and additions" in [02-decisions.md](02-decisions.md)
(R1 to R39, cited below as "02, Rn"); where this plan and 02 disagree, 02
wins. File:line facts about today's code are in
[03-current-state.md](03-current-state.md); the references below were
checked against `ebaa397` (v3.1.0).

## How to work

- **Main branch, main checkout.** No branches or worktrees (operator rule).
  Other sessions may share this checkout: stage exact paths, never
  `git add -A`; pull with rebase if the remote moved; never force-push.
- **Public repo.** Before every commit, scan the diff for instance names,
  people, emails and secrets (CLAUDE.md "The one hard rule"). Fixtures,
  examples and eval workspaces are fictional. Private rollout details and
  every count measured on a real brain live only in `local-only/`
  (gitignored).
- **Writing style.** No em dashes or other unicode dashes anywhere; plain
  hyphens. Plain words.
- **Invariants** (CLAUDE.md): safety in code; deterministic code only in
  plumbing, gates, ledger and verifiers (CLI checks and reports are fine);
  ledger append-only; conformance, scaffold and tests change together;
  every safety property gets a behavioral test; the Worker bundle stays
  pure Web (`test/workers-imports.test.ts`). Shared logic goes in
  Workers-safe modules (`src/okf/facts.ts`, `*-core.ts`).
- **`main` reaches live brains at once (02, R3).** Brains pin tags for
  their engine ref, but an edit hook installed with `okf hook install`
  from this checkout runs this checkout's working tree
  (`src/okf-hook.ts`), and the operator's brains use one. The hook exits 2
  on any finding, warnings included, with "Fix <file> now, before you move
  on" (`src/okf/edit-hook.ts:85-91`, `:107`). So:
  - the commit that adds the first v3.2 rule also adds the hook filter
    (WP1): in a brain without the 3.2 marker the hook drops every finding
    whose rule is in `V32_RULES`; with the marker it reports them;
  - every rule that lands before the tag leaves an unmarked brain's hook
    output unchanged from v3.1.0, proved by a test in
    `test/okf-edit-hook.test.ts` that each package extends with its new
    rule ids;
  - `validate` may show new warnings (people run it by hand);
  - the heartbeat Worker also builds from this working tree, so it is
    deployed only from a clean checkout at the tag (WP7).
- **Commits.** Conventional, one per finished piece, `pnpm verify` green,
  ending with the co-author line. Intermediate commits stay untagged. The
  README row's "Last commit" column holds the latest hash before the
  commit (a commit cannot hold its own); a package in progress shows
  "in progress: <done>; next: <part>". Tick boxes in
  DEFINITION-OF-DONE.md itself as they land, with the evidence beside
  each (02, R37, R38).
- **Docs are incremental (02, R29).** Each package updates the docs its
  change touches in the same commit: the usage text, the doc lines it
  contradicts, the page for the command it adds. A new page on WP6's list
  may start in the package that builds its feature. WP6 is the full pass
  before the tag.
- **Tools (02, R38).** Call the advisor tool at the start and end of each
  work package, when stuck, and before declaring done. For broad reads,
  reviews and adversarial checks, use the Workflow tool when the session
  has Ultracode on, otherwise subagents. Run `/code-review` before the tag
  (WP6). Write engine code in the main thread so no two writers touch the
  same file; WP3's eval runs may go to subagents (02, R32).
- **Baseline and "no new errors".** The v3.1.0 baseline (test counts, a
  clean sample brain) is in GOAL.md. "No new errors" also means no new
  warnings, except rules named in 02-decisions.md (02, R38).
- **Record departures.** Any change from the spec or from 02 goes into the
  "Changes during the build" list in [02-decisions.md](02-decisions.md),
  newest first, with the reason.

## WP1: dated facts and dream-safe lineage (spec section 1)

Foundation for everything else; do it first. Suggested order, one green
commit per piece: `facts.ts`; lineage and the CLI; conformance with the
hook filter; reads; migrate; upgrade-check; scaffold; the scratch-copy
check. Each piece changes the doc lines it contradicts in its own commit
(02, R14, R29).

**`src/okf/facts.ts`** (new, Workers-safe, no `node:` imports). Tests
first, in a new `test/okf-dated-facts.test.ts`.
- The source-of-truth set (02, R1): `isLayered` (any `memory-layer`
  value); the default types `fact`, `reference`, `event`, `decision`,
  replaced by `okf.sourceOfTruthTypes` (add an `okf` block to
  `InstanceConfig`); the evidence targets (in-bundle concepts cited with
  `x-animamesh-role: evidence`, resolved edges only; untyped, `brain://`
  and external edges do not count). A layered concept is never a source
  of truth by its type; an evidence target is one whatever its layer.
- `isDated` (R1): `date` is `YYYY-MM-DD` or an RFC 3339 date-time with an
  offset; a month alone is undated.
- `asOf` for an edge's `x-animamesh-as-of`, a `YYYY-MM-DD` date (R19).
- `x-animamesh-history` parse and shape check (R21): entries
  `{ as_of, was, sources?, recorded? }`, oldest first, each `as_of`
  earlier than the next and than the concept's `date`, `sources` naming
  ids of this file's own `sources` entries.
- `successors()` (R5): reads `superseded_by` (one path) and
  `x-animamesh-superseded-by` (one path or a list) from WP1 on, follows
  chains to live concepts, at most 8 hops, cycle-safe; a successor that
  does not resolve reads as retired. Lineage, reads, the trust section,
  the `supersededBy()` users (`trust.ts:213-215`, U9) and `TRIVIAL_KEYS`
  all use it.
- The marker helpers: the root index's `x-animamesh-okf-profile`, as the
  string "3.2" or the number 3.2 from unquoted YAML (R7).
- `isFrozen` (R15a), shared by conformance and migrate: `immutable`, the
  constitution or an inherited one, or a `mirror-of` copy (today in
  `migrate.ts:218`). Lineage's quiet citer and upgrade-check U8 keep their
  own tests.
- `V32_RULES`: every rule id v3.2 adds; defined here, re-exported by
  `conformance.ts` (R7). WP2 and WP4 add their ids as they land.

**Lineage** (`src/okf/lineage.ts`; 02, R5, R6, R19, R20, R21).
- An edge into a deprecated concept with a successor shows "absorbed into
  <successor(s)>": information, not a flag. It never compares dates or
  times with the successor. It flags only "upstream changed via
  <successor>", when one of the successor's own non-prior edges flags. A
  non-prior edge recurses into the successor; a `prior` edge recurses into
  the note itself. A split reports and checks every successor.
- "Fact changed since cited" (R19), the in-place case: an edge whose
  `x-animamesh-as-of` is earlier than the cited concept's `date` (compared
  as written). The history entry with the latest `as_of` on or before the
  edge's as-of names the value relied on ("was ..."); with none, the
  message says the value predates the recorded history. `prior` edges and
  edges without an as-of never flag it.
- Quiet (R5, R15): `prior` edges; every edge of a citing concept that is
  deprecated or `immutable` (`lineage.ts:96`); edges into a deprecated
  concept with no resolvable successor ("retired"). Today's rule
  (`lineage.ts:106`) ignores the role, so a `prior` edge into a live
  concept can flag now; in v3.2 it cannot.
- The `--flagged` report (R6): the direct flags, then "built on flagged
  concepts", every concept downstream of a flagged edge (transitive,
  cycle-safe) with the path back to the flag. The summary also counts, as
  information: edges into absorbed or replaced concepts, inferred dates
  still to confirm (R21), and external evidence citations with neither
  `x-animamesh-read-at` nor `last_modified` (R20).
- Tests, in `test/okf-lineage.test.ts`:
  - keep `:60-68` unchanged and green: it checks a `prior` edge, which
    stays quiet (R14);
  - the named false-flag test (R5): two notes with different dates
    absorbed into one page; a dependent of the older note does not flag
    until an original under the page changes, then flags "upstream
    changed via <page>";
  - evidence, guidance and untyped edges into an absorbed note get the
    label and no flag;
  - a fact changed in place with history flags "fact changed since cited"
    with the right "was", and the "predates the recorded history" message
    appears when no entry matches;
  - a `prior` edge, and an edge with no as-of, never flag "fact changed";
  - a split with two successors; a chain of two dreams; a cycle and the
    8-hop cap; a retired note and an unresolvable successor (both quiet);
  - a `prior` edge into a live concept that changed stays quiet;
  - the ripple section and the summary counts.

**CLI** (`src/cli.ts`; 02, R22, R8). `okf lineage <path> [--depth n]
[--json] [--strict]` and `okf lineage --flagged [--json] [--strict]`; a
path with `--flagged`, or neither, exits 2. JSON carries
`schema: "anima-mesh/lineage@1"`. Exit 0, except `--strict` exits 1 on
any direct flag (the ripple does not count). Also `okf migrate --to 3.2
[--write]`. Update the usage text and `test/cli.test.ts`.

**Conformance** (`src/okf/conformance.ts`, `src/okf/trust.ts`; 02, R1,
R7, R19, R20, R21).
- `animamesh/undated-truth` on a source of truth with no valid `date`. It
  skips `decision` and `event`, which `animamesh/dated` already errors on
  (`conformance.ts:303-306`). A warning, except in the `animamesh` profile
  when the root index carries the marker, and never an error on a frozen
  concept (R15a). It is the only v3.2 rule that ever becomes an error.
- `checkConformance(bundle, profile, { linkExists, sourceOfTruthTypes })`
  reads the marker from the root index itself. `validate`, the edit hook
  and upgrade-check U3 pass the instance's `okf.sourceOfTruthTypes`; run,
  heartbeat, direction and init use the default list.
- Warnings, all in `V32_RULES`: `animamesh/history` (the R21 shape); the
  shape of `x-animamesh-as-of` and `x-animamesh-read-at` (a date when
  present); and, once the marker is set, `animamesh/edge-as-of` on an
  `evidence` edge to a dated source of truth with no as-of (R19).
- The post-run verifier (`verifyConformanceBundle`,
  `src/harness/verifiers-core.ts:26`, called after every local and cloud
  run at `run-core.ts:392` and `direction-core.ts:283`) turns every
  `V32_RULES` issue into a warning before it computes `ok`.
- Test (R7, `test/harness.test.ts`): a temp brain that carries the marker
  and an undated `fact` (built directly, since migration would hold the
  marker) fails `validate` with exit 1, and a FakeProvider run on it
  passes the verifier with the issue among its warnings.

**Edit hook filter** (`src/okf/edit-hook.ts`; 02, R3). Lands in the same
commit as the first v3.2 rule. In a brain without the marker, drop every
finding whose rule is in `V32_RULES` (from conformance and from
`brainIssues`) before choosing the exit code (`:85-91`); with the marker,
report them. Test in `test/okf-edit-hook.test.ts`: an unmarked brain whose
files trip every v3.2 rule landed so far gets the same exit code and text
as under v3.1.0; the same brain with the marker gets the findings.

**Agent reads and the trust section** (`src/harness/run-core.ts`; 02,
R12, R23).
- Declared reads (`declaredReadsContext`, `:743`, loop at `:758-800`)
  read raw text today; they now use the bundle the run already loads. A
  declared file that is absorbed is replaced by its live successor(s)
  under "<decl> (absorbed into <successor>; showing <successor>)". A
  declared folder drops absorbed notes before the 20-file cap, then adds
  live successors not already listed, within the cap, with one line
  naming the skipped notes. Instance-root reads (drafts) are never
  skipped. Explicit read-requests stay literal in v3.2.0.
- The trust section (`knowledgeTrustSection`, deprecated list at
  `:638-652`, capped by `MAX_TRUST_LIST` at `:612`; it reads a string
  `superseded_by` at `:640-645` today) lists only deprecated concepts with
  no resolvable successor, and collapses the rest into "N absorbed or
  replaced; read the replacement".
- Tests: extend `test/declared-reads.test.ts`, and cover the trust
  section's collapsed line.

**Migration** (`src/okf/migrate.ts`, `src/cli.ts`; 02, R8, R15a, R19,
R20).
- Opt-in: `okf migrate --to 3.2` is a dry run; `--write` applies it.
  Until a brain carries the marker, plain `okf migrate --check`
  (`cli.ts:705-708`) and upgrade-check U2 do not count pending 3.2
  backfills, so a plain pin bump stays green; once it carries the marker,
  they include the 3.2 step.
- `migrateBundle` first collects every concept's type, `date`,
  `memory-layer`, frozen state and the evidence targets, and passes them
  to `migrateFile`.
- Date backfill on each non-frozen undated source of truth: the ISO date
  at the start of the file name, else the date part of `generated.at` as
  written (its own offset). Write `date:` after `title:` and
  `x-animamesh-date-inferred: true` on the next line. Anything else is a
  listed leftover to date by hand. A `date` in another form is reported,
  never rewritten.
- Edge backfill, on each non-prior edge to an in-bundle concept with a
  valid `date`: the cited concept's current `date`. In a flow mapping,
  insert `, x-animamesh-as-of: YYYY-MM-DD` before the closing `}`; in a
  block mapping, add a line. When the citing concept's `generated.at` is
  earlier than the cited date, or it has no `generated`, do not backfill;
  list it.
- Frozen files are reported, never edited. `x-animamesh-read-at` is never
  backfilled. The existing post-condition (re-parse and compare) applies.
  Migrate never edits `verified` or `generated`; the module comment says
  so.
- The marker goes on the root index after `okf_version`. It is held, like
  `version-held`, while any non-frozen source of truth is still undated or
  any path leftover remains, so migration never creates an error.
- A brain still before v0.3: decide whether `--to 3.2` runs the v0.3 step
  first or refuses, and record it in 02.
- Tests: extend the migrate tests in `test/okf-v03.test.ts` (or add
  `test/okf-migrate-3-2.test.ts`): the dry run writes nothing; flow and
  block edges; a citer older than the cited date, and a citer with no
  `generated`, are listed, not backfilled; frozen files untouched; the
  marker held, then set once the leftovers are fixed; a rerun after
  `--write` changes nothing; an unmarked brain with pending 3.2 backfills
  passes `okf migrate --check` and U2, and a marked brain with one fails
  both.

**Upgrade-check** (`src/okf/upgrade-check.ts`; 02, R2, R5, R7, R8, R21).
- U0 (`:123-139`, which today fails any baseline that declares v0.3)
  passes when the baseline is pre-v0.3, or when the baseline lacks the
  marker and the bundle now carries it. While the marker is held, U0
  fails with "the 3.2 marker is held: migrate listed N leftovers; fix them
  and rerun `okf migrate --to 3.2 --write`". U1 also requires the marker
  (on a baseline that already declares v0.3; a pre-v0.3 upgrade keeps
  today's U1). How upgrade-check runs the 3.2 step to learn the marker is
  held is the build's choice: record it in 02.
- U5 accepts a `date` that was absent and is now set together with
  `x-animamesh-date-inferred: true`, and a `date` that moved forward
  together with a new `x-animamesh-history` entry whose `as_of` equals the
  old date; any other move of `date` still warns (`:204-208`). U5 also
  checks that the history only grows (R21).
- `substance()` (`:80`) ignores `x-animamesh-as-of` and
  `x-animamesh-read-at` on source entries, and an inferred `date` with its
  flag. `TRIVIAL_KEYS` (`:56`) gains `x-animamesh-superseded-by` and
  `x-animamesh-retired-reason`. U9 (`:282-294`) resolves successors
  through `successors()`. U3 passes the instance's
  `okf.sourceOfTruthTypes`.
- Splitting `checkUpgrade` into per-gate functions is WP2's (R13); start
  it here if that is easier.
- Tests, next to `test/upgrade-check.test.ts:101-103`: a v3.1 brain (v0.3,
  no marker) migrated to 3.2 passes U0 to U11 with no FAIL; a baseline
  that already has the marker fails U0; a held marker fails U0 with the
  message above.

**Scaffold and the working agreement** (`src/init/scaffold.ts`; 02, R25,
R37; invariant 5). New brains come out dated, with the marker on the root
index, so the scaffold's self-check runs with escalation on. Rewrite
`standardsPack` (`:401`), which goes into every new brain's CLAUDE.md:
`date` is the as-of; a changed fact is edited in place with an
`x-animamesh-history` entry; edges to dated facts carry
`x-animamesh-as-of`; external citations carry `x-animamesh-read-at`.
`test/init.test.ts` asserts that init output has no v3.2 finding under the
`animamesh` profile and no new finding under the plain `okf` profile.

**Docs in the same commits** (02, R14, R29). The quiet rule written at
`docs/okf-v0.3.md:299-300` and in the `lineage.ts:39-40` comment becomes:
`prior` edges, citing concepts that are deprecated or `immutable`, and
retired targets. `docs/lineage.md` gains the absorbed label, "fact changed
since cited" and the ripple; its "nothing is back-filled" bullet
(`:151-152`) changes, since the opt-in 3.2 migration backfills edge as-of
dates. Section 7 of `docs/okf-v0.3.md` lists the new keys;
`docs/memory-layout.md` states the as-of and source-of-truth rule (a
layered note is not a source of truth by its type). The `okf lineage` and
`okf migrate` usage text shows the new flags.

**The scratch-copy check** (02, R27, R36). The recipe, the brain paths and
the v3.1.0 baseline numbers are in
`local-only/2026-12-12-v3-2-rollout-private.md`; where that file differs
from 02 or this plan, 02 and this plan win. For each of the operator's
real brains:
1. Copy it into the session scratchpad, never into this repo, with
   `rsync -a --exclude node_modules --exclude '.env*' --exclude .dev.vars
   --exclude .wrangler <brain>/ <scratch>/<name>-copy/`. It keeps `.git`,
   so `--since HEAD` works.
2. `pnpm cli okf migrate --to 3.2 --instance <copy>` (the dry run), then
   the same with `--write` on the copy. If the marker is held, record the
   leftovers it lists (the rollout will date them by hand on the real
   brain), date them by hand on the copy, and rerun `--write` until the
   marker is set.
3. `pnpm cli validate <copy>` under both profiles (`--profile okf` for
   the plain one), `pnpm cli okf upgrade-check --since HEAD --instance
   <copy>`, and `okf lineage --flagged`.
4. Pass: no new errors or warnings beyond the rules named in 02, no lost
   verification, no FAIL in U0 to U11. Real numbers go to `local-only/`;
   02 gets a neutral line. Delete the copies.

WP6 reruns this check with the final rules, before the tag.

## WP2: `okf dream plan` and `okf dream check` (spec section 2, code half)

Contracts: 02, R11, R13, R16, R17. A new module `src/okf/dream.ts`, with
any logic the Worker could ever need in a `*-core.ts` module.

- **`okf dream plan [--json] [--baseline-out <folder>]`** (R16). Lists
  candidates (notes tagged `memory-layer: working` or `episodic`) by
  folder; grouping by topic is the agent's call. It never offers
  decisions, `immutable` records, the constitution, sources of truth that
  carry no `memory-layer`, `log.md` or `memory-layer: semantic` pages. A
  candidate cited as evidence is offered with "cited as evidence by N;
  lineage will follow the successor". It reports undated sources of
  truth, flagged claims, marked notes and sizes (files, words, estimated
  tokens), and writes nothing in the bundle.
- **The dream baseline is a folder** (R11, R16). Nothing in the engine
  writes one today; `okf upgrade-check --baseline <folder>` only reads a
  copy. `okf dream plan` copies the bundle to
  `$TMPDIR/anima-mesh-dream-<brain id>-<yyyy-mm-dd-hhmm>/` (or to
  `--baseline-out`, refused inside or around the brain) and prints the
  path.
- **`okf dream check [--baseline <folder> | --since <rev>]`** (R16):
  default `--since HEAD` in a git brain; exits non-zero on any failure.
- **Upgrade-check refactor** (R13): split `checkUpgrade` (one function
  today) into per-gate functions and reuse U4 to U9 where they fit. U10
  and U11 only warn, so the dream check has its own failing rules for the
  log and lineage.
- **Schema** (R5): `successors()` already reads `x-animamesh-superseded-by`
  (WP1). WP2 adds only its shape check and `x-animamesh-retired-reason`,
  as warnings whose ids join `V32_RULES` and the R3 hook test.
- **The dream page** (R17) keeps the absorbed notes' type, sets
  `memory-layer: semantic` (so it is neither a source of truth by type
  nor a dream candidate), and its `date` is the latest as-of among the
  absorbed notes. The plan and the check rely on this.
- **Tests** (a new `test/okf-dream.test.ts`): the plan's exclusions, the
  evidence note and the baseline refusal; one passing dream, checked
  against a baseline folder and against `--since`; then one failing test
  per rule, named after the rule:
  1. a file was deleted;
  2. an absorbed note lacks `status: deprecated` or a successor;
  3. a split lacks `x-animamesh-superseded-by`;
  4. a prune lacks `x-animamesh-retired-reason`;
  5. the dream page's `generated.at` is not fresh;
  6. the dream page's `generated.by` does not name the dreamer;
  7. an absorbed note is not cited as `prior`;
  8. an original is not cited as `evidence`;
  9. a footnote on the dream page does not resolve;
  10. the dream page's markings do not cover the absorbed notes' union;
  11. an absorbed note's `x-animamesh-history` entry is missing from the
      dream page (same `as_of` and `was`);
  12. an absorbed note's `date` is not recorded as `x-animamesh-as-of` on
      its `prior` entry;
  12a. an `evidence` edge on the dream page to an original an absorbed
      note also cited carries a later as-of than the note recorded (the
      earliest, when several did), which would drop a flag (02, R39);
  13. something the plan excludes was deprecated or edited (other than
      being cited);
  14. `log.md` has no entry with files and words before and after;
  15. a touched file fails `validate`.
- **Check** (R26): on migrated scratch copies (remake them with WP1's
  recipe), `okf dream plan` lists candidates, or the brain needs the
  playbook's tagging step (WP3) first. Record which in `local-only/`, and
  a neutral line in 02. WP6 step 1 repeats this with the final rules.
- **Docs**: the usage text; `docs/dreaming.md` may start here (WP6
  finishes it).

## WP3: dream skill, skill install and evals (spec section 2, agent half)

Use skill-creator (`~/.claude/skills/skill-creator/SKILL.md`). Design and
bar: [05-dream-skill-and-evals.md](05-dream-skill-and-evals.md).
Contracts: 02, R10, R18, R26, R32, R34.

- **The skill**, in `templates/skills/dream/`: `SKILL.md`, `references/`
  (05 lists them; `playbook.md` teaches tagging supporting notes
  `memory-layer: working` before a first dream in a brain that has no
  tags, R26), node-only `scripts/`, and `evals/` (`evals.json`, fictional
  fixtures, `grade.mjs`). Each fixture is a full instance with config and
  has at least 3 notes per expected dream page (R34).
- **Skill install in `export-local`** (`src/local/agents.ts`,
  `agents-core.ts`; R10, R18). `export-local` knows no engine path today;
  only `okf hook install` does, through `ENGINE_DIR` (`src/cli.ts:60`), so
  pass it in. For every `templates/skills/<name>/` in the engine, copy
  `SKILL.md`, `references/` and `scripts/` (never `evals/` or a workspace)
  to `<brain>/.claude/skills/<name>/` with a stamp file
  `.anima-mesh-skill.json` (`{ engine, version }`). Replace only folders
  that carry the stamp; refuse and report a same-named folder without
  one; leave the brain's own skills alone. Create
  `.agents/skills -> ../.claude/skills` only if `.agents/skills` is
  absent. `init` already runs `export-local` when the roster has a hub, so
  new brains get the skills.
- **How the scripts find the engine** (R18): `engine.localPath` in
  `animamesh.config.json`, relative to the brain (add `localPath` to
  `InstanceConfig.engine`, `src/instance/config-core.ts:97`), then the
  `ANIMA_MESH_ENGINE` environment variable. They run
  `node <engine>/dist/cli.js` when built, else the engine's tsx; otherwise
  they print the exact command for the person to run. No committed file
  gets an absolute home path. The skill works without its scripts: on a
  locked-down laptop the agent follows the references and runs the check
  where the engine runs.
- **`.gitignore`**: add `templates/skills/dream-workspace/`.
- **Tests** (`test/local-agents.test.ts`): only `SKILL.md`, `references/`
  and `scripts/` are copied, with the stamp; a rerun replaces a stamped
  folder; an unstamped same-named folder is refused, reported and left
  untouched; the brain's own skills stay; the `.agents/skills` link is made
  only when absent; no written file holds an absolute path. In
  `test/init.test.ts`: a hub brain from `init` has the skills.
- **The eval runner** (R34), following skill-creator's "Running and
  evaluating test cases": each run gets a fresh temp copy of
  `evals/fixtures/<name>/`; `node templates/skills/dream/evals/grade.mjs
  <run dir>` grades the deterministic assertions; skill-creator's grader
  subagent scores the judgment ones; skill-creator's `aggregate_benchmark`
  builds the benchmark from `templates/skills/dream-workspace/iteration-N`
  (Python dev tooling on the operator's machine only; the skill's own
  scripts stay node). Three runs per fixture, with the skill and against
  the baseline. No HTML viewer: no person reviews mid-goal.
- **The bar** is 05's, including R34's additions: "readable for agents"
  names the topic, what was decided and what is still open, correctly on
  every run; every claim flagged "fact changed since cited" before the
  dream is still flagged on the dream page (`changed-fact`); every eval
  dream page passes the plain `okf` profile. Copy the final benchmark
  summary into `06-dream-eval-results.md` in this folder.
- **Running alongside** (R32): WP3 runs in the main thread, but its eval
  iterations may run in subagents while WP4 and WP5 are coded in the main
  thread; only the main thread writes engine files. The README row for WP3
  says "evals running" until the bar is met or the gap is recorded.
- **Docs**: the skill in `docs/dreaming.md`; `docs/local-agents.md`
  (skills now install with `export-local`); `templates/README.md` (the new
  `templates/skills/`).

## WP4: claims and multiplayer (spec section 3)

Contracts: 02, R9, R15, R24. Every rule here is a warning in v3.2.0. Each
new rule id joins `V32_RULES` and the R3 hook test; `okf/footnote-source`
is a v3.1 rule and does not join, or the hook filter would hide a v3.1
finding (R9).

- **Coverage checks**, scoped to claims files, outward outputs (types in
  `okf.outwardTypes`, a new config key) and files that already use
  footnotes:
  - `okf/footnote-source` stays exactly as it is (`trust.ts:355-361`: a
    warning, and only when the file has at least one source id; R9);
  - `animamesh/footnote-no-sources`: footnotes in a scoped file that
    declares no source ids (R9);
  - a source that no footnote cites warns (`intent` and `guidance`
    sources are exempt);
  - footnote groups that share no sources warn as a split candidate;
  - `animamesh/unsourced-output`: an outward output with no `sources` or
    no footnotes (R24);
  - a claim whose footnotes cite only `intent` sources warns, and its tier
    reads as unknown (R24).
- **Derived tiers** with weakest-tier propagation; `x-animamesh-premises`;
  `x-animamesh-confirmed`; `okf lineage --claims <path>`.
- **Actor check** (`src/brains/core.ts`, the config types, conformance;
  R15): `animamesh/actor-member`. The member half runs only when
  `identity.members` is set (members gain `aliases`); the agent half only
  when `identity.agents` is set (a new list of patterns). Always allowed:
  `anima-mesh/*`, `process:anima-mesh-*` and the configured cognition's
  `<provider>/<model>` (direction focus updates).
- **`okf credit <path>`**: reads footnotes, `sources[].author` and
  `generated.by`, never git.
- **Docs in the same commit**: reword the "medium" lineage section,
  `docs/okf-v0.3.md:245-251` (v3.2 adds coverage checks on the existing
  footnote convention, not per-claim derivation graphs), and the claims
  part of `docs/lineage.md`.
- **Tests**: a passing and a failing case for each rule; unfootnoted prose
  files are not flagged; `okf/footnote-source` behaves as in v3.1.0; a
  brain with neither `identity.members` nor `identity.agents` gets no
  actor warning; the cognition's `<provider>/<model>` is allowed; in a
  marked brain the edit hook warns on a non-member `human:` id, and in an
  unmarked brain its output is unchanged (R3).

## WP5: OpenTelemetry files (spec section 4)

Contracts: 02, R15, R37.

- First check the current OpenTelemetry GenAI semantic conventions (span
  and attribute names) with Context7 or the spec site, and Claude Code's
  hook input fields (`session_id`) in the Claude Code docs. Record what
  you found in 02-decisions.md.
- OTLP JSON built by hand (no SDK, no new dependency), in a `*-core.ts`
  module. Config `telemetry: { traces: "files" }`; off when absent.
- (a) `run` and the local `heartbeat` write the run's spans, built from the
  ledger, to `traces/` next to the ledger.
- (b) The edit hook (`src/okf/edit-hook.ts`, `src/okf-hook.ts`). Its
  matcher is `Edit|MultiEdit|Write` (`edit-hook.ts:31`), it returns early
  for anything but bundle Markdown, and today it reads only `cwd` and
  `tool_input.file_path` (`:66`); reading `session_id` and the tool name
  is new. With telemetry on, it appends one tool-call span per Edit,
  MultiEdit or Write on a bundle Markdown file to a per-session file in
  the same `traces/` folder as the run traces (R37): session id, tool,
  file, time, never content. It stays fast, and a telemetry failure never blocks an edit or
  changes the hook's exit code.
- `okf trace <id>`; `okf lineage` shows the sessions and runs that wrote a
  concept (R37), by joining trace files on the file path.
- Tests: off writes nothing; on writes valid OTLP JSON; with telemetry
  failing, the hook's exit code and text are unchanged; the R3 hook test
  still passes (telemetry is off when absent); local mode still makes no
  network call.
- Docs: `docs/telemetry.md` may start here (WP6 finishes it); trace
  files next to the ledger in `docs/storage.md`; telemetry staying on the
  machine in `docs/local-only.md`.

## WP6: sample brain, docs and the tag

Contracts: 02, R4, R26, R27, R29, R30, R37, R38. Code, skills, sample
brain and docs ship together: the sample brain is part of the goal, not a
side task (R30).

1. **Rerun the scratch-copy check** (WP1) with the final rules (R27).
   Also: `okf dream plan` lists candidates on each migrated copy (R26),
   and the plain `okf` profile shows no new findings on it (R37). Fix
   what it finds before the tag.
2. **Sample brain** (R30). `docs/sample-brain/` already exists (about 50
   concepts, the Harborlight claims chain, R15): extend it and keep that
   chain valid. Add members with aliases; dated sources of truth; a fact
   changed in place with history, its flagged claim and the ripple; a
   working workspace and its dreamed page; an output with all three tiers
   and a confirmed inferred claim; an `okf credit` example; a trace
   example. All fictional. It stays clean under both profiles.
3. **`test/sample-brain.test.ts`** (new; no test loads the sample today)
   asserts each example: `validate` clean under both profiles; the flag
   fires and ripples; the tiers and credit come out as documented; the
   trace example reads; and `okf dream check` passes against a before
   state built in a temp copy by reversing the sample's dream (drop the
   dream page and its log entry, restore the absorbed notes' status).
   Tests keep no static fixture files; another way is fine if recorded in
   02.
4. **Docs, the full pass** (R29).
   - New: `docs/dreaming.md`; `docs/telemetry.md`;
     `docs/upgrading-to-v3.2.md`, generic (pin bump; `okf migrate --to 3.2`
     dry run, then `--write`; the convention lines into the brain's
     CLAUDE.md; `export-local`; `okf hook install` to refresh the hook;
     the Worker redeploy from a clean checkout at the tag; tagging notes
     for a first dream; the first dream; steps for a locked-down laptop).
   - Updated: README (status, and what changed, per the engine CLAUDE.md
     release rule); CHANGELOG (a `v3.2.x` section with the upgrade
     procedure); `docs/README.md` (read order, and its "Diagrams" section
     as the media list); `docs/lineage.md`; `docs/okf-v0.3.md`;
     `docs/memory-layout.md`; `docs/local-agents.md`; `docs/local-only.md`;
     `docs/architecture.md`; `docs/storage.md`; the engine CLAUDE.md
     architecture screen; `templates/README.md`; `test/README.md`; the
     `brain-setup` skill (`.claude/skills/brain-setup/`).
   - The film's GIF and still, and their embeds, come with WP8's commit,
     so a slipped film leaves no broken image.
5. **Review.** Run `/code-review` over the changes since `v3.1.0`; fix
   what it finds, or record in 02 why not.
6. **The tag gate** (R4). Tag only when WP1 to WP5 are green and the
   evals have run: `06-dream-eval-results.md` shows the bar met, or the
   gap recorded after three iterations (then tag anyway). The film (WP8)
   never gates the tag.
7. `package.json` version 3.2.0, `pnpm verify` green, the diff scanned,
   then tag `v3.2.0` and push the tag. Put WP6's README row and its DoD
   ticks in the commit that gets the tag. From the tag until WP7's Worker
   redeploy is done, change nothing in the engine checkout (02, R3): hold
   later ticks and README rows in the session scratchpad, and commit them
   right after the redeploy.

## WP7: rollout and the first dream

Private steps, paths and the deploy recipe:
`local-only/2026-12-12-v3-2-rollout-private.md`; where that file differs
from 02 or this plan, 02 and this plan win. Contracts: 02, R3, R4, R18,
R25, R26, R33, R35, R36. "Dry run" means `okf migrate --to 3.2` without
`--write` (R36).

0. **Before touching a real brain**: `v3.2.0` is tagged and pushed, and
   WP6 reran the scratch-copy check with the final rules (R27); if it did
   not, run it now (on scratch copies only, so the engine checkout stays
   at the tag). Until step 1.5 is done, the engine checkout does not
   change: hold ticks and README rows in the scratchpad (WP6 step 7).
1. **The operator's personal brain.**
   1. Pin bump to `v3.2.0` (`engine.ref` in `animamesh.config.json`).
   2. `okf migrate --to 3.2` (the dry run; read the summary), then
      `--write`. Date the listed leftovers by hand and rerun until the
      marker is set.
   3. Copy the v3.2 convention lines from `standardsPack` into the brain's
      CLAUDE.md, in the same commit as the migration (R25).
   4. Before committing: `validate`; `okf upgrade-check --since HEAD`
      (no FAIL in U0 to U11); `export-local` (installs the dream skill);
      `okf hook install` if the hook entry needs refreshing. Then commit
      and push the brain, staging exact paths.
   5. **Worker redeploy (F1).** Tell the operator first, and go ahead
      unless they said otherwise (R36). Deploy only from a clean engine
      checkout at the tag (R3): `git describe --exact-match --tags` prints
      `v3.2.0` and `git status` is clean. So the redeploy comes before any
      engine commit after the tag, WP8's included. If `main` has already
      moved, or another session left the tree dirty, stop this step and
      list it in `07-outcome.md` (checking out the tag in a shared
      checkout would affect other sessions). Record the deploy, with the
      rollback version id, in the operator's Cloudflare history. Then
      commit the held ticks and README rows.
   6. **Beat evidence** (R35). Check the Worker's health endpoint, then
      take the next scheduled beat in the ledger, or a beat the operator
      fires. The session never reads the beat token. Neither is a
      credentials stop; if no beat has come by the end, list that box in
      `07-outcome.md` with what the operator must do.
   7. **First dream (F2).** Tell the operator first, and go ahead unless
      they said otherwise (R36). The gate (R4): every deterministic eval
      assertion passed on every run, and zero invented facts (without
      them, list the dream as blocked); if another judgment bar is short,
      tell the operator, record the gap and go ahead. `okf dream plan`
      must list candidates (if none, tag supporting
      notes per the playbook first, R26). Notes that carry any marking are
      excluded. Run the dream skill in a Claude Code session in the brain,
      so its edit hook checks each write; then `okf dream check`, commit,
      push, and a before and after report (files, words, estimated tokens,
      edges kept and added) to the operator, and in neutral terms in
      `07-outcome.md`.
2. **The company brain**: the scratch-copy check only (`--write` on a
   copy). The real brain is untouched until after the talk (R36).
3. **A brain on a locked-down laptop** (R33): written steps only; there is
   no access from this machine. It allows no new executables, so the
   dream skill runs from its references, without its scripts (R18). The
   private steps go in `local-only/`; the generic ones are in
   `docs/upgrading-to-v3.2.md`.

## WP8: the story film (new; 02, R31)

Depends only on WP6 (the sample brain and the built engine). The film may
be made before or after WP7, and it never gates the tag (R28). A session
started in the operator's HyperFrames workspace should be able to work
from this section alone.

- **The brief.** One premium motion graphic that tells the v3.2 upgrade
  story: about 45 to 75 seconds, silent (the operator narrates it live),
  1920 x 1080 at 30 fps. Operator, 2026-12-12: "premium motion graphics...
  tell this upgrade in one good solid motion graphics that's not super
  long".
- **The bar.** It must clearly beat both the v3.0.4 lineage film
  (`docs/lineage-trace.gif`) and the animated HTML explainers made in
  Claude during planning.
- **Truth on screen.** Every word and number comes from the sample brain
  or from real CLI output of the built engine (for example
  `okf lineage --flagged`, `okf dream plan`, `okf dream check`,
  `okf lineage --claims`, `okf credit`, `okf trace`). Never from a real
  brain.
- **The story.** Start from INTENT "What good looks like": a fact changes
  in place and the claim built on it flags; a dream keeps that flag; the
  flag reaches whatever was built on it; after the dream, lineage still
  reaches every original; claims show their tiers and credit. The
  storyline step picks the order and cuts what does not fit.
- **How.** Local only, with HyperFrames: no cloud render, no paid voices
  or clips. Use the HyperFrames skills in order: storylines, spec, design,
  build, `hyperframes check`, frame-by-frame QA, then a review that names
  the weakest shot, and fix it. The skills load only in the operator's
  HyperFrames workspace and need its `hyperframes` launcher, not `npx`
  (path and rules in `local-only/`).
- **Size budget and where it lands.** The repo gets a GIF cut (at most
  about 20 seconds and 5 MB, 960 px wide) and a still PNG, both in
  `docs/`, embedded in the README and `docs/dreaming.md` and listed in
  `docs/README.md`. The full master goes to the operator's video folder,
  outside the repo (location in `local-only/`). Neither the master nor
  the workspace is committed.
- **Commit.** A docs commit on `main`, made after WP7's Worker redeploy
  (WP7 step 1.5) so the deploy still finds the checkout at the tag. It
  rolls into the next v3.2.x tag. The README progress table gives WP8
  its own row.

## If something blocks

- **A rule that would flood real brains with warnings**: narrow its scope
  and record the change in 02-decisions.md. Never "fix" old files in bulk
  to silence a new rule.
- **A box that cannot be met**: list it in `07-outcome.md` as blocked,
  with the reason and what the operator must do. The goal is done when
  every box is met with evidence or listed that way (02, R4).
- **The eval bar not met after three iterations**: record the gap in
  `06-dream-eval-results.md`, tag anyway, keep iterating if time allows,
  and say so in the report (R4). Never lower the bar silently.
- **The first real dream with a judgment bar short**: it still needs
  every deterministic assertion passing on every run and zero invented
  facts. With those, tell the operator, record the gap and go ahead (R4;
  02 lists it under "Needs the operator's eye").
- **The film slips**: it never holds the tag. List it in `07-outcome.md`
  and land it in a later v3.2.x docs commit (R31).
- **`main` moved past the tag, or the tree is dirty, before the Worker
  redeploy**: stop that step and list it in `07-outcome.md` (WP7 step
  1.5).
- **A Worker deploy problem**: roll back with the recorded version id,
  record it, and finish everything else.
- **Anything that would need the operator's credentials, a permission
  prompt or a decision these docs do not cover**: stop that step, finish
  the rest, and list it in `07-outcome.md`. Waiting for a beat is not such
  a stop, and the session never reads the beat token (R35).
