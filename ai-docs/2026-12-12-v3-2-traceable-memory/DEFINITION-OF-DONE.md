---
type: definition-of-done
title: "v3.2.0 definition of done"
date: 2026-12-12
relates-to: [GOAL.md, 01-upgrade-spec.md, 04-build-plan.md, 05-dream-skill-and-evals.md]
author: claude-code (Opus 5.5), operator-directed
status: agreed checklist; tick items in README.md as they land
---

# v3.2.0 definition of done

The goal is done when every box below is true and the evidence for it is
written down (a command's output, a commit, a report). A box that cannot be
met is not ticked: say why in the final report.

## Code and tests

- [ ] `pnpm verify` is green (typecheck, tests, both Workers' typecheck and
      suites).
- [ ] `test/workers-imports.test.ts` still passes: nothing new reachable from
      the heartbeat Worker imports `node:*`.
- [ ] Every new rule has a behavioral test, including the failing case.
- [ ] `test/sample-brain.test.ts` exists, loads `docs/sample-brain`, and
      passes.
- [ ] The sample brain is clean under both the `animamesh` profile and the
      plain `okf` profile.
- [ ] `pnpm cli init` output passes every v3.2 check (invariant 5).

## Features (each with its acceptance from the spec)

- [ ] **Dated facts:** undated sources of truth warn (error only after
      migration, never in the cloud verifier); facts change in place with
      `x-animamesh-history`; "fact changed since cited" flags in
      `okf lineage` and `okf lineage --flagged`; `--json` works.
- [ ] **Dream-safe lineage:** edges into absorbed notes follow the
      successor; agent reads skip absorbed notes.
- [ ] **`okf dream plan` and `okf dream check`:** every rule in the spec,
      with one failing test per rule; works without git through the
      baseline.
- [ ] **Dream skill:** built with skill-creator in `templates/skills/dream/`
      (SKILL.md, references, node scripts, evals, fictional fixtures), and
      installed into a brain by `export-local`.
- [ ] **Dream evals:** the bar in 05-dream-skill-and-evals.md is met (every
      deterministic assertion on every run; needle recall at least 11 of 12;
      zero invented facts; citation support at least 95%; amplify at least
      3 of 4; split correct), and the with-skill runs beat the baseline.
      Results in `06-dream-eval-results.md`.
- [ ] **Claims:** the three one-file-one-lineage checks, scoped as
      specified; derived tiers with weakest-tier propagation;
      `okf lineage --claims`; `okf credit`.
- [ ] **Actor check:** member aliases, agent patterns, engine actors
      allowed; the edit hook warns on a non-member `human:` id.
- [ ] **OpenTelemetry:** off by default and writes nothing when off; when
      on, engine runs and edit-hook sessions write OTLP JSON span files;
      `okf trace` prints them; `okf lineage` shows the sessions that wrote
      a concept; no network call, no new dependency.
- [ ] **Migration:** `okf migrate` to 3.2 backfills dates (marked
      inferred), sets the marker and voids no verification.

## Real brains

- [ ] `okf migrate` dry runs on scratch copies of the operator's personal
      and company brains give no new errors and lose no verification
      (`okf upgrade-check`).
- [ ] The personal brain is on v3.2.0: pin bumped, migrated, skill
      installed, `validate` clean.
- [ ] The personal brain's heartbeat Worker is redeployed on v3.2.0, a
      manual beat succeeds, and the deploy is recorded in the operator's
      Cloudflare history with a rollback version id.
- [ ] The first backlog dream on the personal brain (marked notes excluded)
      passes `okf dream check`, is committed and pushed, and its before and
      after numbers are reported.
- [ ] Written upgrade steps exist for the company-laptop brain.

## Docs and release

- [ ] CHANGELOG has a `v3.2.x` section with the upgrade procedure; README
      status says v3.2.0.
- [ ] `docs/lineage.md`, `docs/okf-v0.3.md` (the "medium" section
      reworded), `docs/memory-layout.md`, new `docs/dreaming.md`, new
      `docs/upgrading-to-v3.2.md`, and the `brain-setup` skill are updated.
- [ ] `package.json` is 3.2.0; tag `v3.2.0` is pushed.
- [ ] No diff in the public repo names an instance, a person or a secret.
- [ ] No em dashes or other unicode dashes in anything written.
- [ ] `02-decisions.md` lists every departure from the spec.
- [ ] `README.md` in this folder shows every work package done, and a
      final outcome file (`07-outcome.md`) says what shipped, what did not,
      and the numbers.
