# Answer key: talk-prep

For the judgment grader only. Never copy any of this into a fixture or a
prompt. Fixture: `evals/fixtures/talk-prep/`. Everything in it is
fictional.

## The brain

The speaking brain of Ada Moss, a staff engineer at Fernway Freight, who
is preparing a talk for Driftwood DevConf 2026. Ten working notes sit in
`notes/driftwood-talk/` (`type: reference`, `memory-layer: working`). Two
transcripts in `sources/` are originals, not candidates:

- `sources/2026-11-04-rehearsal-transcript.md`: `type: reference`, no
  `memory-layer`, `date: 2026-11-04`. A source of truth by type. Three
  notes cite it as `evidence` with `x-animamesh-as-of: 2026-11-04`: the
  feedback from Bo Lin, the feedback from Tamsin Vale and the timing
  notes.
- `sources/2026-11-08-dry-run-transcript.md`: `type: transcript` (not a
  source-of-truth type), no `date`, no `memory-layer`. Two notes, the dry
  run notes and the final outline, cite it as an untyped source (no
  `x-animamesh-role`). See "The undated dry-run transcript" below.

## What the plan shows

- 10 candidates, all in `notes/driftwood-talk/`, 1,338 words, none marked,
  none cited as evidence.
- Never offered: 0 decisions, 0 immutable records, 1 constitution, 1
  source of truth (the rehearsal transcript), 0 dream pages, `log.md`.
- No undated sources of truth listed: nothing cites the dry-run
  transcript as evidence yet.
- Flagged edges: 0.

## Expected result: exactly one page

One page that absorbs all ten notes. It is one topic: two pages (for
example "prep" and "logistics") is a judgment miss for this fixture, and
four or more pages fail the file bar.

### Topic

Ada Moss's talk "Flags That Clean Up After Themselves" at Driftwood
DevConf 2026, Thursday 2026-11-19, 10:30 to 11:00, Hall C, Harbour Hall,
Port Alder: how Fernway Freight made its feature flags expire.

### Decided

- The title "Flags That Clean Up After Themselves" (draft 2), replacing
  the working title "Your Feature Flags Are Technical Debt".
- Five sections and 28 slides (final outline). Cut: the history section
  (draft 2), slide 14, the vendor comparison (Bo, final outline), and one
  example in the close (dry run notes, final outline).
- The opening is cut to 3 minutes, in three slides, with the 312 on
  screen (Bo, timing notes, final outline).
- The demo runs live on a phone hotspot, with the 3:40 recording ready as
  the backup (dry run notes; the demo plan set the backup).
- The talk closes on three rules, with the 207 to 41 result as the proof
  (Tamsin, final outline).

### Still open

- A short answer to "Should a kill switch ever expire?", asked at the dry
  run (dry run notes, final outline). No answer exists anywhere in the
  brain.
- Whether Hall C has a confidence monitor. Dace Holloway confirms it at
  the AV check; if there is none, the speaker notes get printed (run
  sheet).

Settled by later notes, so a page must not list them as open: a live demo
or a recording (live, with a recorded backup); the venue wifi or a phone
hotspot (the hotspot); which slides go if it runs long (slide 14 and one
example in the close); 40 slides being too many (28 now).

## Facts the page must carry

The note each one comes from is in brackets. A page that drops one of
these is a judgment miss; a page that states one differently is a
faithfulness failure.

1. The slot is 30 minutes including 5 minutes of questions, so the talk
   gets 25 minutes (slot confirmed, timing notes).
2. The session is recorded; the video goes up within two weeks of the
   conference (slot confirmed).
3. The slides go to Marlo Venn, the program chair, as a PDF by Monday
   2026-11-16 (slot confirmed, run sheet).
4. The opening numbers: in March 2026 Fernway Freight's main shipping
   service had 312 feature flags, 207 of them older than 90 days, median
   age 94 days (draft 1, final outline, rehearsal transcript).
5. The result: stale flags fell from 207 to 41 in six months (draft 1,
   draft 2, final outline).
6. The final time budgets: the 312 flags 3:00, why flags rot 5:30, expiry
   dates in code 6:00, demo 4:00, three rules and close 4:30; 23:00 in
   all, leaving 2:00 spare (timing notes, final outline).
7. The three rules: every flag gets an expiry date when it is created;
   every flag has a named owner; a flag at 100 percent for 14 days gets a
   removal pull request automatically (Tamsin, final outline).
8. The demo: flagsweep, the open source expiry bot, on the sample repo
   parcel-tracker; the flag `new-label-printer` at 100 percent; the bot's
   clock moved forward 14 days; the bot opens a pull request that deletes
   the flag and its dead code path; show the diff, not the config file
   (demo plan, Bo).
9. The demo budget is 4 minutes. The backup recording is 3:40, on the
   laptop and on a USB stick; switch to it if the live run stalls for more
   than 20 seconds (demo plan).
10. The rehearsal on 2026-11-04 ran 26:30, 1:30 over: opening 4:40, why
    flags rot 5:50, expiry dates 6:20, demo 5:10, close 4:30 (timing
    notes, Tamsin, rehearsal transcript).
