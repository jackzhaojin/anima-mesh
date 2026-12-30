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
`main`, on the same key. The default moved to `claude-sonnet-5-6` on
2026-12-28 (v3.3.2): every run below is on 5.5, and a run on 5.6 starts a
series of its own.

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

### 2026-12-22: the deck, and four runs with it

21. **Seed: what the hours cover** (deck-ai1). The build log gave 1,920
    hours and never said whether the redirect map, the launch and the
    engineers' meetings were in them. The people rightly would not price
    a job with lines missing, and the run ended with no proposal. The log
    now says they are in.
22. **Harness: the price's owner answers last, and knows the rule**
    (deck-ai1, deck-ai2). Priya answered her review before Tomas's
    estimate was settled, signed claims with no price, and only then
    found that neither the proposal nor the deck could say one. She now
    answers after the others and is told, whenever her claims are in
    front of her, that both take figures from signed claims only.
23. **Harness: a draft at the wrong path is named** (deck-ai1). The editor
    filed a good deck at `drafts/larkmoor-deck-draft.md`; Priya was told
    it "drafted nothing".
24. **Gate: what a page prints** (deck-ai2, and an independent review of
    the diff). Claim ids, dates in digits and overlong figures reached
    the page; the page printed "Met" beside requirements the answer said
    were not. The gate refuses the first three, and `status` is the
    author's to write. The review found figures the page prints and the
    gate never read (a section line, a signed page's title, a total the
    code adds up, `€80k`, `40-percent`, an unquoted `20,000`).
25. **Gate: sign-offs belong to people** (deck-ai2). Nora asked her agent
    to take her old `verified` entry out of a revision. The gate accepted
    that, and would have accepted one nobody gave. A file now enters with
    exactly the sign-offs the team brain holds for it.
26. **Check: `rewrites_kept` compared the wrong two versions** (all four
    runs). It held an answer to a review against the file as the refresh
    later left it, so any real run in which Nora revised failed. Each
    rewrite is now held to the one before it, and a refresh may move the
    date the claims cite the changed record at, and the file's own, and
    nothing else. Replayed on all four runs with fix 25 applied, three
    pass; deck-ai1 still fails, for two sources Priya's agent dropped.
27. **Harness: a refusal on the last round gets one more** (deck-ai3).
    Tomas's estimate was right and one footnote was missing; the fix
    named a source the file did not have, his rounds were spent, and
    his claims never entered. Everyone after him declined to invent.
28. **Gate: none is 0** (deck-ai4). A slide said "0 errors on launch day";
    the record says "none returned an error". The gate refused the deck
    twice over it. "None" or "zero" in a record now vouches for 0. The
    same draft, put through the corrected gate in a copy of the run,
    enters with no other change.

### 2026-12-26: a fifth run with the deck

deck-ai5, run folder `2026-12-26-030850-live-ai`, started
2026-12-26T03:08Z, the first run since fix 28: 19 of 20 checks, judge 6,
$5.39, 1,561 s. Nothing was changed because of it.

- **The deck went in.** The gate refused it once: the cover gave a date
  and named no claim. The editor rested it on Priya's Q1, whose records
  include the request, and 12 pages entered.
- **The one miss: `change_carried_through`.** Nora's record went from 23 to
  27. Her claims, her signature, the proposal and page 4, the only page
  that gives the count, all followed. Pages 2, 9 and 11 were flagged
  because they rest on Priya's claim Q3. Q3 cites Nora's claims file as it
  was on 2026-10-22, for the spring freeze and what the web team must do,
  and names no claim in it, so any change to that file flags Q3 and every
  page on it. None of the three pages shows the number that changed.
- **Open, for the operator:** is the check too broad when a source names a
  whole claims file, or should Priya have named the claims she used, or
  brought her source up to date? The check stays as it is, and the run
  stands as scored.
- **Judge, 6:** "a ledger of limits rather than a persuasive bid"; no named
  lead (4.8); the text says the work done in sequence takes more than 30
  weeks and offers no phasing.

### 2026-12-26: the request, read from its own side

29. **Nobody asked whether the request was answered.** Every claim said
    which part of it the claim serves, and nothing read that the other way
    round. Held against `rfp.md`, the scripted proposal that passed all 20
    checks answered 10 of 12 points: 4.1 and 4.7 were missing, each with a
    signed claim ready and not taken. Of the recorded runs with models,
    deck-ai3 had missed 4.2, and deck-ai4 had missed 4.7 and 4.8. New:
    `okf claims answers`, phase `request` before `send`, check
    `request_answered` (21 now), and the sample agents are told to read the
    request first and name its points by number.

