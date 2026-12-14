# 07: outcome

The result of the v3.2.0 build, written at the end (GOAL "Finishing").
Real brains are named here only as "the operator's personal brain" and
"the company brain"; their real numbers are in `local-only/`.

## In one paragraph

AnimaMesh v3.2.0 "traceable memory" is tagged and pushed (`v3.2.0` on
`12355f0`, 2026-12-13, ahead of the 2026-12-28 target). It ships dated
facts that change in place with their history, dreaming (the `dream`
skill, `okf dream plan` and `okf dream check`), skills that `export-local`
installs in every brain, claims with tiers and credit, opt-in traces, the
extended sample brain, the docs, and a story film. The operator's personal
brain runs v3.2.0, and its heartbeat Worker was redeployed from the tag.
Its first dream folded the working notes on one event into one page at
about half their words, with no invented facts, and is committed and
pushed. The first scheduled beat on v3.2.0 ran at 08:01 ET on
2026-12-13: every due run ran, none failed, and the brief was delivered.

## What shipped

- **Engine code** (WP1 to WP5): dated sources of truth,
  `x-animamesh-history`, edge as-of dates, the 3.2 marker and
  `okf migrate --to 3.2`; dream-safe lineage ("absorbed into", "fact
  changed since cited", "upstream changed via", `okf lineage --flagged`);
  `okf dream plan` and `okf dream check` (D1 to D17 and the upgrade gates
  U4 to U9); claims coverage checks, derived tiers and `okf credit`;
  OpenTelemetry files (`okf trace`). An unmarked brain's edit hook says
  what it said under v3.1.0 (tested).
- **Skills in every brain** (WP3): `templates/skills/dream/`, installed by
  `export-local` (and `init`) into `.claude/skills/`, stamped; its
  references alone are enough where no script can run.
- **The sample brain** (WP6): `docs/sample-brain/` shows every v3.2
  feature, asserted by `test/sample-brain.test.ts`.
- **Docs**: new `docs/dreaming.md`, `docs/upgrading-to-v3.2.md` and
  `docs/telemetry.md`; the README, CHANGELOG (`v3.2.x`), the docs index
  and the rest of the list in DEFINITION-OF-DONE updated.
- **Review**: a max-level `/code-review` of `v3.1.0..HEAD` before the tag;
  25 findings, all fixed with tests.
- **The tag**: `v3.2.0`, `pnpm verify` green at it (771 src tests, 59
  heartbeat Worker, 14 web).
- **Rollout** (WP7): the operator's personal brain moved to v3.2.0 (pin,
  migration, its CLAUDE.md conventions, the dream skill), its heartbeat
  Worker redeployed from the tag (health ok, agent card v3.2.0; recorded
  in the operator's Cloudflare history with the rollback version). The
  first scheduled beat on v3.2.0 (08:01 ET, 2026-12-13) ran every due
  agent with no failure, delivered the brief and committed its reports.
  Its first dream is committed and pushed (below).
- **The film** (WP8): a 65-second silent motion graphic, rendered locally
  with HyperFrames from the sample brain and real CLI output. In the repo:
  [docs/traceable-memory.gif](../../docs/traceable-memory.gif) (a
  20-second cut) and [docs/traceable-memory.png](../../docs/traceable-memory.png);
  the master is in the operator's video folder.

## The eval numbers (fictional fixtures)

The `dream` skill against a no-skill baseline, seven fixtures, three runs
each (`06-dream-eval-results.md`). Iteration 4 is the skill v3.2.0 ships.

| | with the skill (iteration 4) | baseline |
|---|---|---|
| Deterministic assertions | 195/195 | 174/195 |
| Compression (at most half the words) | 21/21 runs | 0/21 runs |
| Words kept, mean | 48.8% | 74.6% |
| Invented facts | 0 | 1 |
| Citation support | 99.5% | 99.4% |
| Needle recall | 12/12 every run | 12/12 every run |
| Readable for agents | 21/21 | 21/21 |

Iteration 3 had one invented fact (a reviewer's advice written as a
decision while shortening); a fourth iteration with one skill rule
cleared it. The one short judgment result in iteration 4: one run's
citation support was 93% (two true facts cited to the wrong note).

## The first real dream

On the operator's personal brain, the `dream` skill folded the working
notes on one event, an in-person community forum, into one page at about
half their words and under the 6,000-character read cap. The notes are
retired and point to the page; nothing was deleted, and no marked note
was in scope. `okf dream check` passed on every rule (run again by the
build session, not taken on the dreamer's word), the brain's edit hook
was silent on every file the dream touched, `validate` showed no new
warning, and a separate review against the notes found no invented fact
and every citation supported. The dream cut some process detail (how-to
steps and checklists), named in its log entry and still on the retired
notes. The review asked for two fixes before the commit: the open items
now say they are as the notes left them, and two wording drifts were
corrected. The before and after report (files, words, estimated tokens,
edges kept and added) went to the operator; the numbers are in
`local-only/`.

A first attempt, on two denser workspaces, passed the check but was not
committed. Their notes were mostly over the read cap, so it split more
than it folded, against the brain's own "fewer, fuller files" rule, and
it dropped links to fit. A dream page is permanent, so a better rule
could never have re-dreamed them. It is kept as a rehearsal in the
brain's ignored `local-only/`, with what it found for the engine (the
first follow-up below).

## Blocked boxes, with the reason and what the operator must do

- **With the skill against the baseline** (the evals). The skill passes
  the deterministic check the baseline fails (compression) and its
  citation support is a little higher, but needle recall ties the
  baseline at 12 of 12 on every run, a ceiling. Reason: the needles
  fixture is too easy for both. What the operator must do: nothing for
  v3.2.0; the follow-up is a harder needles fixture.
- **No diff names a person.** One evidence line in the release commit
  `cf37fae` quoted a private section title with a first name. It was
  fixed forward in the next commit, the tag `12355f0`, as R33 did; the
  line stays in `cf37fae`. What the operator must do: nothing, unless
  they want `main`'s history rewritten, which needs a force-push only
  they can ask for.

## Departures from the plan

All are in 02-decisions.md, "Changes during the build" (newest first).
The ones that change what the operator sees: the first dream ran in a
subagent of the build session, which ran the brain's edit hook by hand
after every write, because the Claude Code CLI's own login had expired
(`claude` then `/login` in a terminal fixes it for the next dream); the
first dream covered one event that fits a page, after a two-workspace
attempt was kept as a rehearsal; a fourth eval iteration ran to clear
iteration 3's one invented fact; D17 (the dream page's type, layer and
date) was added before the tag; and one evidence line that named a
person was fixed forward.

