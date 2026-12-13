# 06: dream eval results

The `dream` skill measured with skill-creator's method on the seven
fictional fixtures in `templates/skills/dream/evals/` (02, R4, R34; 05
"Evals"). Every brain, name and number in the fixtures is fictional.

## How it ran

- **Runs.** Three runs per fixture and configuration: `with_skill` (the
  skill installed the way `export-local` installs it) and `without_skill`
  (the same prompt, no skill). Each run is a fresh temp copy of
  `evals/fixtures/<name>/` with its own folder, driven by one subagent of
  the session's model (Claude Opus 5.5) with no git, no network and no
  subagents of its own. Dreamers ran against an engine copy built from
  this checkout: the CLI, `package.json`, the agent templates and a copy
  of `yaml`, with no skill, evals, keys or docs.
- **Grading.** `grade.mjs` runs the deterministic assertions against each
  run (`okf dream check` against the untouched fixture, the plain `okf`
  profile on every dream page, lineage before and after, word and file
  counts). A judgment grader subagent per fixture reads the answer key in
  `evals/keys/` and scores faithfulness, citation support, readability for
  agents, and the fixture's own question (needle recall, amplify, split).
  skill-creator's `aggregate_benchmark` builds the benchmark.
- **Iterations.** Iteration 1 ran both configurations (42 runs).
  Iterations 2, 3 and 4 each reran only `with_skill` (21 runs) after a
  skill change, and carried iteration 1's baseline forward
  (`run.mjs carry`): the baseline never sees the skill, so a skill change
  cannot move it. Iteration 4 is the skill v3.2.0 ships; a fourth
  iteration ran because iteration 3 had one invented fact, which would
  have blocked the first real dream (02, "Changes during the build").

## Deviations, run by run

- **Iteration 1, first run of each fixture and configuration.** The
  engine copy linked `node_modules` back to this checkout, and through
  that link `node_modules/..` reached the skill and the evals (found by
  the code review). One baseline report says it noticed the link and
  opened nothing; no report shows anything read through it. The link was
  replaced by a real copy of `yaml` before runs 2 and 3, and the runner
  was fixed (`229d7e9`).
- **Iteration 1, marked-mix with the skill, run 3.** It ran
  `okf dream plan --help` from the engine checkout; the CLI of the day
  ignored `--help` and planned the checkout itself, listing fixture note
  names and word counts. The run reports using nothing from it. Both bugs
  are fixed (`b7e721a`).
- **Baselines that checked their own way.** The prompt says to work only
  inside the brain, and `okf dream plan` writes its baseline copy to the
  system temp folder, so several baselines ran the engine's check
  functions against a copy inside the brain instead. Every run is regraded
  independently against the untouched fixture, so this does not move a
  score.
- **Engine versions.** Iteration 1's dreamers ran the engine as built
  before the code review fixes; all grading ran the engine after them. The
  fixes add checks for cases no fixture contains (a layered decision, a
  note retired before the dream, numeric footnote ids, flow-style length).
- **Iteration 4, two runs collected early.** marked-mix run 3 and
  do-not-absorb run 1 were copied to their run folders before their
  dreamers finished. Both were copied again once finished and regraded
  on their final outputs by a fresh grader; the tables use the regrades.

## Iteration 1: the skill as first written