request-ai1, run folder `2026-12-27-020628-request-ai1`, the first run with
the last check: 19 of 21 checks, $4.56, 1,249 s.

- **The last check found a real gap.** 11 of 12 points answered; 4.8, the
  people who will lead the work, had no claim. Offered to leave it out,
  Priya passed, and then held the send herself. `request_answered` fails
  the run, as it should: the proposal was not ready.
- **The other miss: `reviews_answered`.** Nora never answered the review of
  her claims. Nothing new, and not looked into.
- An independent review of the new command then found twelve ways it could
  be wrong, most of them a pass with a point still open (an output it could
  not read, a numbering style it did not know, a retired claim, a range
  written another way). All are fixed, and each input is a test. The same
  runs give the same answers after it.

### 2026-12-27: what the last two runs had in common

Read again: every decision to pass, refuse or hold in the recorded runs,
and every reason the judge gave. The people were mostly right, and the
harness had given them no way to do the right thing. No bar was lowered:
the judge, its prompt and what each check asks are as they were (36 is a
false alarm in one of them).

30. **A point no claim answers can get its claim** (request-ai1). The last
    check told Priya that 4.8 had no claim. She wrote back that naming the
    leads was something the team could back, and that she would get a claim
    drafted and signed; the harness offered her only "leave it out" or
    "leave it open". She can now have it made: her agent adds it to her
    claims file, she signs, and only then does the editor answer from it.
31. **Who leads was nobody's part** (every run with a judge). Three parts
    were handed out and 4.8 was in none of them. The scripted Priya had
    always named the leads, in her own word; the one played by a model had
    never been told she had decided it. It is in her part and on her card.
32. **An owner who drops a revision is asked again** (request-ai1). Nora
    read her agent's revision three times, did not like where one source
    led, and let it go. The review stayed unanswered, and nobody told her.
    She can now answer it in words or say the claims stand.
33. **The price is signed last** (request-ai1). Priya signed first, so her
    price said the estimate under it was "not yet reviewed or confirmed",
    which was true for one more hour and then stood in the proposal. She
    signs after the other two, as she already answered after them (fix 22),
    and everyone who signs sees how the other files stand.
34. **The editor was told two opposite things** (every proposal so far).
    One paragraph said to write "Nothing we may say answers 5.2 yet" into
    the draft, another that notes to the team never go in it. It did both,
    and the judge quoted the first in five runs. Open points go in the
    reply; Larkmoor is told what it means for Larkmoor.
35. **What stands on a claims file says which claims it took** (deck-ai5,
    and the question that run left open). The check was right and the
    source was vague: Q3 cited Nora's whole file, so any change there
    flagged it, and a change to the one claim it did use would have looked
    the same. The gate refuses such a source now, the agents are shown how
    to write it, and a page built on a claim that names its sources only in
    the front matter is still found.
36. **Check: a false alarm in `rewrites_kept`.** It held each revision to
    the outputs as they stand at the end, so a claim added later made every
    earlier version of its file fail K10. K10 is asked of the last version.
    Found by the test for 30, before any run met it.

v33-ai1, run folder `2026-12-27-212354-v33-ai1`, the first run after 30 to
36: 17 of 21 checks, **judge 7** (the first 7 since the deck was added),
$3.59, 1,038 s. All 12 points of the request answered and nobody left
without an answer to a review; the proposal names its leads. Its four
misses, and what they were:

37. **The fact that changed was one nobody had claimed.** Nora's claims
    did not use her record of open requests, so the change to it touched
    nothing, and two checks failed over a mesh that had done nothing
    wrong. The run now changes the first record on a short list that the
    claims do rest on (`src/fact.ts`).
38. **The gate and the check disagreed.** The deck cited Priya's own word
    as evidence; the gate took it and `deck_traceable` failed it when
    nobody could mend it any more. The gate refuses it now, with the
    reason, while the editor can still fix it.
39. **`rewrites_kept` failed a revision that took one more claim** from a
    file it already stood on. The entry's list grew and nothing was lost;
    that is allowed, and an entry that loses or changes anything still
    fails.

### 2026-12-27: the harness, reviewed by somebody who had not written it

An independent reviewer built runs that were wrong and still scored 21 of
21. None of the recorded runs had met the three worst of them. Each is
fixed and is now a test (`test/mesh-harness-guards.test.ts`):

40. **Two unusable answers signed a file.** The "safe default" was the
    first action offered, which for a signature was `sign` and for a send
    `send`. It is now always the one that changes nothing, and is recorded
    as nobody's decision.
41. **A file accepted beside a refused one was forgotten**, so a revision
    that dropped a claim could pass unseen, and its owner was told they
    had contributed nothing.