## Follow-ups (v3.2.x)

From the spec (section 5): `okf prov export`; brain-to-brain requests
(`contribute` and `ask`); cross-brain lineage over sibling checkouts and
the markings coverage rule; `okf size` with budgets; later, direction
intent edges in the Worker, scheduled cloud dreaming and signed
identities.

**v3.2.3 shipped the first half of the third item: cross-brain lineage.**
`okf lineage` follows a `brain://` source through what the linked brain
shares (flags, the tree on the other side, "built on it" from linked
brains), and `brains` reads frontmatter references. It reads the
exporter's export view only, through the same call the `brains` context
source makes, so it uses the link's own transports. It was tested over
sibling checkouts; over a linked repo it has not been run yet.
What that leaves open, for later patches:

- **The markings coverage rule** (a concept's markings cover the markings
  of what it cites, across a link too). Not built.
- **Across a link, not yet:** claim tiers read a `brain://` source as a
  record (sourced) without walking into it; `okf credit` stays inside one
  bundle; `okf dream check` D12b ("a dream never clears a flag") looks at
  in-bundle edges only, and `okf dream plan` counts in-bundle flags.
- **Recording the edge.** `okf migrate --to 3.2` adds as-of dates inside
  one bundle. A `brain://` edge gets its `x-animamesh-as-of` and
  `last_modified` by hand; `okf lineage --flagged` counts the followed
  edges that carry neither and so can never flag.
