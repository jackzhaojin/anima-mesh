---
type: goal
title: "The v3.2.0 goal"
date: 2026-12-12
relates-to: [DEFINITION-OF-DONE.md, 04-build-plan.md, README.md]
author: claude-code (Opus 5.5), operator-directed
status: ready to run
---

# The v3.2.0 goal

## The goal to set

Paste this after `/goal` in a session started in the engine checkout:

> Build AnimaMesh v3.2.0 "traceable memory" exactly as planned in
> ai-docs/2026-12-12-v3-2-traceable-memory/. Read GOAL.md there first and
> follow it. Done when every box in DEFINITION-OF-DONE.md is met with
> evidence, v3.2.0 is tagged and pushed, the personal brain runs it with
> its first dream committed, and 07-outcome.md reports the result.

## Starting in a fresh context

This folder is the whole memory of the planning session. Nothing important
exists only in a chat. Read in this order:

1. **This file.**
2. [INTENT.md](INTENT.md): what the operator wants and why.
3. [README.md](README.md): the progress table. It says where the build
   stands; start at the first work package not marked done.
4. [01-upgrade-spec.md](01-upgrade-spec.md): what to build.
5. [02-decisions.md](02-decisions.md): every answer, default and
   correction, and the changes made during the build.
6. [04-build-plan.md](04-build-plan.md): the work packages, in order, with
   files and tests.
7. [05-dream-skill-and-evals.md](05-dream-skill-and-evals.md): the skill,
   the fixtures and the eval bar.
8. [DEFINITION-OF-DONE.md](DEFINITION-OF-DONE.md): the finish line.
9. [03-current-state.md](03-current-state.md): file:line facts about
   v3.1.0. Read the section for the package you are on, not all of it.
10. `local-only/2026-12-12-v3-2-rollout-private.md` (gitignored, at the
    engine root): real brain paths, deploy steps and talk logistics. Read it
    at the WP1 scratch-copy check and at WP7.

[00-original-proposal.md](00-original-proposal.md) and the prompt log are
background; the spec supersedes the proposal.

## Resuming after a compaction

1. Read the README progress table and `git log --oneline -15`.
2. Read the "Changes during the build" list in 02-decisions.md.
3. Run `pnpm verify` to see where the tree stands.
4. Continue the first unfinished work package.

## Working rules (the short form; the build plan has the rest)

- Main branch, main checkout, no branches or worktrees. Stage exact paths;
  never `git add -A`. Pull with rebase if the remote moved; never
  force-push.
- Public repo: scan every diff for instance names, people, emails and
  secrets before committing. Everything in fixtures and examples is
  fictional. Private details stay in `local-only/`.
- No em dashes or other unicode dashes in anything written. Plain words.
- `pnpm verify` green before every commit. Commit and push at the end of
  each piece of work, with the README progress row updated in the same
  commit.
- The operator has capacity and wants the advisor (Fable) used freely: at
  the start and end of each work package, when stuck, and before declaring
  done. Use workflows for broad reads, reviews and adversarial checks
  (Ultracode); keep code writing in the main thread so writers never
  collide.
- Keep the context lean: send big reads to subagents and write what they
  find into this folder, not just into the chat.
- Any departure from the spec goes into 02-decisions.md with its reason.

## What needs the operator

Nothing is expected to. Two answers were taken as yes with "the spec is
good" (02-decisions.md, F1 and F2):

- **F1:** v3.2.0 redeploys the personal brain's heartbeat Worker.
- **F2:** the first dream runs on the personal brain with marked notes
  excluded, and is committed and pushed after `okf dream check` passes.

Mention each when you reach it, and go ahead unless the operator has said
otherwise. Stop a step, finish the rest, and list it in the outcome if it
would need the operator's credentials, a permission prompt, a payment, or a
decision these docs do not cover.

## Finishing

1. Every box in DEFINITION-OF-DONE.md is ticked with its evidence.
2. Write `07-outcome.md`: what shipped, what did not and why, the eval
   numbers, the first dream's before and after numbers, and the follow-ups
   (the v3.2.x patch list from the spec).
3. Mark every row done in the README, commit and push.
4. Call the advisor one last time, then report to the operator in plain
   words, with links to the outcome file and the tag.