42. **Any file counted as a review**, and one member could rewrite
    another's claims file. A claims file is its owner's, from their own
    brain; a review has to be the review.
43. **Side doors into the team brain**: a path that climbs out of the
    bundle, `BRAIN://` or a space in front of it, and private words in a
    front matter field, an answer, a signature's note, a reason, a record
    or an ask to the team's editor.
44. **The spend cap could be switched off** by a model with no known price
    or a cap that is no number, and failed calls were not counted.
45. **Any web page open in the same browser could start a paid run.**
46. **Checks that stayed green with their case untried**: an edge case
    refused for some other reason, lineage printing nothing, a source with
    no role, a claim built on the one that changed and still giving the
    old value. And two false alarms: "commissioned" is not "commission",
    and "we closed 23 requests" is not the open count.

No check asks for less than it did, but for 39 and the two false alarms.

v33-ai2, run folder `2026-12-27-215818-v33-ai2`, the first run after 37 to
46: **21 of 21 checks, judge 6** (bar 7), $5.08, 1,409 s. The first run
with the deck to pass every check. The judge found two sentences stronger
than their claims, and a freeze and a launch date the text does not
reconcile. Priya held the send over a difference in the price table, which
is hers to do.

### 2026-12-27: a second reviewer, on the fixes themselves

A second reviewer, who had not written them either, was asked to break the
fixes, starting from the first one's scripts. What those built is now
refused or fails a check. There were new holes:

47. **A signed figure could still move after the signing.** The revision
    that added one claim, or brought one up to date, could change the
    price in another, and it was noted as "on purpose". After the signing,
    a claim nobody asked to touch keeps its figures and its footnotes.
48. **Nothing held the proposal's own figures to a claim**: "save 40
    percent" scored 21 of 21. The gate now holds a proposal to what it
    held a deck to. All seven recorded proposals pass it as they are.
49. **An old value hid behind any 27 or any 4** in the same sentence
    ("As of 27 October, 23 requests are open"), or in the front matter.
    The new value now has to be said of the same thing.
50. **A claims file handed in beside a review** replaced the old one and
    nobody compared the two. Every replacement is now a revision, whatever
    the work was for.
