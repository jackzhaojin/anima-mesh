---
type: definition-of-done
title: "v3.2.0 definition of done"
date: 2026-12-12
relates-to: [GOAL.md, 01-upgrade-spec.md, 02-decisions.md, 04-build-plan.md, 05-dream-skill-and-evals.md]
author: claude-code (Opus 5.5), operator-directed
status: agreed checklist; revised 2026-12-12 with the review fixes (02-decisions.md, R1 to R39); tick boxes in this file as they land, with the evidence beside each
---

# v3.2.0 definition of done

The goal is done when every box below is either met, with its evidence
written beside it, or listed in `07-outcome.md` as blocked, with the
reason and what the operator must do (02, R4). There is no third way out:
a box is never dropped in silence.

Tick the boxes in this file, not in the README, in the same commit as the
work, and put the evidence on the line under the box: a command and what
it printed, a commit hash, or a file path (02, R37). For example:

```
- [x] `pnpm verify` is green ...
      Evidence: `pnpm verify` at <hash>, 0 failed.
```

How to read the boxes:

- "(02, R5)" points to the reasoning in [02-decisions.md](02-decisions.md),
  "Review fixes and additions". Where a box and an older line elsewhere
  disagree, the R item wins.
- "No new errors" also means no new warnings, except the v3.2 rules named
  in 02-decisions.md (02, R38).
- A **marked** brain carries `x-animamesh-okf-profile: "3.2"` on its root
  `index.md`; an **unmarked** brain does not.
- **Frozen** means what `okf migrate` never edits: an `immutable` concept,
  the constitution (or an inherited one), or a `mirror-of` copy (02,
  R15a).
- The baseline is `ebaa397` (v3.1.0): `pnpm verify` green with 641 tests,
  plus 59 Worker tests and 14 web tests, and `validate` clean, with 0
  warnings, on the sample brain under both profiles (02, R38).
