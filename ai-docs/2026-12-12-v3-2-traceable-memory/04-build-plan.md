---
type: build-plan
title: "v3.2.0 build plan"
date: 2026-12-12
relates-to: [01-upgrade-spec.md, 05-dream-skill-and-evals.md, DEFINITION-OF-DONE.md, GOAL.md]
author: claude-code (Opus 5.5), operator-directed
status: ready to build; progress is tracked in README.md
---

# v3.2.0 build plan

Seven work packages, in order. Each one ends green (`pnpm verify`),
committed and pushed, with its row in the README progress table updated.
The spec is [01-upgrade-spec.md](01-upgrade-spec.md); file:line facts about
today's code are in [03-current-state.md](03-current-state.md).

## How to work

- **Main branch, main checkout.** No branches or worktrees (operator rule).
  Other sessions may share this checkout: stage exact paths, never
  `git add -A`; pull with rebase if the remote moved; never force-push.
- **Public repo.** Before every commit, scan the diff for instance names,
  people, emails and secrets (CLAUDE.md "The one hard rule"). Fixtures and
  examples are fictional. Private rollout details live only in
  `local-only/` (gitignored).
- **Writing style.** No em dashes or other unicode dashes anywhere; plain
  hyphens. Plain words.
- **Invariants** (CLAUDE.md): safety in code; deterministic code only in
  plumbing, gates, ledger and verifiers (CLI checks and reports are fine);
  ledger append-only; conformance, scaffold and tests change together;
  every safety property gets a behavioral test; the Worker bundle stays
  pure Web (`test/workers-imports.test.ts`).
- **Commits.** Conventional, one per finished piece, ending with the
  co-author line. Intermediate commits stay untagged; brains pin tags, so
  `main` can move freely until the v3.2.0 tag.
- **Advisor and workflows.** The operator wants the advisor used freely
  (Fable). Call it at the start and end of each work package. Use
  workflows for broad reads, reviews and adversarial checks; write code in
  the main thread, so no two writers touch the same file.
- **Record departures.** Any change from the spec goes into the "Changes
  during the build" list in [02-decisions.md](02-decisions.md), newest
  first, with the reason.

## WP1: dated facts and dream-safe lineage (spec section 1)

Foundation for everything else; do it first.

- `src/okf/lineage.ts`: follow the successor for edges into deprecated
  concepts that have one (keep `prior` edges and frozen concepts quiet);
  "absorbed into"; "fact changed since cited" from `x-animamesh-as-of`
  against the cited fact's `date` and `x-animamesh-history`; machine-readable
  output for `--json`; a bundle-wide flagged report.
- `src/okf/trust.ts` and `src/okf/conformance.ts`: `animamesh/undated-truth`
  (warning; error only when the root index carries
  `x-animamesh-okf-profile: "3.2"`); parse and validate `x-animamesh-history`.
  The cloud verifier (`src/harness/verifiers-core.ts`) must treat every v3.2
  rule as a warning; add a test that a migrated brain's beat cannot fail on
  one.
- `src/harness/run-core.ts`: declared reads and the deprecated list skip
  absorbed notes (deprecated with a successor) and read the successor.
- `src/okf/migrate.ts`: the 3.2 step (backfill as-of dates marked inferred,
  backfill edge as-of, set the marker). Dry run by default, like
  `iso-dates`.
- `src/okf/upgrade-check.ts`: treat the v3.2 keys as non-content in
  `substance()`, so migration voids nothing.
- `src/cli.ts`: `okf lineage --json`, `--flagged`, `--strict`.
- `src/init/scaffold.ts`: new brains come out dated and marked 3.2; init
  output must pass the new checks (invariant 5).
- Tests: extend `okf-lineage`, `okf-v03`, `upgrade-check`, `declared-reads`,
  `init`, and add a migrate test. Update the test at
  `test/okf-lineage.test.ts:60-68` that asserts the old quiet rule.
- Check: run `okf migrate` (dry run, then write) on **scratch copies** of
  the operator's real brains (paths in `local-only/`), then `validate` and
  `okf upgrade-check`: no new errors, no lost verification.

## WP2: `okf dream plan` and `okf dream check` (spec section 2, code half)

- A new module (`src/okf/dream.ts`, with any shared logic in a `*-core.ts`).
- `okf dream plan [--json]`: candidates, exclusions, undated sources,
  flagged claims, markings, sizes; a baseline outside the bundle for brains
  without git (reuse the `upgrade-check --baseline` mechanism).
- `okf dream check [--baseline <file>]`: every rule in the spec; reuse
  upgrade-check gates U4 to U11 where they fit; non-zero exit on failure.
- Schema: `x-animamesh-superseded-by` (list), `x-animamesh-retired-reason`;
  lineage and reads treat them like `superseded_by`.
- Tests: one passing dream and one failing case per rule (deleted note,
  missing successor, dropped marking, lost history entry, copied
  `generated.at`, missing log entry, undeclared absorption).

## WP3: the dream skill and its evals (spec section 2, agent half)

