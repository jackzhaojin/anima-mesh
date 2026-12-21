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
From local1 on, runs ran on the operator's laptop, after the merge to
`main`, on the same key.

Times are UTC.

| Run | Started | Checks | Judge | Spend | What it showed |
|---|---|---|---|---|---|
| scripted0 | 2026-12-20T21:11Z | 18/18 | - | $0 | the plumbing, before any change |
| try1 | 2026-12-20T21:12Z | (cut off) | - | ~$1 | stopped at 10 min by the session's shell limit, mid answer phase. Nora's claims file was refused: "it has no front matter with a type" |
| try2 | 2026-12-20T21:23Z | 13/15 shown | 0 (no proposal) | $1.44 | Priya would not contribute her claims: she read "another member reviews before anyone signs" as "review before contributing" |
| try3 | 2026-12-20T21:33Z | - | 0 (no proposal) | $1.56 | Tomas's agent, asked to revise, wrote `[RESTORE FROM EARLIER DRAFT]`: it could not see its own draft. Nora refused to sign over a seed record that claimed a season after its own date |
| try4 | 2026-12-20T21:43Z | - | 0 (no proposal) | ~$2 | everyone contributed; people refused to sign files the harness had cut at 14,000 characters, and an agent reply cut mid-word ("my own co...") |
| try5 | 2026-12-20T21:57Z | 13/18 | 0 (no proposal) | $2.24 | every claims file, review and answer landed; `rewrites_kept` failed on reworded claims; Priya would not sign until checks no record could hold were made |
| try6 | 2026-12-20T22:20Z | (stopped) | - | <$1 | stopped by hand: v3.2.5's guard refuses replacing a draft over 12,000 characters, which every revision of a 13,000-character claims file would hit |
| try7 | 2026-12-20T22:24Z | 13/18 | 0 (no proposal) | $2.91 | all three claims files signed for the first time; the editor drafted the proposal at `pursuits/...` and the harness never offered it to Priya; "commission" reached the team brain in an ask source that quoted Priya |
| try8 | 2026-12-20T22:45Z | 14/18 | 0 (no proposal) | $2.68 | Priya held the proposal draft back over its open gaps; the editor's report quoted Priya's ask naming her commission |
| try9 | 2026-12-20T22:45Z | 13/18 | 0 (no proposal) | $2.27 | the editor lost the claims files after its first round; Tomas's agent said it drafted a review it never wrote; gaps written as claims G1, G2 |
| try10 | 2026-12-20T23:05Z | 16/18 | 0 (no proposal) | $2.78 | everything up to the proposal passed; Priya would not contribute a proposal with no price ("not ready for the team brain") |
| try12 | 2026-12-20T23:22Z | 17/18 | 5 | $2.45 | **first proposal in the team brain.** Only miss: Priya held the send herself, so the gate was never pressed |
| try13 | 2026-12-20T23:22Z | (stopped) | - | - | still in the sign phase when the next fix landed; stopped |
| try14 | 2026-12-20T23:22Z | 17/18 | **7** | $2.32 | proposal judged 7/10; same send miss. Filmed: `progress.mp4`, `proposal.mp4`, `side-by-side.mp4` |
| try15 | 2026-12-20T23:39Z | **18/18** | 6 | $3.41 | every check passes; judge: 4.8 (named leads) answered with an internal note |
| try16 | 2026-12-20T23:39Z | 15/18 | 5 | $4.19 | a revision after signing left a file unsigned; the price left as "[amount to be entered]" |
| try17 | 2026-12-20T23:39Z | **18/18** | 5 | $2.83 | every check passes; judge: no named leads (4.8), no committed date |
| try11 | 2026-12-20T23:05Z | 14/18 | 0 (no proposal) | $1.99 | Tomas never contributed; Priya held the proposal over a sign-off note the harness had cut at 600 characters |
| local1 | 2026-12-21T00:46Z | **18/18** | 5 | $2.55 | every check passes, 12 min 51 s. Judge: no total price, no live date, no named lead (4.3, 4.4, 4.8), and "Gap:" notes in the buyer's text. Filmed at 5 minutes |
| local2 | 2026-12-21T00:46Z | 17/18 | 5 | $2.78 | Priya had her file fixed and signed it the same morning; her agent had dated the fix 13:40, after her 10:00 signature, so the signature did not count. Judge: as local1 |
| local3 | 2026-12-21T01:19Z | **18/18** | 6 | $3.23 | after fix 20, 14 min 47 s. Priya again had her file fixed in the sign phase and signed the same morning: the gate dated the fix 11:00, she signed at 11:10, and it counts. Judge: internal notes in the buyer's text, 4.8 unanswered, the 30 weeks missed by six |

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