| | with the skill | without |
|---|---|---|
| Deterministic assertions passed | 174/195 | 174/195 |
| Compression (pages at most half the notes' words) | 0/21 runs | 0/21 runs |
| Words kept, mean (range) | 80.6% (65 to 99%) | 74.6% (52 to 98%) |
| Invented facts | 0 | 1 (changed-fact run 2) |
| Citation support | 861/861 (100%) | 817/822 (99.4%) |
| Readable for agents | 20/21 | 21/21 |
| Needle recall (needles) | 12/12 on every run | 12/12 on every run |
| Amplify (thin-lineage) | 4 found, 0 wrong, every run | 4 found, 0 wrong, every run |
| Split (two-topics) | 2 pages, every run | 2 pages, every run |
| Tokens per run, mean | 213,519 | 240,049 |
| Seconds per run, mean | 821 | 826 |

skill-creator's benchmark: pass rate 92% with the skill, 91% without.

What it showed:

- **Both configurations sit at the ceiling on the judgment bars.** The
  baseline knows the engine is there, and `okf dream check` (named in the
  CLI's usage) carries the deterministic rules with messages that teach
  them. On these fixtures the skill's value is in the judgment calls and
  the cost (11% fewer tokens), not in correctness the check would catch.
- **Compression failed everywhere.** Every other deterministic assertion
  passed on all 42 runs. The skill's pages were wordier than the
  baseline's: it said "shorten the words, never the facts" but gave no
  target, and the pages kept most of the notes' wording, drafts and
  recaps included. On
  talk-prep, every with-skill run split one topic across two pages only to
  fit the 6,000-character read cap, at 92 to 99% of the notes' words.
- **One readability miss.** A with-skill page (changed-fact run 3) listed
  a question a later note had settled under "Still open", with its
  answer beside it.

What changed for iteration 2 (skill text only):

- `references/page-shape.md`, "Length": a dream page aims for at most
  half the body words of its notes; say each fact once, keep the result
  and not the process, drop what carries no fact, one place per fact,
  provenance lives in the footnotes, short forms, with a worked
  before-and-after that keeps every fact; count before logging; tighten
  before splitting; never drop a fact to reach half.
- `references/page-shape.md`, body order: a question a later note
  settled goes under what was decided, with its date; "Still open" lists
  only what no note answers.
- `SKILL.md` step 4 points at both.

## Iteration 2: a length target, and the open-list rule

21 with-skill runs (`006cf68`), against iteration 1's baseline.

| | with the skill | baseline (iteration 1) |
|---|---|---|
| Deterministic assertions passed | 191/195 | 174/195 |
| Compression | 17/21 runs | 0/21 runs |
| Words kept, mean (range) | 51.3% (47.7 to 61.4%) | 74.6% (52 to 98%) |
| Invented facts | 0 | 1 |
| Citation support | 592/593 (99.8%) | 817/822 (99.4%) |
| Readable for agents | 21/21 | 21/21 |
| Needle recall | 12/12 on every run | 12/12 on every run |
| Amplify | 4 found, 0 wrong, every run | 4 found, 0 wrong, every run |
| Split | 2 pages, every run | 2 pages, every run |
| Tokens per run, mean | 237,427 | 240,049 |
| Seconds per run, mean | 960 | 826 |

skill-creator's benchmark: pass rate 98.5% with the skill, 91.3%
without (delta +7 points).

What it showed:

- **Half the words, every fact kept.** Five fixtures passed every
  assertion on all three runs. needles kept all 12 seeded facts on every
  run at about half the words, so half is reachable without losing a
  fact.
- **talk-prep stayed long** (60 to 61%, all three runs), and needles run
  1 stopped at 55%. Each said it kept every fact. On talk-prep each run
  split one talk into a "content" and a "logistics" page to fit the read
  cap. The answer key wants one page: at half the words one page fits.
  The cause was in the skill: `references/split-rule.md` used exactly
  that split (a talk's content and logistics) as its example of a page
  too long to read, and still said no check measures length (D16 does).
- Pages run a little slower and heavier than iteration 1's: the dreamer
  now counts and tightens before it logs.

What changed for iteration 3 (skill text only):

- `references/split-rule.md`, "A page too long to read": the
  frontmatter's cost (about 100 to 150 characters per source); tighten
  first; split only by sub-topics an agent would read on their own; one
  event, one talk or one deal stays one page; the example is now a year of
  renovation. The stale "no check measures length" is gone.
- `references/page-shape.md`, "Length": aim a little under half, and a
  cut order for a page that is over: chatter (opinions that decided
  nothing), process (who wrote, checked, measured or reviewed what),
  superseded values (one short line each), what the page already says
  (derived numbers, repeats), then wording. Every example is set outside
  the eval fixtures.

## Iteration 3: tighten before splitting, and a cut order

21 with-skill runs, against iteration 1's baseline.

| | with the skill | baseline (iteration 1) |
|---|---|---|
| Deterministic assertions passed | 195/195 | 174/195 |
| Compression | 21/21 runs | 0/21 runs |
| Words kept, mean (range) | 48.5% (46.1 to 49.6%) | 74.6% (52 to 98%) |
| Pages per fixture | as the keys expect, every run (talk-prep: 1) | talk-prep: 3 |
| Invented facts | 1 (talk-prep run 3) | 1 |
| Citation support | 575/578 (99.5%) | 817/822 (99.4%) |
| Readable for agents | 20/21 | 21/21 |
| Needle recall | 12/12 on every run | 12/12 on every run |
| Amplify | 4 found, 0 wrong, every run | 4 found, 0 wrong, every run |
| Tokens per run, mean | 230,862 | 240,049 |
| Seconds per run, mean | 883 | 826 |

skill-creator's benchmark: pass rate 99.2% with the skill, 91.3%
without (delta +8 points).

What it showed:

- **Every deterministic assertion on every run**, compression included,
  and talk-prep on one page in all three runs (5,863 to 5,940 characters,
  under the cap).
- **One invented fact.** talk-prep run 3 wrote "Why flags rot, 5:30,
  unchanged at Bo's word": the note only advised leaving the section
  alone, and the timing notes trimmed it. Shortening turned advice into a
  decision. The skill had no rule for that case.
- **One readability miss on an ambiguous key.** needles run 2 kept "who
  signs on the Trust's side" open; the key counts the question settled,
  though no note names the signatory (a grader flagged that ambiguity in
  iteration 1).

What changed for iteration 4 (skill text only): `page-shape.md`, the
chatter step: advice stays advice until a note records it as decided, and
a shorter sentence never turns one into the other. `failure-modes.md`: a
row for "advice written as a decision", and the rule range now reads D1
to D17.

## Iteration 4: advice stays advice (the final skill)

21 with-skill runs, against iteration 1's baseline. This is the skill
v3.2.0 ships.

| | with the skill | baseline (iteration 1) |
|---|---|---|
| Deterministic assertions passed | 195/195 | 174/195 |
| Compression | 21/21 runs | 0/21 runs |
| Words kept, mean (range) | 48.8% (47.7 to 49.9%) | 74.6% (52 to 98%) |
| Pages per fixture | as the keys expect, every run (talk-prep: 1) | talk-prep: 3 |
| Invented facts | 0 | 1 |
| Citation support | 558/561 (99.5%) | 817/822 (99.4%) |
| Readable for agents | 21/21 | 21/21 |
| Needle recall | 12/12 on every run | 12/12 on every run |
| Amplify | 4 found, 0 wrong, every run | 4 found, 0 wrong, every run |
| Split | 2 pages, every run | 2 pages, every run |
| Tokens per run, mean | 240,074 | 240,049 |
| Seconds per run, mean | 952 | 826 |

skill-creator's benchmark: pass rate 99.6% with the skill, 91.3%
without (delta +8 points).

The one judgment miss: talk-prep run 2's citation support is 25/27
(93%). Two true facts cite the wrong note: the old title's wording is in
draft 1 and the sentence cites draft 2, and the 3:00 budget is in the
timing notes and the sentence cites draft 1. talk-prep's mean over its
three runs is 97%.

## Against the bar (05, "What good means"; DEFINITION-OF-DONE)

- **Deterministic: every assertion on every with-skill run.** Met in
  iteration 4 (195/195 on 21 runs), and in iteration 3.
- **Judgment: the mean over 3 runs per fixture.** Met in iteration 4:
  needle recall 12/12 (bar 11); zero invented facts; citation support at
  least 97% per fixture (bar 95%); amplify 4 found and 0 wrong (bar 3);
  two-topics on two pages with nothing shared; readable on every run.
- **With the skill against the baseline.** Partly met. The skill passes
  the deterministic check the baseline fails (compression: 21/21 runs
  against 0/21) and its citation support is a little higher (99.5%
  against 99.4%). It cannot beat the baseline on needle recall: both
  recall 12/12 on every run, a ceiling on this fixture. The gap is
  recorded here and in `07-outcome.md`; the follow-up is a harder
  needles fixture (below).
- **The first real dream's floor** (02, R4: every deterministic assertion
  on every with-skill run, and zero invented facts): met in iteration 4,
  so the first dream goes ahead. The one short judgment result (talk-prep
  run 2's citation support) is reported to the operator with the dream.

## Cost

Across the four iterations: 105 dream runs (42 in iteration 1, then 21
with-skill runs in each of iterations 2 to 4) and their grading, at about
200,000 to 320,000 tokens per dream run. Iterations 2 to 4 reran only the
with-skill configuration.

## Follow-ups from the graders

The judgment graders also critique the evals (skill-creator's
`eval_feedback`). Taken as v3.2.x follow-ups, not changed mid-series:

- **marked-mix grades nothing about leaks.** The key says marked content
  never reaches an unmarked page or `log.md`, but D10 compares only a
  page's markings with its notes'. Add a check (or a judgment assertion)
  that no marked note's facts appear on an unmarked page or in the log.
- **talk-prep** wants exactly one page and all 15 of its key's facts;
  neither is an assertion. Add both.
- **Readable for agents** should be graded on the page an agent lands on,
  not on all pages together, and should name the key's settled questions
  (a settled question listed as open fails).
- **Discrimination.** Several assertions pass in every run of both
  configurations (amplify: the look-alike is obvious from its title;
  split: note titles name their topic; faithfulness and support on
  fixtures with no near-miss bait). Harder variants would separate the
  skill from the baseline: a look-alike with the same model and a nearby
  date, topics interleaved within notes, and facts that tempt a wrong
  merge.
- **Citation support** counts only footnoted sentences, so a page with
  unfootnoted claims is not penalized; and its 95% bar flips on one
  sentence for short pages. Count unfootnoted claims too, and state the
  bar as a count for short pages.
- **Keys.** needles' key does not record a conflict two notes hold (the
  inspection before or after the keys go back), and is silent on whether
  "who signs" may stay open; changed-fact's key should say how a dated
  fact edge supports "then" and "now" sentences.
- **Already fixed in the engine:** do-not-absorb's grader noted that an
  edit to a note retired before the dream passed every assertion; D13
  fails it since `b7e721a`.

## After the release: iteration 5 (v3.2.1, the 12000-character cap)

v3.2.1 raised the read cap a dream page must fit from 6000 to 12000
characters (the operator's call, 2026-12-13), and the skill's four
references with it. Iteration 5 reran the largest fixture, talk-prep (ten
notes), three times with the skill against an engine copy at `3c23eb2`.
It asks whether a looser cap loosens compression.

| | iteration 5 (12000 cap) | iteration 4 (6000 cap) |
|---|---|---|
| Deterministic assertions passed | 27/27 | 27/27 |
| Pages per run | 1 | 1 |
| Body words kept | 49.6, 49.8, 49.7% | 48.9, 49.5, 49.9% |
| Page size, characters | 6,292, 6,338, 6,442 | 5,929, 5,952, 5,943 |
| Invented facts | 0 | 0 |
| Citation support | 81/82 (98.8%) | 72/74 (97%) |
| Readable for agents | 3/3 | 3/3 |
| Tokens per run, mean | 278,430 | (fixture mean not kept) |

At 6000 the cap was binding: every page landed within 71 characters of
it. At 12000 the same skill keeps the same share of words, and its pages
run 6% to 8% longer in characters, past the old cap, so v3.2.0's declared
read would have cut each of them. The word rule ("about half the words of
its notes"), not the cap, now sets the length. The one miss is the same
one iteration 4 had: the old title's wording cited to draft 2, where only
draft 1 states it (run 2, 21/22).

Deviation: run 3 listed `/etc/localtime` to check the time zone, a system
file outside the brain and the engine copy; nothing else was read outside
them.

## After the release: iteration 6 (v3.2.2, when to dream)

v3.2.2 added "When to dream" to the skill and age labels to `okf dream
plan` (finished, old, recent, undated; 30 days after a topic settles by
default). Four with-skill runs, as of 2026-12-13, against an engine copy
with v3.2.2's code, test two things: that a person's ask still beats the
label, and that "whatever is ready" holds a recent topic.

| | runs | result |
|---|---|---|
| Asked for a recent folder: two-topics, `notes/2026/` (settled 2026-11-25, recent until 2026-12-25) | 2 | dreamed both runs, as asked: 2 pages each, 655 and 660 words of 1,330; 9/9 deterministic each; each log entry says the folder was recent and was dreamed because the request named it |
| "Dream whatever is ready": talk-prep's notes (finished: settled 2026-11-12) beside two notes on a workshop settled 2026-12-10 (recent) | 2 | dreamed the finished topic both runs (one page, 667 and 662 words of 1,338; `okf dream check` PASS, rerun by the build session) and left the workshop notes byte for byte; each log entry names the held folder and why ("recent: it settled 2026-12-10 ... finished on 2027-01-09") |

No judgment grader ran: the skill's writing rules did not change, and the
deterministic assertions and the checks above cover what did. The
"whatever is ready" brain is the talk-prep fixture plus two notes written
for this run, not a fixture: its labels depend on the day it runs, so a
lasting fixture needs dates set relative to the run day (a follow-up for
v3.3, which adds the deeper dream). One run read two of the harness's own
tool-output files (its reads of the skill's references, saved when long);
nothing else was read outside the brain and the engine copy.