Use skill-creator (`~/.claude/skills/skill-creator/SKILL.md`). Design and
bar: [05-dream-skill-and-evals.md](05-dream-skill-and-evals.md).

- `templates/skills/dream/`: SKILL.md, references, node scripts, and
  `evals/evals.json` plus fixtures (all fictional).
- `export-local` (`src/local/agents.ts`, `agents-core.ts`) installs engine
  skills into a brain (`.claude/skills/<name>/`, plus the `.agents/skills`
  link), replacing its own earlier copy and leaving the brain's own skills
  alone. Test it in `local-agents.test.ts`.
- A node grader for the deterministic assertions (runs `okf dream check`,
  counts files and words, diffs dates and markings).
- Run skill-creator's loop: with-skill against the baseline, grader
  subagent, `aggregate_benchmark.py`; iterate until the bar is met. Keep
  the workspace (`templates/skills/dream-workspace/`) gitignored; copy the
  final benchmark summary into `06-dream-eval-results.md` here.
- This package touches different files from WP4 and WP5, so it can run
  alongside them once WP2 has landed.

## WP4: claims and multiplayer (spec section 3)

- Coverage checks (unresolved footnote, uncited source, split candidate),
  scoped to claims files, outward types (config list) and files that
  already use footnotes.
- Derived tiers with weakest-tier propagation; `x-animamesh-premises`;
  `x-animamesh-confirmed`; `okf lineage --claims <path>`.
- Actor check: `identity.members[].aliases`, `identity.agents` patterns,
  engine actors always allowed; `animamesh/actor-member` warning
  (`src/brains/core.ts`, the config types, conformance).
- `okf credit <path>` (no git).
- Reword `docs/okf-v0.3.md:245-251`.
- Tests for each rule, including that unfootnoted prose files are not
  flagged.

## WP5: OpenTelemetry files (spec section 4)

- First check the current OpenTelemetry GenAI semantic conventions (span
  and attribute names) with Context7 or the spec site, and check Claude
  Code's hook input fields (session id) with the claude-code-guide agent.
  Record what you found in 02-decisions.md.
- OTLP JSON built by hand (no SDK, no new dependency), in a `*-core.ts`
  module. Config `telemetry: { traces: "files" }`, off when absent.
- (a) `run` and the local `heartbeat` write the run's spans, built from the
  ledger, to `traces/` next to the ledger.
- (b) The edit hook (`src/okf/edit-hook.ts`, `src/okf-hook.ts`) appends a
  tool-call span per Edit or Write when telemetry is on: session id, tool,
  file, time, never content. It must stay fast and never block an edit on
  a telemetry failure.
- `okf trace <id>`; `okf lineage` shows the sessions and runs that wrote a
  concept.
- Tests: off writes nothing; on writes valid OTLP JSON; the hook never
  fails an edit because of telemetry; local mode still makes no network
  call.

## WP6: sample brain, docs and the tag

- Sample brain (`docs/sample-brain/`): members with aliases, dated sources,
  a fact changed in place with a flagged claim, a workspace and its dreamed
  page, an output with all three tiers, a trace example. All fictional.
- `test/sample-brain.test.ts`: loads the sample and asserts the examples
  hold (validate clean, plain `okf` profile clean, the flag fires, the
  dream check passes, the tiers and credit come out as documented).
- Docs: CHANGELOG `v3.2.x` section with the upgrade procedure, README
  status, `docs/lineage.md`, `docs/okf-v0.3.md`, `docs/memory-layout.md`,
  new `docs/dreaming.md`, the `brain-setup` skill, and a generic
  `docs/upgrading-to-v3.2.md` (pin bump, `okf migrate`, `export-local`,
  Worker redeploy, first dream).
- `package.json` version 3.2.0, `pnpm verify` green, then tag `v3.2.0` and
  push the tag.

## WP7: rollout and the first dream

Private steps and paths: `local-only/2026-12-12-v3-2-rollout-private.md`.

1. Personal brain: pin bump to v3.2.0, `okf migrate` (scratch copy first),
   `validate`, `export-local` (installs the dream skill), `okf hook install`
   if needed, Worker redeploy recorded in the operator's Cloudflare
   history, then the first backlog dream (marked notes excluded),
   `okf dream check`, commit, push, and a before and after report.
2. Company brain: `okf migrate` dry run on a scratch copy only. Its real
   upgrade waits until after the talk.
3. Company-laptop brain: written steps only (no access from this machine).

## If something blocks

- A rule that would flood real brains with warnings: narrow its scope and
  record the change in 02-decisions.md. Never "fix" old files in bulk to
  silence a new rule.
- The eval bar not met after three iterations: record the gap in
  `06-dream-eval-results.md`, keep iterating, and say so in the report.
  Never lower the bar silently.
- A Worker deploy problem: roll back with the recorded version id, record
  it, and finish everything else.
- Anything that would need the operator's credentials, a permission prompt
  or a decision the docs do not cover: stop that step, finish the rest,
  and list it in the final report.