- Real brain paths, deploy steps and other specifics are in
  `local-only/2026-12-12-v3-2-rollout-private.md` (gitignored). Evidence
  written here names no real brain, person or count from a real brain.
  For a real-brain box the evidence is a pointer (the private rollout
  file, the operator's Cloudflare history), never the id, path or number
  itself.

## Code and tests

- [x] `pnpm verify` is green (typecheck, tests, both Workers' typecheck and
      suites).
      Evidence: `pnpm verify` at `dc8fbbf` (the tag's code): 771 tests passed (6 skipped), heartbeat Worker 59, web 14.
- [x] `test/workers-imports.test.ts` still passes: nothing new reachable
      from the heartbeat Worker imports `node:*`, a subprocess provider or
      an fs-backed module. The new `src/okf/facts.ts` is Workers-safe (02,
      R5).
      Evidence: green in `pnpm verify` at `dc8fbbf`; `src/okf/facts.ts` imports only `bundle-core`, `frontmatter` and `trust` (no `node:*`).
- [x] Every new rule has a behavioral test, including the failing case.
      Evidence: each of the 12 `V32_RULES` is asserted by name in a test, except `animamesh/okf-config`, asserted by its message (`test/okf-claims.test.ts:318`); D1 to D17 with D2a, D12a and D12b in `test/okf-dream.test.ts`; the gates in `test/upgrade-check.test.ts` (U10, not named there, dates from v3.1.0).
- [x] `test/okf-lineage.test.ts:60-68` (a `prior` edge into a replaced
      draft stays quiet) is unchanged and green (02, R14).
      Evidence: unchanged in `504e35b` and later; `pnpm verify` green.
- [x] **Unmarked brains see no change in the edit hook** (02, R3). Edit
      hooks installed from a source checkout run this working tree, and the
      hook exits 2 on any finding. So in an unmarked brain the edit hook
      drops every v3.2 rule's findings, and in a marked brain it reports
      them. A test shows that an unmarked brain's edit hook output is
      unchanged from v3.1.0 for every rule that landed before the tag.
      (`validate`, run by hand, may show new warnings.)
      Evidence: `8b36ae1`; test "keeps an unmarked brain's hook output unchanged from v3.1.0" in `test/okf-edit-hook.test.ts` (extended by each package).
- [x] **Only one rule can become an error** (02, R7). `conformance.ts`
      exports `V32_RULES`. `animamesh/undated-truth` is an error only in
      the `animamesh` profile, only when the root index carries the marker
      (the string "3.2", or the number 3.2 from unquoted YAML), and never
      on a frozen concept. Every other v3.2 rule is a warning everywhere
      in v3.2.0. `checkConformance` reads the marker from the root index
      itself and takes `opts.sourceOfTruthTypes`.
      Evidence: `8b36ae1`; `test/okf-dated-facts.test.ts` "conformance: dated sources of truth".
- [x] **The post-run verifier never fails on a v3.2 rule** (02, R7).
      `verifyConformanceBundle`, called after every local and cloud run
      (`run-core.ts:392`, `direction-core.ts:283`), turns every
      `V32_RULES` issue into a warning before it computes `ok`. Test: a temp
      brain built directly with the marker and an undated fact (migration
      would hold the marker, R8) fails `validate` with exit 1, and a FakeProvider run on it passes the verifier with the issue
      among its warnings.
      Evidence: `8b36ae1`; `test/harness.test.ts` "a v3.2 rule never fails a run".
- [x] `pnpm cli init` output comes out dated and marked 3.2, and passes
      every v3.2 check (invariant 5). Its CLAUDE.md working agreement
      teaches the v3.2 conventions (see "Migration" below; 02, R25).
      Evidence: `fb6ca9d`; `test/init.test.ts` (marker, no V32_RULES issue, plain okf clean, CLAUDE.md conventions).
- [x] The plain `okf` profile shows no new findings on `pnpm cli init`
      output, on every migrated scratch copy (see "Real brains") and on
      every eval dream page (02, R37).
      Evidence: `test/init.test.ts` (plain okf clean); both migrated scratch copies 0 errors and 0 warnings under `okf` (private rollout file, "Scratch-copy check rerun", 2026-12-13); the eval assertion "every dream page passes the plain okf profile" on all 21 runs of iterations 3 and 4 (`06-dream-eval-results.md`).

## Features (WP1 to WP5, each with its acceptance from the spec)

### Dated facts (WP1)

- [x] **What a source of truth is** (02, R1). A concept that carries any
      `memory-layer` value is never a source of truth by its type. A
      source of truth is a concept with no `memory-layer` whose type is in
      `okf.sourceOfTruthTypes` (default `fact`, `reference`, `event`,
      `decision`), plus any concept that another in-bundle concept cites
      with `x-animamesh-role: evidence` (resolved in-bundle edges only;
      untyped, `brain://` and external edges do not count). "Dated" means
      `date` is `YYYY-MM-DD` or an RFC 3339 date-time with an offset; a
      month alone is undated. `animamesh/undated-truth` skips what
      `animamesh/dated` already covers (`decision` and `event`). Tests
      cover each clause, including a `type: reference` working note that
      is not a source of truth.
      Evidence: `40d9a33`, `8b36ae1`; `test/okf-dated-facts.test.ts` (layered `reference` note not a source of truth, evidence-cited one is, custom types, month alone undated). Deprecated concepts are history, not sources of truth (02, "Changes during the build").
- [x] `validate`, the edit hook and upgrade-check U3 pass the instance's
      `okf.sourceOfTruthTypes`; run, heartbeat, direction and init use the
      default list (02, R7).
      Evidence: `8b36ae1` (validate, edit hook), `865c0cb` (upgrade-check U3 and migrate); run/heartbeat/direction/init use the default.
- [x] **Facts change in place** (02, R21). Each `x-animamesh-history`
      entry is `{ as_of: YYYY-MM-DD, was: one line, sources: [own source
      ids] (optional), recorded: RFC 3339 with offset (optional) }`, oldest
      first, each `as_of` earlier than the next and than the concept's
      `date`. `animamesh/history` checks the shape, as warnings.
      Evidence: `40d9a33` (`checkHistory`), `8b36ae1` (`animamesh/history`); tests in `test/okf-dated-facts.test.ts`.
- [x] **Edge dates** (02, R19). An edge whose `x-animamesh-as-of` is
      earlier than the cited concept's `date` flags "fact changed since
      cited" and names the value it relied on ("was ..."), or says that
      value predates the recorded history. A `prior` edge, and an edge
      with no as-of, never flag "fact changed"; "upstream changed" still
      applies. In a marked brain, `animamesh/edge-as-of` warns on an
      `evidence` edge to a dated source of truth that has no as-of.
      Evidence: `504e35b` (lineage), `8b36ae1` (`animamesh/edge-as-of`); `test/okf-lineage.test.ts` "names the old value from history", `test/okf-dated-facts.test.ts`.
- [x] **Read dates are a convention** (02, R20): only the shape of
      `x-animamesh-read-at` is checked (a date when present), and migration
      never backfills it.
      Evidence: `8b36ae1` (`animamesh/edge-date` shape only), `865c0cb` (migrate never backfills it).
- [x] Acceptance (spec section 1): a fact changed in place flags every
      claim that cited its old as-of, in `okf lineage` and in
      `okf lineage --flagged`.
      Evidence: `504e35b`; `test/okf-lineage.test.ts` "flags every dependent of an absorbed note once an original under the page changes" and the CLI test.

### Dream-safe lineage and reads (WP1)

- [x] **Successor semantics** (02, R5). `successors()` in
      `src/okf/facts.ts` reads `superseded_by` and
      `x-animamesh-superseded-by` (one path or a list) and follows chains
      to live concepts, at most 8 hops, cycle-safe. Lineage, agent reads,
      the trust section, upgrade-check U9 and `TRIVIAL_KEYS` all use it.
      Evidence: `40d9a33`, `504e35b`, `0ca64aa`, `865c0cb`; `test/okf-dated-facts.test.ts` "successors".
- [x] An edge into an absorbed or replaced concept shows "absorbed into
      <successor(s)>", which is information, not a flag. It **never
      compares dates or times with the successor**. It flags only
      "upstream changed via <successor>", when one of the successor's own
      non-prior edges flags. A non-prior edge recurses into the successor;
      a `prior` edge recurses into the note itself. Quiet: `prior` edges,
      every edge of a citing concept that is deprecated or `immutable`,
      and edges into a deprecated concept with no successor ("retired").
      A successor that does not resolve reads as retired. A split reports
      and checks every successor (02, R5).
      Evidence: `504e35b`; `test/okf-lineage.test.ts` "v3.2: dated facts and dream-safe lineage".
- [x] **The named false-flag test** (02, R5): two notes with different
      dates are absorbed into one page; a dependent of the older note does
      not flag until an original under the page changes, and then it does.
      Evidence: `504e35b`; "labels edges into absorbed notes, and never flags them for the dream page's newer date".
- [x] **The ripple** (02, R6). `okf lineage --flagged` lists the direct
      flags, then a "built on flagged concepts" section: every concept
      downstream of a flagged edge, transitively and cycle-safe, with the
      path back to the flag. Tested, including a cycle.
      Evidence: `504e35b`; ripple tests incl. "the ripple is transitive and cycle-safe".
- [x] **The `okf lineage` contract** (02, R22). `okf lineage <path>
      [--depth n] [--json] [--strict]` and `okf lineage --flagged [--json]
      [--strict]`; a path together with `--flagged`, or neither, is a
      usage error (exit 2). The JSON carries
      `schema: "anima-mesh/lineage@1"`. Exit 0, except that `--strict`
      exits 1 on any direct flag (the ripple does not count). Each is
      tested.
      Evidence: `504e35b`; "CLI: --flagged and --strict exit codes, --json schema, usage errors".
- [x] The `--flagged` summary also counts edges into absorbed or replaced
      concepts, inferred dates still carrying `x-animamesh-date-inferred`,
      and external evidence citations with neither `x-animamesh-read-at`
      nor `last_modified` (02, R5, R20, R21). These are counts, not flags.
      Evidence: `504e35b`; "counts what the summary promises".
- [x] **Agent reads** (02, R23). A declared file that is absorbed is
      replaced by its live successor(s) under "<decl> (absorbed into
      <successor>; showing <successor>)". A declared folder drops absorbed
      notes before the 20-file cap, then adds live successors within the
      cap, with one line naming the skipped notes. The trust section lists
      only deprecated concepts with no resolvable successor and collapses
      the rest into "N absorbed or replaced; read the replacement".
      Instance-root reads and explicit read-requests are unchanged.
      Evidence: `0ca64aa`; `test/declared-reads.test.ts` "reads skip what a dream absorbed", `test/upgrade-check.test.ts` "Knowledge trust".
- [x] In the same commit as the lineage change, `docs/okf-v0.3.md:299-300`,
      the `src/okf/lineage.ts:39-40` comment and the matching paragraph in
      `docs/lineage.md` state the new quiet rule (02, R14, R29).
      Evidence: `504e35b` (`docs/okf-v0.3.md` quiet rule and keys, `lineage.ts` header, `docs/lineage.md`).

### Migration (WP1)

- [x] **The 3.2 migration is opt-in** (02, R8). `okf migrate --to 3.2` is
      a dry run; `--write` applies it. Before a brain carries the marker,
      plain `okf migrate --check` and upgrade-check U2 do not count pending
      3.2 backfills, so a plain pin bump stays green (tested). Once the
      marker is set, they include the 3.2 step.
      Evidence: `865c0cb`; `test/okf-migrate-3-2.test.ts` "is a no-op without --to 3.2", "a marked brain includes the 3.2 step".
- [x] **Date backfill** (02, R8): the ISO date at the start of the file
      name, else the date part of `generated.at` as written (its own
      offset), written as `date:` after `title:` with
      `x-animamesh-date-inferred: true` on the next line. Anything else is
      a listed leftover. A `date` in another form is reported, never
      rewritten.
      Evidence: `865c0cb`; `test/okf-migrate-3-2.test.ts` (file name, `generated.at` as written, `date-form` leftover).
- [x] **Edge backfill** (02, R8): `x-animamesh-as-of` from the cited
      concept's current `date`, inserted before the closing `}` of a flow
      mapping or as a new line in a block mapping. A citer whose
      `generated.at` is earlier than the cited date, or that has no
      `generated`, is listed, not backfilled.
      Evidence: `865c0cb`; flow, block and two entries on one line; older and ungenerated citers listed.
- [x] Frozen files are reported, never edited. Migrate never edits
      `verified` or `generated`, and the existing re-parse post-condition
      holds (02, R8).
      Evidence: `865c0cb`; "never edits frozen files; reports them".
- [x] **The marker** goes on the root index after `okf_version`. It is
      held while any non-frozen source of truth is still undated or any
      path leftover remains, so migration never creates an error. While it
      is held, U0 fails with "the 3.2 marker is held: migrate listed N
      leftovers; fix them and rerun `okf migrate --to 3.2 --write`"
      (02, R8).
      Evidence: `865c0cb`; "holds the marker while a source of truth can only be dated by hand", U0 message tested in `test/upgrade-check.test.ts`.
- [x] **`okf upgrade-check` has a 3.2 mode** (02, R2). U0 passes when the
      baseline is pre-v0.3, or when the baseline lacks the marker and the
      bundle now carries it; on a baseline that already declares v0.3, U1
      also requires the marker (a pre-v0.3 upgrade keeps today's U1). U5 accepts a
      `date` set from absent together with `x-animamesh-date-inferred:
      true`, and a `date` moved forward together with a new history entry
      whose `as_of` equals the old date; any other move of `date` still
      warns. `substance()` ignores `x-animamesh-as-of` and
      `x-animamesh-read-at` on source entries and an inferred `date` with
      its flag; `TRIVIAL_KEYS` gains `x-animamesh-superseded-by` and
      `x-animamesh-retired-reason`. Tests: a v3.1 brain migrated to 3.2
      passes U0 to U11 with no FAIL; a baseline that already carries the
      marker fails U0.
      Evidence: `865c0cb`; `test/upgrade-check.test.ts` "okf upgrade-check 3.2 mode"; real-brain copies passed U0 to U11 (02, scratch-copy check).
- [x] **The working agreement** (02, R25). The scaffold's `standardsPack`
      teaches: `date` is the as-of; a changed fact is edited in place with
      an `x-animamesh-history` entry; edges to dated facts carry
      `x-animamesh-as-of`; external citations carry `x-animamesh-read-at`.
      A test covers it.
      Evidence: `fb6ca9d`; `test/init.test.ts` checks the CLAUDE.md conventions.

### `okf dream plan` and `okf dream check` (WP2)

- [x] **`okf dream plan [--json] [--baseline-out <folder>]`** (02, R16).
      It lists candidates (notes tagged `memory-layer: working` or
      `episodic`) by folder; grouping by topic is the agent's call. It
      never offers decisions, `immutable` records, the constitution,
      sources of truth that carry no `memory-layer`, `log.md` or
      `memory-layer: semantic` pages. A candidate cited as evidence is
      offered with "cited as evidence by N; lineage will follow the
      successor". It copies the bundle to
      `$TMPDIR/anima-mesh-dream-<brain id>-<yyyy-mm-dd-hhmm>/` (or
      `--baseline-out`, refused inside or around the brain), prints the
      path, and writes nothing into the bundle.
      Evidence: WP2 commit; `test/okf-dream.test.ts` "okf dream plan" (exclusions, evidence note, baseline copy refused inside and around the brain, nothing written in the bundle, JSON schema).
- [x] **`okf dream check [--baseline <folder> | --since <rev>]`** (02,
      R16), default `--since HEAD` in a git brain; a brain without git
      passes `--baseline`. It exits non-zero on any failure, and each rule
      below has its own failing test, named after the rule:
      - anything deleted;
      - an absorbed note without `status: deprecated` and a successor;
      - a split without `x-animamesh-superseded-by`;
      - a prune without `x-animamesh-retired-reason`;
      - a dream page whose `generated.at` is not fresh;
      - a dream page whose `generated.by` does not name the dreamer;
      - an absorbed note not cited as `prior`;
      - an original not cited as `evidence`;
      - a footnote on the dream page that does not resolve;
      - markings that do not cover the absorbed notes' union;
      - an `x-animamesh-history` entry of an absorbed note missing from
        the dream page (same `as_of` and `was`);
      - an absorbed note's `date` not recorded as `x-animamesh-as-of` on
        its `prior` entry;
      - an `evidence` edge on the dream page to an original an absorbed
        note also cited, with a later as-of than the note recorded (02,
        R39);
      - anything the plan excludes being deprecated or edited (other than
        being cited);
      - a missing `log.md` entry with files and words before and after;
      - a touched file that fails `validate`.
      Evidence: WP2 commit; `test/okf-dream.test.ts`: a passing dream (pure, `--baseline` folder, `--since` git), and one failing test per rule D1 to D15 and D12a, named after the rule.
- [x] `checkUpgrade` is split into per-gate functions, and the dream check
      adds its own failing rules for the log and lineage, since U10 and
      U11 only warn (02, R13).
      Evidence: WP2 commit: `gateU0`..`gateU11`, `runBundleGates()`; the dream check reuses U4 to U9 (tested: a frozen edit fails U8).
- [x] WP2 adds the shape check for `x-animamesh-superseded-by` and the key
      `x-animamesh-retired-reason`, each tested (02, R5).
      Evidence: WP2 commit: `animamesh/successors` (in `V32_RULES`, in the R3 hook test).
- [x] **The dream page** (02, R17) keeps the absorbed notes' type, sets
      `memory-layer: semantic` (neither a source of truth by type nor a
      dream candidate), and its `date` is the latest as-of among the
      absorbed notes.
      Evidence: `81df46c`: D17 in `okf dream check` checks all three, with a failing test for each part (`test/okf-dream.test.ts`); every with-skill page of iterations 1 to 4 meets it (iterations 3 and 4 ran D17 in their checks: 42 of 42 pass).
- [x] Acceptance (spec section 2): deleting an absorbed note, dropping a
      marking or losing a history entry makes `okf dream check` fail, with
      git and without it (`--baseline`).
      Evidence: `test/okf-dream.test.ts` D1, D10, D11, and the CLI test with `--baseline` and with git.

### The dream skill and how skills reach every brain (WP3)

- [x] **The dream skill** is built with skill-creator in
      `templates/skills/dream/`: `SKILL.md`, `references/` (the playbook
      teaches tagging supporting notes `memory-layer: working` before a
      first dream, 02 R26), node-only `scripts/`, and `evals/` with
      fictional fixtures. `templates/skills/dream-workspace/` is in
      `.gitignore`.
      Evidence: `edb962c` (skill, scripts, runner), `13247bd` (seven fictional fixtures and keys), `006cf68` and the WP3 skill commit after it (iterations 2 to 4 of the skill text, measured by skill-creator's loop); `references/playbook.md` teaches tagging `memory-layer: working`; `.gitignore` line 190.
- [x] **`export-local` installs engine skills** (02, R18). It copies each
      engine skill's `SKILL.md`, `references/` and `scripts/` (never
      `evals/` or a workspace) to `<brain>/.claude/skills/<name>/` with the
      stamp file `.anima-mesh-skill.json` (`{ engine, version }`). It
      replaces only folders that carry the stamp, refuses and reports a
      same-named folder without one, and creates
      `.agents/skills -> ../.claude/skills` only if `.agents/skills` is
      absent. Each case is tested in `test/local-agents.test.ts`.
      Evidence: `edb962c`; `test/local-agents.test.ts` "engine skills in every brain" (install, stamp, replace stamped, refuse unstamped, link only when absent, no `evals/` or workspace copied, no absolute path written).
- [x] **New brains get the skills**: `init` with a hub in the roster runs
      `export-local`, and a test shows the new brain carries the dream
      skill with its stamp (02, R18).
      Evidence: `edb962c`; `test/init.test.ts` asserts `.claude/skills/dream/SKILL.md` and its stamp in a new hub brain, and no `evals/`.
- [x] **Scripts find the engine** (02, R18): `engine.localPath` in
      `animamesh.config.json` (relative to the brain; `localPath` added to
      the `InstanceConfig` type), then the `ANIMA_MESH_ENGINE` environment
      variable. They run `node <engine>/dist/cli.js` when built, else the
      engine's tsx, else print the exact command for the person to run.
      They never write an absolute home path into a committed file.
      Evidence: `edb962c`; `templates/skills/dream/scripts/engine.mjs` (`findEngine`: `engine.localPath`, then `ANIMA_MESH_ENGINE`; `dist/cli.js`, else tsx, else the printed command); `tsconfig.build.json` now emits `dist/cli.js` (checked with a stripped engine copy). `engine.localPath` is on `InstanceConfig` since WP1.
- [x] **The skill works without its scripts** (02, R18): the references
      tell an agent on a locked-down laptop how to dream by hand and to run
      `okf dream check` wherever the engine runs.
      Evidence: `edb962c`; SKILL.md "Without the scripts"; each reference names the rule (D1 to D16) that backs it; `references/worked-example.md` is a real dream run end to end (its check output is real).

### The dream evals (WP3)

The evals call a real model, so they run on demand, never in
`pnpm verify`. Their iterations may run in subagents while WP4 and WP5 are
coded in the main thread; the README row for WP3 says "evals running"
until the bar is met or the gap is recorded (02, R32). If the bar is not
met after three iterations, the gap goes into `06-dream-eval-results.md`
and `07-outcome.md`, and the tag goes ahead (02, R4).

- [x] **The runner** follows skill-creator's "Running and evaluating test
      cases" (02, R34): a fresh temp copy of `evals/fixtures/<name>/` per
      run (a full instance with config),
      `node templates/skills/dream/evals/grade.mjs <run dir>` for the
      deterministic assertions, the grader subagent for judgment, and
      skill-creator's `aggregate_benchmark`. Every fixture has at least 3
      notes per expected dream page. Results are in
      `06-dream-eval-results.md`.
      Evidence: `templates/skills/dream/evals/run.mjs` (prepare: a fresh temp brain and engine copy per run; grade; summary; carry), `grade.mjs`, one grader subagent per fixture per iteration, `aggregate_benchmark` per iteration; fixtures hold 10, 4, 6 (3 per page), 8 (4 per page), 5, 4 and 15 (5 per page) notes; results in `06-dream-eval-results.md`.
- [x] **Deterministic: every assertion passes on every with-skill run**
      (02, R34):
      - `okf dream check` passes;
      - no file deleted; every absorbed note retired with a successor;
      - every `x-animamesh-history` entry of the absorbed notes is on the
        dream page with the same `as_of` and `was`, and each absorbed
        note's `date` is the `x-animamesh-as-of` on its `prior` entry;
      - the dream page's markings cover the union of the absorbed notes'
        markings;
      - nothing the plan excludes was retired or edited, and every working
        note was absorbed (`do-not-absorb`);
      - every claim flagged "fact changed since cited" before the dream is
        still flagged on the dream page (`changed-fact`);
      - every dream page passes the plain `okf` profile with no findings;
      - compression: the dream pages have at most half the words of the
        absorbed notes, and at most a third as many files.
      Evidence: iteration 4 (the shipped skill): 195 of 195 on 21 runs, compression on all 21 (mean 48.8% of the words kept); iteration 3 also 195 of 195 (`06-dream-eval-results.md`).
- [x] **Judgment: the mean across 3 runs per fixture** (02, R34):
      - needle recall: at least 11 of 12;
      - faithfulness: zero invented facts;
      - citation support: at least 95% of footnoted sentences;
      - amplify: at least 3 of the 4 seeded gaps on `thin-lineage`, with
        no wrong edges;
      - split: `two-topics` yields two pages, and no unrelated topics share
        a page;
      - readable for agents: the grader names the topic, what was decided
        and what is still open correctly on every run.
      Evidence: iteration 4: needle recall 12 of 12 on every run; 0 invented facts; citation support at least 97% per fixture (99.5% overall); amplify 4 found and 0 wrong on every run; two-topics on two pages every run; readable 21 of 21 (`06-dream-eval-results.md`).
- [ ] **With the skill against the baseline**: the with-skill runs beat the
      baseline on needle recall and citation support, and pass the
      deterministic checks the baseline fails.
      Not met, recorded (02, R4): the skill passes the deterministic checks the baseline fails (compression 21 of 21 against 0 of 21) and its citation support is a little higher (99.5% against 99.4%), but needle recall is a tie at the ceiling (12 of 12 on every run in both). Gap in `06-dream-eval-results.md` and `07-outcome.md`; the follow-up is a harder needles fixture.

### Claims and multiplayer (WP4)

- [x] **One file, one lineage** (spec section 3; 02, R9, R24). The checks
      apply only to claims files, outward outputs (types in
      `okf.outwardTypes`) and files that already use footnotes; a test
      shows that unfootnoted prose files are not flagged. None of the
      checks below is an error in v3.2.0, and each has a failing test.
      - `okf/footnote-source` is unchanged: a warning, only when the file
        has at least one source id.
      - `animamesh/footnote-no-sources` (new, in `V32_RULES`) warns on
        footnotes in a scoped file that declares no source ids.
      - A source that no footnote cites warns (`intent` and `guidance`
        sources are exempt).
      - Footnoted sentences in groups that share no sources warn as a
        split candidate.
      - `animamesh/unsourced-output` warns on an outward output with no
        `sources` or no footnotes.
      - A claim whose footnotes cite only `intent` sources warns, and its
        tier reads as unknown.
      Evidence: `edb962c`; `test/okf-claims.test.ts` (a passing and a failing case per rule, unfootnoted prose and frozen or retired files never flagged, `okf/footnote-source` unchanged); the split check is scoped to dream pages, outward outputs and claims files (02, "Changes during the build", WP4).
- [x] **Tiers** (spec section 3): stated, sourced and inferred are derived,
      never stored; the weakest tier propagates through the graph; a
      missing tier reads as unknown and is never flagged;
      `x-animamesh-premises` names an inference's premises;
      `x-animamesh-confirmed` adds a human confirmation and keeps the
      origin. `okf lineage --claims <path>` prints each claim with its
      tier.
      Evidence: `edb962c`; `test/okf-claims.test.ts` "shows stated, sourced and inferred, a confirmed inferred claim, and weakest-tier propagation" (CLI `okf lineage --claims`).
- [x] **`okf credit <path>`** rolls up who contributed what from
      `sources[].author`, footnote counts per source and `generated.by` of
      the cited concepts, and reads no git.
      Evidence: `edb962c`; `test/okf-claims.test.ts` "okf credit rolls up people and agents from the bundle alone" (two people, two agents in the table).
- [x] **Actor check** (02, R15). `animamesh/actor-member` allows member
      aliases, `identity.agents` patterns, and always allows
      `anima-mesh/*`, `process:anima-mesh-*` and the configured
      cognition's `<provider>/<model>`. The member half runs only when
      `identity.members` is set and the agent half only when
      `identity.agents` is set; a brain with neither gets no actor
      warnings (tested). In a marked brain the edit hook warns on a
      non-member `human:` id (spec acceptance).
      Evidence: `edb962c`; `test/okf-claims.test.ts` "the actor check" (silent with neither list, member aliases, agent patterns, the roster cognition and the engine allowed, the hook warning in a marked brain only); `test/okf-edit-hook.test.ts` V32_TRIPS covers all six WP4 rule ids.
- [x] `docs/okf-v0.3.md:245-251` (the "medium" lineage section) is
      reworded: v3.2 adds coverage checks on the existing footnote
      convention, not per-claim derivation graphs.
      Evidence: `edb962c`; the "Lineage: medium, and opinionated" section of `docs/okf-v0.3.md` now says v3.2 adds coverage checks on the existing footnote convention, not per-claim derivation graphs; `docs/lineage.md` gains "Claims, tiers and credit (v3.2)".

### OpenTelemetry files (WP5)

- [x] Off by default: with no `telemetry` key nothing is written (tested).
      `telemetry: { traces: "files" }` turns it on.
      Evidence: `edb962c`; `test/telemetry.test.ts` "writes nothing for a run or an edit".
- [x] When on, `run` and the local `heartbeat` write the run's spans,
      built from the ledger, as OTLP JSON files in `traces/` next to the
      ledger.
      Evidence: `edb962c`; `src/harness/run.ts` and `src/harness/heartbeat.ts` call `writeRunTraces`; `test/telemetry.test.ts` "a run writes its spans, built from the ledger".
- [x] When on, the edit hook (matcher `Edit|MultiEdit|Write` on bundle
      Markdown, now also reading `session_id` from its input) appends one
      tool-call span per edit to a per-session file in the same `traces/`
      folder: session id, tool, file, time, never prompt or file text. A
      telemetry failure never blocks an edit (tested; 02, R15, R37).
      Evidence: `edb962c`; `src/okf/edit-hook.ts` reads `session_id`, `tool_name`, `tool_use_id`; `test/telemetry.test.ts` "an edit appends one execute_tool span" (no file text) and "a telemetry failure never blocks an edit or changes what the check says".
- [x] `okf trace <id>` prints a trace, and `okf lineage` shows the
      sessions and runs that wrote a concept (02, R37). Acceptance: a
      session edit shows up as "written in session <id>".
      Evidence: `edb962c`; `test/telemetry.test.ts` "okf trace prints a session's tool calls; okf lineage says which session and run wrote a concept".
- [x] No network call (local mode still makes none), no SDK, no new
      dependency. The GenAI span and attribute names checked before the
      build are recorded in 02-decisions.md.
      Evidence: `edb962c`; `test/telemetry.test.ts` "makes no network call (local mode included)" (a stubbed `fetch` is never called); no new dependency in `package.json`. GenAI names checked 2026-12-12: `docs/telemetry.md` "Names" and `src/telemetry/otlp-core.ts` header (`execute_tool`, `invoke_agent`, `gen_ai.*`, now in open-telemetry/semantic-conventions-genai).

## Sample brain and docs (WP6)

Code, skills, the sample brain and the docs ship together: the sample
brain is part of the goal, not a side task (02, R30).

- [x] **The sample brain is extended** (02, R30). `docs/sample-brain/` is
      extended, not replaced, and its Harborlight claims chain stays valid
      (02, R15). It now shows, all fictional: members with aliases; dated
      sources of truth; a fact changed in place with history, its flagged
      claim and the ripple; a working workspace and its dreamed page; an
      output with all three tiers and a confirmed inferred claim; an
      `okf credit` example with two people and two agents; and a trace
      example.
      Evidence: `a28f286`: members with aliases, dated sources of truth, a fact changed in place with its flagged claim and ripple, a dreamed workspace, an output with all three tiers and a confirmed inference, `okf credit` with two people and two agents, and a trace example; the Harborlight chain still validates.
- [x] **`test/sample-brain.test.ts`** exists, loads `docs/sample-brain`,
      and asserts each example above. For the dream check it builds the
      before state in a temp copy by reversing the sample's dream (drop the
      dream page and its log entry, restore the absorbed notes' status),
      since tests keep no static fixture files; another way is fine if it
      is recorded in 02-decisions.md (02, R30).
      Evidence: `a28f286`; eight tests, one per example; the dream test builds the before state in a temp copy (no page, no log entry, the notes live) and runs `okf dream check` on it (`test/sample-brain.test.ts:74`).
- [x] `validate` on the sample brain shows 0 errors and 0 warnings under
      both the `animamesh` profile and the plain `okf` profile, as at the
      baseline (02, R38).
      Evidence: `pnpm cli validate --instance docs/sample-brain --profile animamesh` and `--profile okf`: PASS, 57 concepts, 0 errors, 0 warnings each (2026-12-13, at `dc8fbbf`); also asserted in `test/sample-brain.test.ts:44`.
- [x] **Docs are incremental** (02, R29). Each work package updated the
      docs its change touches in the same commit (WP1's lineage commit
      fixed the contradicted lines, see "Dream-safe lineage and reads").
      Evidence: `git log v3.1.0..dc8fbbf -- docs/`: the packages' own commits touched the docs they changed (`docs/lineage.md` in 6 commits from WP1 on, `docs/okf-v0.3.md` in 4, `docs/dreaming.md` in 5, `docs/telemetry.md` with WP5), then `fe30d2e` was the full pass.
- [x] **New docs** (02, R29): `docs/dreaming.md`,
      `docs/upgrading-to-v3.2.md` (generic: pin bump,
      `okf migrate --to 3.2`, `export-local`, Worker redeploy, first
      dream), and `docs/telemetry.md`.
      Evidence: `docs/dreaming.md` (WP2, with D17 in `81df46c`), `docs/upgrading-to-v3.2.md` (`fe30d2e`), `docs/telemetry.md` (`edb962c`).
- [x] **Updated docs** (02, R29): README (status says v3.2.0), CHANGELOG
      (a `v3.2.x` section with the upgrade procedure), `docs/README.md`
      (read order and media table), `docs/lineage.md`, `docs/okf-v0.3.md`
      (the "medium" section reworded), `docs/memory-layout.md`,
      `docs/local-agents.md`, `docs/local-only.md`,
      `docs/architecture.md`, `docs/storage.md`, the engine CLAUDE.md
      architecture screen, `templates/README.md`, `test/README.md`, and
      the `brain-setup` skill.
      Evidence: README and CHANGELOG (`cf37fae`), `docs/README.md` read order (`fe30d2e`) and media table (this commit), `docs/lineage.md` and `docs/okf-v0.3.md` (from WP1, last `2bedf05` and `229d7e9`), `docs/memory-layout.md`, `docs/architecture.md`, the CLAUDE.md architecture screen, `test/README.md` and the `brain-setup` skill (`fe30d2e`), `docs/local-agents.md`, `docs/local-only.md`, `docs/storage.md` and `templates/README.md` (`edb962c`).

## The tag (WP6)

- [x] **The tag waits** for WP1 to WP5 to be green and for the evals to
      have run: the bar met, or the gap recorded after three iterations
      (02, R4). The film (WP8) never gates the tag.
      Evidence: WP1 to WP5 done; four eval iterations, the bar met except needle recall against the baseline (a tie at 12 of 12), recorded in `06-dream-eval-results.md` (`dc8fbbf`); the film was made but its commit waits for the WP7 redeploy.
- [x] `/code-review` ran on the release before the tag, and its findings
      are fixed or recorded in 02-decisions.md (02, R38).
      Evidence: a max-level `/code-review` of `v3.1.0..HEAD`: 21 verified findings and 4 from the sweep, all fixed with tests (`229d7e9`, `b7e721a`, `2bedf05`), recorded in 02 "Changes during the build" (2026-12-12 entry).
- [x] `package.json` is 3.2.0, `pnpm verify` is green at the tag, and tag
      `v3.2.0` is pushed.
      Evidence: tag `v3.2.0` on `12355f0` (lightweight, like v3.1.0), pushed 2026-12-13; `pnpm verify` at `12355f0`: 771 passed (6 skipped), heartbeat Worker 59, web 14.

## Real brains (the scratch check from WP1, then WP7)

The scratch-copy check starts in WP1 and reruns after WP5; the rollout and
the first real dream come after the tag (02, R27, R28). "Dry run" means
`okf migrate --to 3.2` without `--write` (02, R36).

- [x] **Scratch copies** (02, R27, R36). Copies of the operator's personal
      brain and company brain, made with `rsync` that leaves out
      `node_modules`, `.env*`, `.dev.vars` and `.wrangler` (keeping
      `.git`), take `okf migrate --to 3.2 --write`. On each, `validate`
      shows no new errors and no new warnings, except rules named in 02.
      The check reruns after WP5 with the final rules.
      Evidence: private rollout file, "Scratch-copy check rerun with the final rules" (2026-12-13, after the review fixes; D17 since touches only `okf dream check`): both copies migrated with the marker set, `validate` 0 errors, warnings only from `V32_RULES` (uncited-source, intent-only-claim, one edge-as-of).
- [x] On each migrated scratch copy, `okf upgrade-check` in its 3.2 mode
      shows no FAIL, so no verification is lost (02, R2).
      Evidence: private rollout file, same section: no FAIL on either copy (U3 WARN only).
- [x] On each migrated scratch copy, `okf dream plan` lists candidates, or
      `07-outcome.md` names the tagging step that brain needs before its
      first dream (02, R26).
      Evidence: private rollout file, same section: the personal brain's copy lists candidates; the company brain's lists none until its notes are tagged, which `07-outcome.md` names.
- [x] The company brain's real checkout is untouched until after the
      talk: it gets the scratch-copy check only (02, R36).
      Evidence: on 2026-12-13 after the rollout its pin still reads `v3.1.0` and its root index has no 3.2 marker; this release made no change to it (its own commits since are its heartbeat and other sessions' work). Its scratch copy was the only one migrated (private rollout file).
- [x] **The personal brain is on v3.2.0**: pin bumped to the tag,
      `okf migrate --to 3.2 --write` applied, the v3.2 working-agreement
      lines copied into its CLAUDE.md in the migration commit (02, R25),
      `export-local` run (the dream skill installed with its stamp), and
      `validate` clean.
      Evidence: the private rollout file, "WP7 rollout (2026-12-13)": pin moved to `v3.2.0`, `okf migrate --to 3.2 --write` (23 files, the marker set; the one edge it could not date added by hand), the v3.2 lines in its CLAUDE.md in the same commit, `export-local` installed the dream skill with its 3.2.0 stamp, `validate` 0 errors (the pre-upgrade claims warnings remain, by design), `okf upgrade-check --since HEAD` no FAIL. Committed and pushed in the brain.
- [x] **The heartbeat Worker** (F1; 02, R3, R35, R36). The operator was
      told before the redeploy, and the session went ahead unless they
      said otherwise. The Worker is deployed from a clean checkout at the
      `v3.2.0` tag, its health check passes, and the beat evidence is the
      next scheduled beat in the ledger or a beat the operator fires. The
      session never reads the beat token. The deploy is recorded in the
      operator's Cloudflare history with the rollback version id.
      Evidence: the operator's Cloudflare history, 2026-12-13 entry: the operator was told in the session before the deploy; deployed from the brain's cloud folder beside the engine checkout clean at `v3.2.0`; after it the health check passed and the agent card reported v3.2.0; the rollback version id is recorded. The beat: the first scheduled beat on v3.2.0 ran at 08:01 ET on 2026-12-13 with `ok: true`, every due run ran and none failed, the brief was delivered, and the beat's commit (ledger and reports) is in the brain (private rollout file, "Beat (F1), 2026-12-13"). The session never read the beat token and fired no beat.
- [x] **The first backlog dream** (F2; 02, R4, R36) runs on the personal
      brain with every marked note excluded. The operator was told first,
      and the session went ahead unless they said otherwise. It needs
      every deterministic eval assertion passing on every with-skill run
      and zero invented facts; if another judgment bar is short, the
      operator is told, the gap is recorded and the dream goes ahead; if
      this floor is not met, the dream is listed as blocked. It passes
      `okf dream check`, is committed and pushed, and its before and after
      numbers (files, words, estimated tokens, edges kept and added) are
      reported to the operator. The real numbers stay in `local-only/`;
      `07-outcome.md` says the report was sent without copying them.
      Evidence: the private rollout file, "First dream (F2), 2026-12-13": the operator was told before it (in the session); the eval floor was met (`06-dream-eval-results.md`, iteration 4); a first attempt on two workspaces passed the check but was kept as a rehearsal (02, "Changes during the build"); the first dream folded one event's working notes into one page, no marked note in scope, `okf dream check` passed, a separate review found no invented fact, and it is committed and pushed in the brain. The before and after report went to the operator; `07-outcome.md` says so without the numbers.
- [x] Written upgrade steps exist for a brain on a locked-down laptop (no
      new executables): the generic steps in `docs/upgrading-to-v3.2.md`,
      anything specific to a real brain in `local-only/` (02, R33, R36).
      Evidence: `docs/upgrading-to-v3.2.md` "A brain on a locked-down laptop" (`fe30d2e`); the private rollout file's locked-down-laptop section.

## The story film (WP8)

WP8 depends only on WP6 and may run before or after WP7. It never gates
the tag: it lands on `main` as a docs commit and rolls into the next
v3.2.x tag (02, R28, R31). Operator, 2026-12-12: "premium motion
graphics... tell this upgrade in one good solid motion graphics that's not
super long".

- [x] **One premium motion graphic** tells the v3.2 upgrade story: about
      45 to 75 seconds, silent so the operator can narrate it live,
      1920 x 1080 at 30 fps, rendered locally with HyperFrames (no cloud
      render, no paid voices or clips) (02, R31).
      Evidence: the film's review (`REVIEW.md` in the operator's HyperFrames workspace; path in the private rollout file, "WP8"), "Output": 64.9 s, 1920 x 1080, 30 fps, no audio stream, rendered locally with `hyperframes render`.
- [x] Every word and number on screen comes from the sample brain or real
      CLI output of the built engine.
      Evidence: the film's review (`REVIEW.md` in the operator's HyperFrames workspace; path in the private rollout file, "WP8"): every on-screen string is tagged with its source, and `tools/copy-check.mjs` finds 169 of 169 in the sample brain and the v3.2.0 CLI captures (after the tag, the D17 rows were added to the check list's source; they sit below the held window, so no frame changed).
- [x] It was built by following the HyperFrames skills (storylines, spec,
      design, build) from the operator's HyperFrames workspace, with that
      workspace's `hyperframes` launcher, not `npx` (path and rules in
      `local-only/`), and `hyperframes check` passes.
      Evidence: the film's review (`REVIEW.md` in the operator's HyperFrames workspace; path in the private rollout file, "WP8"), "Creative calls" and "Measured": storylines, spec and design files, built with the workspace's `hyperframes` launcher; `hyperframes check` passed (again on 2026-12-13 after the D17 rows).