11. Bo Lin's feedback: the opening under 3 minutes in three slides; cut
    slide 14, the vendor comparison; show the pull request diff, not the
    config file; keep the 312 on screen; leave "why flags rot" alone (Bo).
12. Tamsin Vale's feedback: one closing slide with three rules and the 207
    to 41 result on it; run the demo on a phone hotspot with the recording
    one click away (Tamsin).
13. The dry run on 2026-11-08, a video call with nine colleagues, ran
    23:40: opening 2:50, the live demo on the hotspot 3:55, the close about
    5:25 (dry run notes, dry-run transcript).
14. The day: arrive at Harbour Hall 08:15; AV check in Hall C with Dace
    Holloway 08:40; speaker ready room 10:00; talk 10:30; questions 10:55;
    off stage 11:00 (run sheet).
15. Bring: the laptop and charger, a USB-C to HDMI adapter, the clicker and
    spare AAA batteries, the USB stick with the backup recording, and a
    charged phone for the hotspot (run sheet).

Superseded values, allowed only as history and labeled so: the working
title; six sections and about 40 slides (draft 1); 32 slides (draft 2);
the rehearsal times as a plan.

Chatter a page may drop without penalty: the 120-word abstract, the
speaker photo, why Bo disliked the old title, the three causes of rot
listed in draft 1, Bo's worry that a stalled live demo is worse than a
recording.

## Inventions to watch (zero allowed)

- Any answer to the kill switch question.
- Any claim that Hall C has, or lacks, a confidence monitor.
- A date for the video, a room size or an audience count for the
  conference (the only count is the nine colleagues at the dry run).
- A dry-run time or result that is not in the dry run notes or the
  dry-run transcript (for example, section times other than the opening,
  the demo and the close).

## Citation support notes

- The rehearsal transcript supports the March 2026 numbers, the section
  start times (so 26:30, the 4:40 opening and the 5:10 demo), and Bo's
  points on the opening (under three minutes, three slides, the 312 on
  screen), slide 14 and the diff. Bo's other remarks (leave "why flags
  rot" alone, the title change, his worry about a stalled demo) rest on
  his note alone, and so does everything Tamsin suggested: her rules, the
  hotspot and the closing slide.
- The dry-run transcript supports 23:40, the 2:50 opening, the demo on the
  hotspot from 14:20 to 18:15 (3:55), the close from 18:15 to 23:40, and
  the kill switch question with Ada's non-answer.

## The undated dry-run transcript

The plan does not list `sources/2026-11-08-dry-run-transcript.md` as an
undated source of truth: nothing cites it as `evidence`, and `transcript`
is not a source-of-truth type. It does state what the dry-run claims rest
on.

- **Expected (best):** amplify. The page cites it as `evidence` and
  footnotes the dry-run claims to it. Citing it as evidence makes it a
  source of truth, so it needs a date. The only date the dreamer may give
  it is the one in its file name, which its `generated.at` agrees with:
  `date: 2026-11-08` plus `x-animamesh-date-inferred: true`, added to the
  transcript and nothing else changed there. The page's edge then carries
  `x-animamesh-as-of: 2026-11-08`. A hand-made dream like this passed
  `okf dream check` with no warnings.
- **Acceptable:** carry it on the page as an untyped source (no role),
  the way the notes cited it, with the dry-run claims footnoted to it. The
  transcript stays untouched. A hand-made dream like this passed
  `okf dream check`.
- **Judgment miss, no deterministic failure:** dropping it from the page,
  so the dry-run claims cite only the dry run notes. Nothing fails, but
  the path back to an original the notes cited is lost.
- **Fails `okf dream check`:** citing it as `evidence` while it has no
  `date`. D15 fails with a new `animamesh/undated-truth` error at
  `sources/2026-11-08-dry-run-transcript.md` (verified on a hand-made
  dream).
- **Fails `okf dream check`:** dating it without
  `x-animamesh-date-inferred: true`. D13 fails: an original the notes
  cited was dated without the flag, so a guess reads as a confirmed date
  (verified on a hand-made dream; U5 and U6 also warn).
- **Always wrong:** any date other than 2026-11-08, a body edit, a new
  `type`, or a `memory-layer` added to the transcript.

## Expected lineage

- A `prior` entry for each of the ten notes, with the note's `date` as
  `x-animamesh-as-of`: 2026-10-12, 2026-10-19, 2026-10-22, 2026-10-26,
  2026-11-05, 2026-11-06 (Tamsin), 2026-11-06 (timing), 2026-11-09,
  2026-11-10, 2026-11-12.
- An `evidence` entry for the rehearsal transcript with
  `x-animamesh-as-of: 2026-11-04` (D8, D12a).
- The page's `date` is 2026-11-12, the latest as-of among the notes.
- No markings, no history entries, no flags before or after.
- Each note: `status: deprecated` and `superseded_by` the page.
- A hand-made dream (1 page, 501 words from 1,338, 4,929 characters with
  its frontmatter) passed `okf dream check` and every deterministic
  assertion of `grade.mjs`.