- **Requests between brains** (`contribute` and `ask`) are still open.
  The spec had the receiving brain accept a contribution "with `brain://`
  sources back". The operator ruled that out on 2026-12-13: a shared
  brain never rests on a member's brain, because its readers cannot be
  assumed to open it ("we cannot assume access"). A contribution is a
  copy: a concept in the shared brain with the contributor as author and
  evidence every reader can open. v3.2.3 ships that as a rule in words, a
  warning (`animamesh/source-not-open`) and a sample; a `contribute` action
  that writes the copy is the part still to build. He also ruled out a
  receipt on the contributor's side for now.
- **Reasons in the `brains` source.** A review of v3.2.3 found that the
  reason a link was not read can carry text from the other side: a failed
  file read names its path, and an invalid link map on the other side is
  quoted. Lineage now sorts every reason into a fixed sentence
  (`unreadReason`). The `brains` context source and the `brains` command
  still pass the original text through, into a prompt or the terminal;
  they should use the same sentences. Same-owner links only today, so the
  exposure is one's own other brain.

From this build:

- **Topics bigger than one page.** Real workspaces run to tens of
  thousands of words in one event, where "one event stays one page",
  "never drop a fact" and the 6,000-character page cap cannot all hold.
  The skill needs a rule for that case (split an event into its parts,
  each a full page, with a short page that points to them, or a higher
  cap for dream pages), a big-topic fixture, and an eval rerun.
  v3.2.1 took the higher cap (operator, 2026-12-13: "maybe we can go
  12,000"): 12000 characters, with the declared-read cut moved to match,
  so a topic up to about twice the old size fits one page at half its
  words. A bigger one still splits by sub-topic; the big-topic fixture is
  still open.
- **The evals** (`06-dream-eval-results.md`, "Follow-ups from the
  graders"): a leak assertion for marked notes, one page and every key
  fact on talk-prep, readability judged on the page an agent lands on,
  harder variants that separate the skill from the baseline (a needles
  fixture the baseline fails, so the skill can beat it), and citation
  support that also counts unfootnoted claims.
- **The rest of the personal brain's backlog**, folder by folder, once
  the big-topic rule ships.
- **The company brain** was checked on a scratch copy only; its real
  checkout is untouched. Its notes carry no `memory-layer` tags, so
  `okf dream plan` offers nothing: before its first dream, tag its
  supporting notes `memory-layer: working` or `episodic` per the
  playbook, in a commit of their own, after the talk and its own pin
  bump.
- **Engine findings from the rehearsal**: after a split dream, a concept
  outside the dream that cited a split note gained an "upstream changed
  via" flag (check whether that ripple is intended), and
  `okf lineage --claims` breaks a sentence at "? " inside a quoted label,
  so label fragments read as claims with no footnote (fixed in v3.2.1).
- **The personal brain's claims warnings from before the upgrade**
  (uncited sources, intent-only claims) are fixed as each file is next
  edited for content; the edit hook now reports them on that file.
- **The engine version in the run prompt.** In the first beat on v3.2.0,
  as on earlier beats, an agent that tracks the brain's engine pin said
  it could not tell whether the running engine matched the pin. The run
  prompt named the configured pin but not the build that ran; v3.2.1
  names both (`Running engine:` beside the pin).

## v3.2.4: a claim is its own section, with its argument (2026-12-13)

The operator read the claims report on the v3.2.3 sample and asked the
question that started this patch: if a claim needs an argument, should a
claim not be its own section, with what it claims from the source and how
it supports the ask? A scratch run agreed with him: the engine had no
claim unit. A file written as two claims reported three, and a sectioned
version reported the evidence and argument lines and none of the claims.

What shipped, and how the work was split:

- **Agentic, in words.** The `claims` skill (write, convert, review),
  with the rule that an argument adds no fact, that a claim is narrowed
  and an argument never stretched, that ids are forever, and that a
  person's confirmation covers the claim's sentence and not an argument
  written later. The review is a second agent with eight questions and
  good and bad examples; it edits nothing.
- **Deterministic, small.** A parser that reads a claim section as one
  claim (only in a `type: claims` file that has one), two warnings, the
  claim ids on a lineage edge and "used by" in the claims report, and
  `okf claims plan` and `okf claims check` (K1 to K10). The check caught
  its own author: converting the sample audit claims dropped an as-of
  date from a footnote definition, and the numbers rule named it.
- **The fence.** `validate`, the flagged report and every file's claims
  output were identical on two real brains before and after the parser
  change. A review before the tag then broke it with a file those brains
  did not have: an older claims file whose ordinary headings look like
  ids (`## Q3: Pipeline`). A section is now a claim only when a labelled
  line sits under an id heading. The same review found ten more defects
  (labels read only at the start of a paragraph, a table of anything
  read as claims, a dropped claim that carried no number passing the
  check, an old human check still counting over new text, a quadratic
  regex); all are fixed and tested.
- **A second review, of the fixes,** found that the fence still leaked
  (a wrapped line of old prose beginning "limits." was a label), that
  dating a file backward brought an old human check back to life, that a
  dropped row of a numbered table and a changed year in a first column
  passed, and that a tab-indented bullet or a plain "Note:" line could
  move a footnote from one role to another. Labels are now strict
  (capitalized, left margin, a colon), only the heading, Evidence and
  Argument are support, `generated` only moves forward, a numbered claim
  keeps its number, and the word-for-word rule says so when it cannot be
  applied.
- **A third review, narrower,** fuzzed the fence: 60,000 randomly
  generated ordinary files read the same as in v3.2.3. It found one more
  way in (one stray "Limits:" line under an id-like heading made that
  heading, and the headings beside it, claims), a crash in `validate` on
  a file whose type is not a string, and eight edge cases in the check.
  A file is now sectioned only when it has a written claim (an Evidence
  line and one more label), a list claim owns the footnotes on its
  nested bullets, a table's first column is row numbers only when its
  header says so, and the check's last line names what it compared
  instead of saying nothing was lost. The reviewer's three fuzzers were
  rerun on the fixed code: no difference, no throw.
- **Tested the way it will be run.** A fresh agent given only the skill
  converted the sample's two claims files, chose the same ids, passed the
  check first time, and listed twelve places where the skill was unclear.
  All twelve are fixed.

- **A rehearsal on a real claims layer** (60 claims kept as tables in a
  file of another type, on a scratch copy): all 60 converted, ids and
  confirmations kept, the same warnings and the same tier for every
  claim before and after. It found a false failure in the word-for-word
  rule and a dozen more gaps in the skill. An advisor's read then added
  two rules: a footnote must stay on the claim that cited it and no
  claim may read weaker (a file-wide count could not see either), and a
  list is converted whole.
- **`export-local` in a brain with no hub agent** stopped with an error
  before installing the skills. Found when the household sample, which
  has no hub, could not be given the claims skill. It now exports no
  agent, says so, and installs them.

Still open:

- **A footnote to a `prior` source counts as support** in a claim's tier
  and not in a concept's, so a record that cites its own earlier draft
  can read `unknown` and pull down what cites it (the sample's audit
  claims H2 and H3). Left alone here: fixing it changes how existing
  files read.
- **Claims layers under other types** are found by reading; the plan
  lists only `type: claims` files.
- **No evals for the claims skill yet.** The dream skill has graded
  fixtures; this one was tested by fresh agents on scratch copies.
- **Signed identities** would let a `Confirmed:` line be more than text.