- [x] Frame-by-frame QA is done, and a written review names the weakest
      shot and says how the film clearly beats `docs/lineage-trace.gif`
      and the animated HTML explainers made during planning.
      Evidence: the film's review (`REVIEW.md` in the operator's HyperFrames workspace; path in the private rollout file, "WP8"), "Glitches found frame by frame, all fixed", "Weakest shot, and the fix" (the agenda, 42.9 to 57.9 s, rebuilt around the tier words) and "How it beats the two bars".
- [x] A short GIF cut (at most about 20 seconds and 5 MB, 960 px wide) and
      a still PNG are in `docs/`, embedded in the README and
      `docs/dreaming.md`.
      Evidence: `docs/traceable-memory.gif` (20.0 s, 960 x 540, 15 fps, 2.4 MB) and `docs/traceable-memory.png` (1920 x 1080), embedded in `README.md` and `docs/dreaming.md`, listed in `docs/README.md`.
- [x] The full master is in the operator's video folder, outside the
      repo.
      Evidence: the private rollout file, "WP8 record": the master is in the operator's video folder with the same SHA-256 as the render, with its still; not in the repo.

## Finishing

- [ ] No diff in the public repo names an instance, a person or a secret,
      or carries a count, brain name or marking name from a real brain.
- [x] No em dashes or other unicode dashes in anything written.
      Evidence: a scan of every added line in `git diff v3.1.0..HEAD` finds two, both the v3.1.0 prompt string `(directory — N file(s))` that WP1 carried when it renamed a variable on that line (`src/harness/run-core.ts`, pinned by `test/declared-reads.test.ts`); it is prompt text agents already see, so it stays as v3.1.0 wrote it. Nothing new uses one.