11. **Harness: a revision is written over the draft it was handed**
    (try6). The harness sets the old draft aside (`.prev-N`) before an
    ask that carries the whole file; the assistants keep a claims file or
    review under 12,000 characters.
12. **Harness: the editor's drafts** (try7). Accepted at `pursuits/...`
    as well as `team/pursuits/...`; the assemble ask carries the three
    claims files whole. The contribution gate refuses a claims file that
    fails the shape rules (K1-K3), with the reasons.
13. **Agents and people: private records stay unnamed** (try7, try8).
    No team draft names a private record, even to say it was left out;
    the `ask` source is in neutral words; no person mentions a private
    record in an ask, since the editor's report keeps the ask.
14. **Harness: every round keeps what the work rests on** (try9). The
    claims went with the editor's first round only; now with every round,
    plus the agent's last draft. Report file names no longer collide (the
    engine names a report by the run id's first 8 characters).
15. **Engine: an unreadable draft block is reported** (try9).
    `unreadableDraftBlocks` adds it to the reply's "Not written" line.
    Assistants: gaps go under `## Not claimed` with no ids; never say a
    draft exists unless its block is in the answer. `rewrites_kept`
    reports K5 (a footnote taken off a claim) with K7 and K8.
16. **People: a proposal draft is not a send; Priya sets the price**
    (try10). The assemble situation and the contribute action say a
    proposal draft is for the team to read; Priya's card says the price
    and the date are hers to set, as her own word, since no record sets
    them.
17. **Harness: sign notes kept whole** (try11). They were cut at 200,
    then 600 characters, and people read the cut as a broken file.

18. **Check and judge: the send, and the claim ids** (try12, try14).
    Priya holding a proposal that is not ready is sound, so the gate is
    now tested after her decision by a scripted press of send, as the
    edge cases are, and her hold is reported. The judge is told the
    `(Q1)` ids are the draft's traceability markers on purpose; the
    editor writes to the buyer in one voice and keeps notes to the team
    in its reply.

19. **Demo screen: every bubble shows, and a replay ends on the checks**
    (local replays, and the film of try14). A lane compared its own
    string with `innerHTML`, which the browser spells its own way, so an
    ask or a reply with an apostrophe or a quote was written again on
    every tick and never finished appearing: a real run's lanes were
    empty. The checks grid was rewritten the same way and sat below the
    lanes; it is drawn once and scrolled into view. A fitted replay shows
    its real time left; "fit 5 min" added; the feed says the editor
    drafted the proposal (its drafts carry no `team/`). Run folders
    start with an ISO date with dashes.
20. **Harness: the gate, not the agent, dates a text that comes in**
    (local2; try16's unsigned file fits the same cause, which its run
    folder would confirm). An agent is told the day and not the hour, so
    the `generated.at` it writes is a guess, in local2 13:40 on a draft
    made at 09:20. The engine counts no signature older than the text,
    so an owner who had a file fixed and signed it the same morning was
    left unsigned by the agent's guess, not by anything they did. A
    guess the other way is worse: a revision keeps its old `verified`
    entries, so a time written before the signature would let that
    signature stand over the revised text, and `signed_by_owner` would
    pass. The contribution gate now sets `generated.at` to its own clock
    on every draft it accepts (`datedByNow`). Tests, both failing
    before: `test/mesh-harness.test.ts`. local3 then took the same path
    as local2 with real models and passed. Engine candidate: a run's prompt says "Today is" and
    never the time, while agents are asked to stamp `generated.at`, and
    nothing in the engine sets it for them; a deployed brain has the
    same guess on every draft.

Merged `main` (v3.2.5) into the branch after try5; `pnpm verify` green
except one storage test that cannot fail a read as root (the cloud
container runs as root; unrelated to this work).
