---
type: goal
title: "The v3.2.0 goal"
date: 2026-12-12
relates-to: [DEFINITION-OF-DONE.md, 02-decisions.md, 04-build-plan.md, README.md]
author: claude-code (Opus 5.5), operator-directed
status: ready to run; revised 2026-12-12 with the review fixes (02-decisions.md, R1 to R39)
---

# The v3.2.0 goal

## The goal to set

Paste this after `/goal` in a session started in the engine checkout:

> Build AnimaMesh v3.2.0 "traceable memory" exactly as planned in
> ai-docs/2026-12-12-v3-2-traceable-memory/: the engine code, the skills
> that export-local installs into every brain wherever it runs, the sample
> brain, the docs (new ones, and existing ones updated as each package
> lands), the rollout with the first dream, and the story film. Read
> GOAL.md there first and follow it. Done when every box in
> DEFINITION-OF-DONE.md is met with evidence or listed in 07-outcome.md as
> blocked, with the reason and what the operator must do (the v3.2.0 tag
> included), and 07-outcome.md reports the result.

**Target:** tag v3.2.0 before 2026-12-28. The demo is 2027-01-04, live, on
the operator's personal brain.

## What ships, together

The release is code, skills, the sample brain, docs and a film, shipped as
one piece. The operator, 2026-12-12: "The idea here is that, right, each
brain, even if they run it locally or wherever, will use the skills."

- **Engine code** (WP1 to WP5): dated facts and dream-safe lineage,
  `okf dream plan` and `okf dream check`, claims and multiplayer,
  OpenTelemetry files. What to build is in the spec; the work items are in
  the build plan.
- **Skills for every brain** (WP3): engine skills live in
  `templates/skills/<name>/`, and `export-local` installs them into each
  brain's `.claude/skills/` with a stamp file. `init` runs `export-local`,
  so new brains get them too. The skill must also work where its scripts
  cannot run, such as a brain on a locked-down laptop (02, R18).
- **The sample brain** (WP6): `docs/sample-brain/` grows to show every
  v3.2 feature, and `test/sample-brain.test.ts` asserts each one (02, R30).
- **Docs** (every package, then WP6): each package updates the docs its
  change touches in the same commit; WP6 writes the new docs and does the
  full pass (02, R29).
- **The tag** (WP6): v3.2.0 waits for WP1 to WP5 and for the evals to have
  run (02, R4).
- **Rollout and the first real dream** (WP7): after the tag (02, R28).
- **The story film** (WP8): one premium motion graphic that tells the
  upgrade story. It depends only on WP6, may run before or after WP7, and
  never gates the tag (02, R31).

## The baseline

What green looked like before the build (02, R38):

- `pnpm verify` was green at `ebaa397` in about 14 s: 641 tests, plus 59
  Worker tests and 14 web tests (Node 20.19.5, pnpm 10.29.1). The planning
  commits after it (`f8e19e7` and the review fixes) change only docs.
- `validate` on `docs/sample-brain` was clean, 0 errors and 0 warnings,
  under both the `animamesh` and the plain `okf` profile.
- "No new errors" in any acceptance also means no new warnings, except the
  rules 02-decisions.md names as new v3.2 warnings.

## Starting in a fresh context

This folder is the whole memory of the planning session. Nothing important
exists only in a chat. Read in this order:

1. **This file.**
2. [INTENT.md](INTENT.md): what the operator wants and why.
3. [README.md](README.md): the progress table. It says where the build
   stands; start at the first work package not marked done.
4. [01-upgrade-spec.md](01-upgrade-spec.md): what to build.
5. [02-decisions.md](02-decisions.md): every answer, default and
   correction; the review fixes R1 to R39, which win wherever another doc
   or a reviewer's text differs; and the changes made during the build.
6. [04-build-plan.md](04-build-plan.md): the work packages WP1 to WP8, in
   order, with files and tests. WP8 is the story film.
7. [05-dream-skill-and-evals.md](05-dream-skill-and-evals.md): the skill,
   the fixtures and the eval bar.
8. [DEFINITION-OF-DONE.md](DEFINITION-OF-DONE.md): the finish line.
9. [03-current-state.md](03-current-state.md): file:line facts about
   v3.1.0. Read the section for the package you are on, not all of it.
   Where it disagrees with an R item in 02, the R item wins.
10. `local-only/2026-12-12-v3-2-rollout-private.md` (gitignored, at the
    engine root): real brain paths, deploy steps, the HyperFrames workspace
    and private talk notes. Read it at the WP1 scratch-copy check, at WP7
    and at WP8.

[00-original-proposal.md](00-original-proposal.md) and the two prompt logs are
background; the spec supersedes the proposal. The raw review findings are
in `local-only/2026-12-12-v3-2-ai-docs-review-findings.txt`, with numbers
measured on real brains. The R items are the authority: open that file
only when an R item is unclear, and never copy from it into a tracked file.

## Resuming after a compaction

1. Read the README progress table and `git log --oneline -15`.
2. Read the "Changes during the build" list in 02-decisions.md, and the
   review fixes (R1 to R39) if this context has not read them.
3. Run `pnpm verify` to see where the tree stands.
4. Continue the first unfinished work package. Two exceptions: WP3 may
   show "evals running" while WP4 and WP5 go on (02, R32), and WP8 may
   start once WP6 is done (its commit waits for the WP7 redeploy).

## Working rules (the short form; the build plan has the rest)

- **Hold the engine checkout at the tag.** From the v3.2.0 tag until WP7's
  Worker redeploy is done, commit nothing in the engine checkout: hold DoD
  ticks and README rows in the session scratchpad and commit them right
  after the redeploy. WP8's commit also waits for the redeploy (04, WP6
  and WP7; 02, R3). The Worker builds from this working tree.