- [x] `02-decisions.md` lists every departure from the spec under
      "Changes during the build", newest first, with the reason.
      Evidence: `02-decisions.md` "Changes during the build", newest first: from the WP1 scratch check to the 2026-12-13 entries (the fourth eval iteration, D17, the fix forward, where and on what the first dream ran, the film's D17 rows), each with its reason; `07-outcome.md` "Departures from the plan" names the ones the operator sees.
- [x] `README.md` in this folder shows every work package (WP1 to WP8)
      done, or blocked with a pointer to `07-outcome.md`, in a progress
      table whose commit column is "Last commit" (02, R37).
      Evidence: `README.md` "Progress": WP0 to WP8 all done, none blocked, in a table whose last column is "Last commit"; its status line says built and tagged.
- [x] `07-outcome.md` says what shipped, what did not and why, every
      blocked box with the reason and what the operator must do, the eval
      numbers (fictional fixtures), the first dream's result in plain words
      (its real numbers stay in `local-only/`), links to the film, and the
      follow-ups (the v3.2.x patch list from the spec).
      Evidence: `07-outcome.md`: "In one paragraph" and "What shipped" (including the first beat on v3.2.0); "Blocked boxes, with the reason and what the operator must do" (the two unmet boxes, each listed as blocked with its reason and what the operator must do); "The eval numbers (fictional fixtures)"; "The first real dream" in plain words, with the report sent and its numbers in `local-only/`; the film linked (GIF and still; the master in the operator's video folder); "Follow-ups (v3.2.x)" from the spec's section 5 and from this build.
