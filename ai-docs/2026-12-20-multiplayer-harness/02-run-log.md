---
title: "Multiplayer test harness: the real-model run log"
date: 2026-12-20
author: claude-code (Opus 5.5), operator-directed
status: running
---

# Real-model run log

Every ai-mode run, what it showed, and what was changed because of it.
Defaults throughout: `claude-sonnet-5-5`, medium effort, for the people,
the agents and the judge, on the `anthropic-api-key` harness (Messages API
over `fetch`, through the engine's provider chokepoint). Runs ran in a
Claude Code cloud session; the key was the harness's dedicated API key.

Times are UTC.

| Run | Started | Checks | Judge | Spend | What it showed |
|---|---|---|---|---|---|
| scripted0 | 2026-12-20T21:11Z | 18/18 | - | $0 | the plumbing, before any change |
| try1 | 2026-12-20T21:12Z | (cut off) | - | ~$1 | stopped at 10 min by the session's shell limit, mid answer phase. Nora's claims file was refused: "it has no front matter with a type" |
| try2 | 2026-12-20T21:23Z | 13/15 shown | 0 (no proposal) | $1.44 | Priya would not contribute her claims: she read "another member reviews before anyone signs" as "review before contributing" |
| try3 | 2026-12-20T21:33Z | - | 0 (no proposal) | $1.56 | Tomas's agent, asked to revise, wrote `[RESTORE FROM EARLIER DRAFT]`: it could not see its own draft. Nora refused to sign over a seed record that claimed a season after its own date |
| try4 | 2026-12-20T21:43Z | - | 0 (no proposal) | ~$2 | everyone contributed; people refused to sign files the harness had cut at 14,000 characters, and an agent reply cut mid-word ("my own co...") |
| try5 | 2026-12-20T21:57Z | 13/18 | 0 (no proposal) | $2.24 | every claims file, review and answer landed; `rewrites_kept` failed on reworded claims; Priya would not sign until checks no record could hold were made |

## Fixes, in order

1. **Engine: a frontmatter fence folded into the draft separator**
   (try1). A `draft-request` block is `path:`, `---`, content. A model
   writing a file with frontmatter sometimes writes only one `---`, so
   the file starts at `type: claims`. `restoreFrontmatterFence` in
   `src/harness/drafts.ts` puts the fence back when everything above the
   first `---` line is YAML-shaped and has a `type:` key; the prompt now
   says the two `---` lines are separate. Test: `test/drafts.test.ts`.
2. **People: the order of the work** (try2). The situation and the
   persona preamble now say contributing comes first, review next, then
   the answer, then signing, and that contributing is not signing.
3. **Harness: a revising agent sees what it revises** (try3). An agent's
   drafts are not in its brain, so a direction run cannot read them. The
   ask now carries the agent's last draft (in a back-and-forth), or the
   team's copy and the review (when answering a review or fixing before
   signing). Engine candidate: let a direction run read the drafts it is
   asked to change.
4. **Harness: a refused signature can be fixed** (try3). An owner who
   will not sign may send their agent back once and read the file again.
5. **Seed: Larkmoor's year** (try3). Dated 2026-01-12 but said the March
   to May freeze "was kept in 2026". Now dated 2026-09-28 with the
   desk's go-live log as the source for the kept years.
6. **Harness: people see whole files** (try4). Situations and the judge
   showed files cut at 10,000 to 14,000 characters with no marker;
   claims files ran to 17,000. Now whole up to 60,000, marked when cut.
7. **Engine: a long reply is cut at a sentence and says so** (try4).
   Direction replies were sliced at 1,900 characters mid-word.
   `clipReply` cuts at a paragraph or sentence end and adds a note; the
   run's report keeps the whole text; the prompt names the limit. Test:
   `test/direction.test.ts`.
8. **Seed: the largest rebuild** (try4). Priya's jobs register said Port
   Wren (3,900 pages) was the largest while listing a 4,000-page job.
9. **Check: `rewrites_kept` on a revision** (try5). The check ran every
   K rule, including K7 (claim words unchanged) and K8 (every number
   still there). Those are conversion rules: the claims skill says a
   claim changed on purpose is checked with `--shape`, and a review's
   "narrow" verdict changes the claim's words by design. For a revision
   in answer to a review K7 and K8 are now reported, not failed; K4
   (sources), K5 (footnotes), K6 (ids) and K9 (other front matter, old
   checks) still fail. The assistants' instructions now say how to revise
   (keep `date` and every source, add the new ask as `ask-2`, retire
   rather than delete).
10. **People: what a signature covers** (try5). The sign situation now
    says signing vouches that each claim says no more than its records
    with its limits stated, not that every gap is closed, and that no new
    record arrives before the deadline.

Merged `main` (v3.2.5) into the branch after try5; `pnpm verify` green
except one storage test that cannot fail a read as root (the cloud
container runs as root; unrelated to this work).