- Main branch, main checkout, no branches or worktrees. Stage exact paths;
  never `git add -A`. Pull with rebase if the remote moved; never
  force-push.
- **Keep `main` safe for unmarked brains at every commit.** A brain whose
  edit hook was installed from this checkout runs this working tree
  (`src/okf-hook.ts`), not a tag, and the hook exits 2 on any finding,
  warnings included. So every commit on `main` reaches those brains at
  once. In a brain without the 3.2 marker
  (`x-animamesh-okf-profile: "3.2"` on the root index), the edit hook
  drops every v3.2 rule's findings; every rule that lands before the tag
  leaves an unmarked brain's hook output unchanged from v3.1.0, with a
  test. The heartbeat Worker also builds from this working tree, so
  deploy it only from a clean checkout at the tag (02, R3).
- Public repo: scan every diff for instance names, people, emails and
  secrets before committing. Everything in fixtures and examples is
  fictional. Write "the operator's personal brain", "the company brain"
  and "a brain on a locked-down laptop"; no real brain names, employer,
  home paths or numbers measured on real brains. Private details stay in
  `local-only/`.
- No em dashes or other unicode dashes in anything written. Plain words.
- `pnpm verify` green before every commit. Commit and push at the end of
  each piece of work, with the README progress row updated in the same
  commit. A package that is part done shows "in progress: <done>; next:
  <part>". The "Last commit" cell holds the newest hash that exists when
  you write the row, since a commit cannot hold its own hash (02, R37,
  R38).
- Docs move with the code: each package updates the docs its change
  touches in the same commit (WP1 fixes the contradicted lines in
  `docs/okf-v0.3.md` and `docs/lineage.md` at once). WP6 is the full pass
  (02, R29).
- The operator has capacity and wants the advisor tool used freely: at the
  start and end of each work package, when stuck, and before declaring
  done. For broad reads, reviews and adversarial checks, use the Workflow
  tool when the session has Ultracode on, otherwise subagents. Run
  `/code-review` before the tag. Keep code writing in the main thread so
  writers never collide; WP3's eval runs may go to subagents (02, R32,
  R38).
- Keep the context lean: send big reads to subagents and write what they
  find into this folder, not just into the chat.
- Never read the beat token or any brain's env file (`.env*`,
  `.dev.vars`). After the Worker redeploy, check health; the beat evidence
  is the next scheduled beat in the ledger, or a beat the operator fires.
  Neither is a credentials stop (02, R35).
- Any departure from the spec goes into "Changes during the build" in
  02-decisions.md, newest first, with the date and its reason.

## The story film (WP8)

The operator asked for "premium motion graphics... tell this upgrade in one
good solid motion graphics that's not super long". The build plan's WP8
has the full list; the short form (02, R31):

- One silent motion graphic of about 45 to 75 seconds, for live narration,
  1920 x 1080 at 30 fps, rendered locally with HyperFrames (no cloud
  render, no paid voices or clips). It must clearly beat the v3.0.4
  lineage film (`docs/lineage-trace.gif`) and the animated HTML explainers
  made during planning.
- Every word and number on screen comes from the sample brain or real CLI
  output of the built engine.
- The HyperFrames skills load only in the operator's HyperFrames workspace
  and need its `hyperframes` launcher, not `npx`. Either read the skill
  files there directly and follow them, or run WP8 in a session started in
  that workspace. The path and its rules are in `local-only/`.
- The repo gets a short GIF cut (at most about 20 seconds and 5 MB, 960 px
  wide) and a still PNG in `docs/`, embedded in the README and
  `docs/dreaming.md`. The full master goes to the operator's video folder,
  outside the repo. It lands on `main` as a docs commit and rolls into the
  next v3.2.x tag; it never gates v3.2.0.

## What needs the operator

Nothing is expected to, beyond two notices. Two answers were taken as yes
with "the spec is good" (02-decisions.md, F1 and F2):

- **F1:** v3.2.0 redeploys the personal brain's heartbeat Worker.
- **F2:** the first real dream runs on the personal brain with marked
  notes excluded, passes `okf dream check`, is committed and pushed, and
  ends with a before and after report to the operator.

WP7 tells the operator before the Worker redeploy (F1) and before the
first dream (F2), and goes ahead unless they have said otherwise (02,
R36). The company brain gets the scratch-copy check only
(`okf migrate --to 3.2 --write` on a copy); its real brain is untouched
until after the talk. A brain on a locked-down laptop gets written upgrade steps.

Two gates are judgment calls, already decided (02, R4):

- The eval bar still unmet after three iterations: tag anyway and record
  the gap.
- The first real dream needs every deterministic assertion passing on
  every run and zero invented facts. If another judgment bar is short,
  tell the operator, record the gap and go ahead.

The defaults under "Needs the operator's eye" in 02-decisions.md are taken
as yes; build on them. Stop a step, finish the rest, and list it in
07-outcome.md as blocked, with the reason and what the operator must do,
if it would need the operator's credentials, a permission prompt, a
payment, or a decision these docs do not cover.

## Finishing

1. Every box in DEFINITION-OF-DONE.md is ticked in that file, with its
   evidence beside it (a commit, a command's output or a file), or left
   open and listed in 07-outcome.md as blocked (02, R4, R37).
2. Write `07-outcome.md`: what shipped; what did not and why; every
   blocked box with its reason and what the operator must do; the eval
   numbers; the first dream's result in plain words (its real before and
   after numbers go in the operator's report and `local-only/`); links to
   the film; and the follow-ups (the v3.2.x patch list from the spec).
3. Mark every README row done, or blocked with a pointer to the outcome,
   then commit and push.
4. Call the advisor one last time, then report to the operator in plain
   words, with links to the outcome file, the tag and the film.
