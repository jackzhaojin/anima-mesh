---
type: plan-index
title: "v3.2.0 traceable memory: planning docs and progress"
date: 2026-12-12
relates-to: [../../CHANGELOG.md, ../../docs/lineage.md, ../../docs/okf-v0.3.md]
author: claude-code (Opus 5.5), operator-directed
status: planned 2026-12-12; revised the same day with the review fixes (02-decisions.md, R1 to R39); built and tagged v3.2.0 on 2026-12-13 (07-outcome.md)
---

# v3.2.0: traceable memory

Dreaming that keeps lineage, dated facts that can change, claims you can
trace to whoever contributed them, and optional OpenTelemetry traces. An
agreed minor release, planned on 2026-12-12 for a live demo at AI
Tinkerers Columbus on 2027-01-04; the tag is due before 2026-12-28. The
release ships together: the engine code, the skills that every brain
installs wherever it runs, the sample brain, new and updated docs, and a
short story film. Start with [GOAL.md](GOAL.md).

## The docs

| Doc | What it holds |
|---|---|
| [GOAL.md](GOAL.md) | The goal to set, what ships, the baseline, the read order for a fresh context, how to resume, the working rules, what needs the operator |
| [INTENT.md](INTENT.md) | What the operator wants and why, in their words |
| [DEFINITION-OF-DONE.md](DEFINITION-OF-DONE.md) | The finish line, as a checklist; boxes are ticked there, with evidence |
| [00-original-proposal.md](00-original-proposal.md) | The feature-set proposal the planning started from (superseded by the spec) |
| [01-upgrade-spec.md](01-upgrade-spec.md) | What to build: keys, commands, checks, acceptance |
| [02-decisions.md](02-decisions.md) | The 12 questions and answers, the defaults, the corrections, the review fixes R1 to R39 (they win where any doc differs), and changes during the build |
| [03-current-state.md](03-current-state.md) | The v3.1.0 code map, with file:line references |
| [04-build-plan.md](04-build-plan.md) | Eight work packages, in order, with files and tests; WP8, the story film, never gates the tag |
| [05-dream-skill-and-evals.md](05-dream-skill-and-evals.md) | The dream skill, its fixtures and the eval bar |
| [prompt-log-2026-12-12-0-proposal-grilling-and-spec.md](prompt-log-2026-12-12-0-proposal-grilling-and-spec.md) | The planning session, prompt by prompt |
| [prompt-log-2026-12-12-1-review-fixes-docs-and-film.md](prompt-log-2026-12-12-1-review-fixes-docs-and-film.md) | The review fixes, the docs and film asks, and the fix forward |
| [06-dream-eval-results.md](06-dream-eval-results.md) | The eval benchmark: four iterations, the baseline, the bar and the graders' follow-ups |
| [07-outcome.md](07-outcome.md) | What shipped, what did not, every blocked box with its reason and what the operator must do, the eval numbers, the first dream, the film, the follow-ups |

Private rollout details (real brain paths, deploy steps, the HyperFrames
workspace and private talk notes) are in
`local-only/2026-12-12-v3-2-rollout-private.md` at the engine root, which
git ignores.

## Progress

Update the row in the same commit as the work. A package that is part done
shows "in progress: <done>; next: <part>"; WP3 shows "evals running" until
the eval bar is met or the gap is recorded (02, R32). "Last commit" holds
the newest hash that exists when the row is written, since a commit cannot
hold its own hash (02, R37).

| WP | What | State | Last commit |
|---|---|---|---|
| 0 | Planning docs and review fixes | done 2026-12-12 | `ce42256` |
| 1 | Dated facts and dream-safe lineage | done 2026-12-12 (scratch-copy check passed; reruns in WP6) | `fb6ca9d` |
| 2 | `okf dream plan` and `okf dream check` | done 2026-12-12 | `6e45ba2` |
| 3 | Dream skill, skill install and evals | done 2026-12-13 (four eval iterations; the bar is met except needle recall against the baseline, a tie at 12 of 12, recorded in 06) | `dc8fbbf` |
| 4 | Claims and multiplayer | done 2026-12-12 | `edb962c` |
| 5 | OpenTelemetry files | done 2026-12-12 (`docs/telemetry.md` finished in WP6) | `edb962c` |
| 6 | Sample brain, docs, tag v3.2.0 | done 2026-12-13 (tagged v3.2.0 here, on the fix-forward after the release commit `cf37fae`) | `12355f0` |
| 7 | Rollout and the first dream | done 2026-12-13 (personal brain on v3.2.0, Worker redeployed from the tag, first dream committed, the first beat on v3.2.0 ran clean at 08:01 ET) | `120128f` |
| 8 | The story film (premium motion graphic) | done 2026-12-13 (GIF and still in `docs/`; master in the operator's video folder) | `bb2be7d` |