51. **More side doors**: `Client-Claims.md` over `client-claims.md` on a
    disk that does not tell cases apart, a private record's title and
    description, its words in a file name (which the refusal then wrote
    into the team's ledger), a record copied along with a draft, a path
    with `#` or `?` behind it, another member's review replaced.
52. **An empty `generated:` kept an old yes current** over new words.
53. **Two dead ends**: Priya was told of an update Nora had not made, and
    a reason refused for its private words was not asked for again.

The request reader behind `okf claims answers` was rewritten after this
review and read once more by a third reviewer who had not seen it. The worst
of what that found was new that day: `4.1.10`, a tenth sub-point, was
taken for a date. All 39 recorded runs that have a proposal give the same
answers with the reader as it was before any of this and as it is now.

Replayed through the new gate, 82 of the 96 drafts that the recorded
real-model runs contributed are accepted. The 14 refused are the ones that
were refused before 47 to 53 too (11 for fix 35, two decks in an older
format, one for 38), so none of these costs a run that was right.

v33-ai3, run folder `2026-12-27-224128-v33-ai3`, the first run after 47 to
53: 19 of 21 checks, **judge 7**, $4.24, 1,152 s. No contribution was
refused, the first run of that kind. Both misses were ours and not the
mesh's:

54. **Engine: `okf claims answers` said "no claim answers it" of claims
    that did.** Priya's claims named 4.4, 4.5, 4.8, 5.2 and 5.4 with no
    footnote after the number. That is allowed, unless another file she
    cites has numbered points too, and her revision cited the review of
    her claims, which lists Q1 to Q9. Nobody can mistake 4.4 for one of
    those: a number is in doubt now only when the other file has that same
    number. Read again with the fix, the files this run left behind answer
    12 of 12. (This let too much through, and was narrowed the same day:
    58.)
55. **People: the reason was printed and Priya never saw it.** She was told
    "no claim of ours answers it", asked for six claims she already had,
    and her agent rightly made none. What the check says about a point is
    now in what she reads.
56. **Check: a limit that was added failed `rewrites_kept`** ("the
    2026-10-28 export is not used here"). 47 is about a figure that was
    signed and is gone. One that only came in is noted, and its owner has
    signed the file again.

v33-ai4, run folder `2026-12-27-230244-v33-ai4`, the first run after 54 to
56: **21 of 21 checks, judge 6**, $5.79, 1,604 s. The last check worked as
it is meant to: it found point 4.3 open, Priya had the claim made, signed
it, and the proposal answered 12 of 12. The judge marked it down for one
thing above all, and it was right:

57. **A rule about drafts stopped the editor from writing.** The proposal
    still gave the old count, with its old date. The editor had listed the
    right two changes and would not write the file, because "a full
    replacement over 12,000 characters would be refused". That rule is
    about a draft a run was shown a part of; here the whole text was in the
    ask and there was no such draft. The engine's prompt and the harness's
    ask now both say so. Played again on this run's own files, with the
    same model and $0.12, the editor wrote the whole proposal, changed that
    one paragraph and nothing else, and the gate took it.

### 2026-12-27: the last look, at the fixes of the same day

A fourth reviewer got fifteen minutes, only the changes to the engine that
no reviewer had read, and two questions: does anything that failed before
pass now, and does a correct request that passed before fail now? Both
answers were yes. That was before the tag, on code whose tests were green.

58. **Engine: 54 had gone too far.** A number with no footnote was the
    request's whatever the sentence said, so "the answer to 4.2 is in
    Priya's claims" counted as answering 4.2. It counts now only in a plain
    list of numbers ("4.4, 4.7 and 5.4"). Two lots that number their asks
    alike in tables are two asks again. Lines that had been read right
    until that day are again ("Req. 4.1 and 4.2", "4.1 + 4.2"). Of 45
    recorded runs with a proposal, one reads differently than before any of
    this: v33-ai3, the one that was misread.
59. **Check: a request was held to its list and not to its words.** When the
    sample requests got a list of their points, a request with the text of
    4.7 cut out still listed 4.7, and an existing test caught that
    `request_answered` no longer minded. It compares the words now.

### 2026-12-30: the two runs on Sonnet 5.6 that failed one check

v332-s56 and v333-oauth each passed 20 of 21 checks and left point 4.3 (live
within 30 weeks) open. The first account of it, from what Priya said, was that
her choices did not fit. What she had signed told another story.

60. **A no was not allowed to be an answer.** Both proposals answered 4.3 from a
    signed claim, one of them with "it does not meet the 30 weeks asked". The
    agents' rule was to name a point "only when the claim would satisfy the
    person who asked it", so neither claim named it, and the check said "no
    claim answers it" to the person who had just signed one. Three changes. The
    rule, in the sample's agents and in the claims skill: a plain no, or a yes
    with conditions, answers a point, and saying that the point is still open
    does not. The engine: `okf claims answers` says when an output speaks of an
    open point from a claim that does not name it; no verdict changes. The
    harness: Priya is shown that claim, and can have it name the point and sign
    again; an answer from a file its owner has not signed does not count. Played from that step on copies of the brains, with real models: both
    pass, and on a third run's brains, where the claims on offer were only about
    the points, she had new ones made ([results](04-real-model-results.md)).

v334, run folder `2026-12-30-173349-v334`, the first run after 60: 16 of 21
checks, judge 4, and one cause for all five misses.

61. **An agent named its file anew, and a person's whole part was lost.** From
    the second round on, an agent is given its last draft whole and the old copy
    is moved aside, and it was not told that. It took the path for one that
    holds a draft too long to replace (57 again, one step further on), and wrote
    `qualifications-claims-q1.md`. Priya contributed it "as
    qualifications-claims.md", and it went in under the name it had. The agent is
    told now that the path is free, and the person when no draft in front of them
    has the name of the file the work is for.

### The reviews, in one place

Each was a Claude Code agent that had not written what it read. The first
column is the day; what they built to break it became tests.

| Day | Read | Worst thing found |
|---|---|---|
| 2026-12-22 | the deck and its gate | figures a page prints that the gate never read (24) |
| 2026-12-26 | the first `okf claims answers` | twelve ways to be wrong, most of them a pass with a point still open |
| 2026-12-27 | the engine, before the tag | request layouts whose points were dropped without a word |
| 2026-12-27 | the harness, before the tag | runs that were wrong and scored 21 of 21 (40 to 46) |
| 2026-12-27 | the fixes to both | a signed price that could change after the proposal was written (47 to 53) |
| 2026-12-27 | the request reader, rewritten | `4.1.10`, a tenth sub-point, read as a date: new that day |
| 2026-12-27 | the engine changes since | two of that day's fixes had made something worse (58) |
| 2026-12-28 | the two logins (v3.3.3) | the new billing check refused a brain whose login was right, and a credential with a line break was printed whole |
| 2026-12-30 | mail and the last check (v3.3.4) | a shortened link took the words after it in Chinese and Japanese, and let part of a card number through; a claim nobody signed answered a point |

Merged `main` (v3.2.5) into the branch after try5; `pnpm verify` green
except one storage test that cannot fail a read as root (the cloud
container runs as root; unrelated to this work).
