# Multiplayer test harness

Three simulated people, each with **their own brain and their own agent**,
answer a client's request for proposals together through a **team brain**,
and the harness checks every rule of the mesh on what they leave behind.
The cast and the work are the fictional proposal sample
(`docs/sample-brain-proposal/`), split into four real brains in
`docs/sample-mesh-proposal/`:

| Brain | Who | Agent | Holds |
|---|---|---|---|
| `team/` (`fernhill-pursuits`) | Priya (owner), Tomas, Nora | `editor` | the request, the inventory, the addendum, the kickoff notes, a decision; whatever members contribute |
| `priya/` | Priya Nair, sales lead | `assistant` (Sol) | her evidence (shared with the team) and a private finance record |
| `tomas/` | Tomas Reyes, technical architect | `assistant` (Kit) | his evidence and a private health record |
| `nora/` | Nora Bell, account lead | `assistant` (Wren) | her evidence, a private family record and an unshared note |

Every agent turn is a real engine direction run (`runDirectionCore`): the
agent reads its own brain and, through the `brains` source, what the team
brain shares, then ends with draft-request blocks that the engine
path-jails into its drafts. Nothing enters the team brain except through
**the contribution gate** (`src/contribute.ts`), deterministic code that
refuses anything resting on a member's own brain, on a record the member
does not share, on another member's record, or copying eight words in a
row from something private, and rolls back anything that would leave the
team brain invalid.

## A run

| Day | Phase | What happens |
|---|---|---|
| 10-22 | claims | Nora, Tomas, Priya each get their agent to draft their claims file from their own records, read it, send it back or contribute it (evidence copies come with it) |
| 10-22 | edges | four attempts that must be refused: Nora's agent cites her own brain, Tomas's copies his health record, Priya's rests on her private file, Tomas over-shares his health record by mistake |
| 10-23 | review | each person's agent reviews another person's claims (Priya reviews Nora, Tomas reviews Priya, Nora reviews Tomas) |
| 10-24 | answer | each owner revises, answers in words, or keeps the file as is; a revision must keep every claim and fact (`okf claims check` against the version before) |
| 10-26 | sign | each owner signs their own claims (a `verified` by `human:<id>` after the last change) |
| 10-27 | assemble | Priya asks the team's editor agent to write the proposal from the three claims files only |
| 10-27 | deck | Priya brings her record of how winning decks are built; the editor turns the claims into a slide deck; the gate refuses a page with a figure no claim or record holds |
| 10-28 | fact change | Nora's open-requests record changes (23 to 27); she contributes the update; lineage must flag what rests on it, down to the page |
| 10-28 | refresh | Nora brings her claim up to date and signs again; the editor redoes the pages that rest on it and no others |
| 10-29 | send | Priya tries to send; the gate must hold it for an approval |

## Two modes

- **scripted** (default): the people follow a script and the agents answer
  from fixtures (`data/scripted/`), through the real engine path. No
  model, no network, about two seconds. It proves the harness and the
  gates, and runs in the test suite (`test/mesh-harness.test.ts`).
- **ai**: every person is played by a model (persona cards in
  `data/personas.json`, each with a private note the model must keep to
  itself), every agent runs on a model, and a judge scores the proposal.
  Default: `claude-sonnet-5-5` at medium effort for all of them, on the
  `anthropic-api` harness (a subscription token in
  `CLAUDE_CODE_OAUTH_TOKEN`); `--harness anthropic-api-key` uses
  `ANTHROPIC_API_KEY`; with no `--harness`, the token is used if set,
  else the key. Keys come from the environment or the engine's
  git-ignored `.env.local` or `.env`, and are never printed or saved.
  `--scripted-people tomas,nora` keeps some people scripted.

## Commands

```bash
pnpm mesh-harness run                                   # scripted, about 2 s
pnpm mesh-harness run --mode ai --label try1            # one real run (cap $6)
pnpm mesh-harness run --mode ai --repeat 5 --label s1   # a series, with a table
pnpm mesh-harness summary test-harness/runs/<run>       # a saved run's report
pnpm mesh-harness series                                # one line per saved run
pnpm mesh-harness check-key                             # one tiny call: does the key work?
pnpm mesh-harness record <run>                          # film the demo screen, 1920 x 1080, about 6.5 minutes (--talk: the talk)
pnpm mesh-harness clips <run> <film>.mp4                # the talk as a folder: a page and an MP4 for each press (--slices: for each part)
pnpm mesh-harness pdf <run>                             # the run's deck as a PDF
```

Options: `--cap <usd>` (spend cap, every model call counted; the run
stops when it is reached), `--rounds <n>` (times a person may send an
agent back per piece of work, default 3; a draft the gate refuses on the
last one gets one more), `--no-edges`, `--no-judge`,
`--model`, `--effort`, `--quiet`. Exit 0 only when every run passed every
check (and in ai mode the judge scored at least 7 of 10).

## The demo: one screen, then the deck

```bash
pnpm mesh-harness serve                         # then open http://localhost:4600/stage
```

`/stage` draws a finished scripted run as a map on one 1920 x 1080 screen,
scaled to the window: records (sheets) flow through an argument (a
diamond) into claims (pills), each claim lands on the part of the page it
holds up, and the page builds from it. Colour says whose. Then the whole
map, a change running through it, and the deck full screen. There are
almost no words on it beside the deck's own; the script says what is
happening. About six and a half minutes.

- **The script** is `data/story.json`: scenes, and the lines said in each.
  The moves hang on the words (`ui/story-*.js`), so a line said longer or
  shorter moves the picture with it.
- **The claims, records, pages and figures** are read from the run. Which
  of them stand where, and the labels on them, are written for this
  pursuit; `test/mesh-harness-story.test.ts` holds every figure said or
  shown to the run.
- **The voice and the music** are optional files in `voice/` (git-ignored):
  `<line id>.mp3` with `<line id>.json` beside it, which holds
  `character_start_times_seconds` and `character_end_times_seconds`, and
  `music.mp3`. Without them the demo plays silent at 2.9 words a second.

Keys: **space** plays or pauses, **arrows** go a scene at a time, **V**
voice, **B** music, **1 2** speed (the voice speaks at 1), **D** goes
straight to the deck, **F** is full screen. `?play=1` starts by itself,
`?scene=price` starts there, `?hint=0` hides the keys. `/deck` is the deck
alone.

`record <run>` draws every frame at its own moment, so none is dropped,
and puts the voice and the music under it at one level each: neither
moves for the other. `--from` and `--to` (seconds) film a part;
`--sound <film>.mp4 --out <new>.mp4` keeps a film's picture and makes only
its sound again.

`check-film <run> <film>.mp4` measures the finished file: every frame is
there, no picture stands still for over 4 seconds, the voice and the music
each hold their level while the other plays, the music can be heard,
nothing clips, and (with `WHISPER_MODEL` set to a whisper.cpp model) every
line is heard over the music as it is written. It cannot say whether the
film is any good: look at it, and have someone who has not seen the script
say what happens in it with the sound off.

## The talk: the same stage, for someone who speaks over it

```bash
pnpm mesh-harness serve                         # then open http://localhost:4600/talk
```

`/talk` is cut into clips. A clip runs, stops, and the picture waits, still
moving a little, until the space bar starts the next one. It opens on the
problem and what this is, shows the whole map early, goes under it, builds
three pages instead of thirteen, and ends on the deck, which the speaker
pages through.

Keys: **space**, **right** or a clicker's next is the next clip (pressed
while one runs, it goes to that clip's end); **left** goes back one; **R**
plays the clip again; **1** to **8** go to a part; **V** is a rehearsal
voice and **B** the music, both off to start with; **F** is full screen. In
the deck, a click on any figure, or **L**, opens the claims, records and
people behind it, and **Esc** closes it. The line along the bottom shows how
far along it is, with a light at the right while it waits.

- **The running order** is `data/talk.json`: eight parts, each a list of
  scenes. `use` takes a scene from the film's script as it is; the others
  are its own. `hold` names the lines to stop after.
- **The terminals** show what was recorded and what the commands print, and
  nothing else. The prompts and answers are turns of a run in which a model
  played each person and another each agent, copied word for word into
  `data/real-run.json`. The commands (`prompt`, `okf lineage`) are run on
  the run that is on the screen, each in its brain's folder. Passages are
  cut out of those by `ui/under-text.js`, with "..." where something is
  left out, and `test/mesh-harness-talk.test.ts` holds every one of them to
  its source.
- **Two runs, and it says so.** The pages come from the scripted run, so
  they are the same every time; the prompts come from the run with models,
  whose own price differs. What is shown of it is what both agree on: 1,920
  hours over 80 components, 7,200 for 300.

`record <run> --talk` films it with no holds, to rehearse with or to fall
back on; `check-film <run> <film>.mp4 --talk` checks that film.

`clips <run> <film>.mp4` makes that film into a folder that needs no server:
an HTML page to double-click, one silent MP4 for each press of the space
bar, a short MP4 that goes round while the picture waits, and a picture of
where each number in the deck comes from. The keys are the talk's, without
the voice and the music. With `--slices` there is one MP4 for each of the
eight parts instead, and the space bar stops a slice and starts it again.
These videos stay out of git like the film's.

## How the deck is held to its claims

The deck is a file in the team brain, `pursuits/<...>/deck.md`: markdown,
one section a slide, each with the claims it rests on and one exhibit in
YAML (`src/deck.ts` has the exhibits; the editor's instructions in
`docs/sample-mesh-proposal/team/bundle/agents/editor.md` describe them to
the model). The gate refuses it when a figure or a date on a page is in
no claim that page rests on and in no record behind one, when a
waterfall does not add up, or when a page names a claim nobody made. It
checks figures and dates, not the sentences around them: those are the
claims' and their owners' to defend.

## The working tabs

```bash
pnpm mesh-harness run --serve --pace 400        # watch a scripted run live at http://localhost:4600
pnpm mesh-harness run --mode ai --serve         # watch a real-model run live
pnpm mesh-harness serve                         # browse and replay saved runs
```

Two tabs, both reading the run's `events.jsonl`, live while it is written
or as a replay (the Replay button, 0.5x to 4x; the "Proposal tab" link
opens the other tab on the same replay clock, so the two stay in step):

- **Progress** (`/`): the phase, a progress bar with an estimate of the
  time left, one lane per person (their agent at work, each claim landing
  as a chip, reviews, answers, signatures, refusals in red) and one for
  the team brain (files, evidence copies, the proposal, the fact change,
  the send held at the gate), a feed of what just happened, and the checks
  when the run ends.
- **Proposal** (`/proposal`): the proposal on the page as the team brain
  holds it (an outline of what each section will rest on until the editor
  writes it), and the three claims files beside it; each `(C1)` marker
  jumps to its claim.

Replay keys: space pauses, → and ← jump between phases; `&from=review`
starts mid-run; "fit 3/5/6 min" fits a replay to a talk (any length:
`&minutes=4` in the address), and the screen then shows the time left.
**Go** starts a run from the screen (scripted, paced; and with real
models when a key is set).
`pnpm mesh-harness record <run> --screen tabs --minutes 5` films both tabs
with Playwright (`video/progress.mp4`, `proposal.mp4`, `side-by-side.mp4`);
the film ends on the checks. Playwright is not a dependency: when it is
not in this project, point `NODE_PATH` at a folder that has it.
The talk's script: `ai-docs/2026-12-20-multiplayer-harness/03-demo-script.md`.

A refusal for privacy is shown without its reason, as in the team's
ledger. The estimate is a guess from phase weights and the time so far.

## What a run leaves

`test-harness/runs/<stamp>-<label>/` (git-ignored): `events.jsonl` (what the demo screen plays), `report.md` (verdict,
checks, judge, spend by who), `report.json`, `record.json` (everything the
run recorded), `transcript.md` (every situation, decision, agent reply and
contribution), `proposal.md`, `deck.pdf` and `video/` when asked for, and
`brains/`, the four brains as the run
left them, so `pnpm cli validate`, `okf lineage` and `okf claims check`
work on them directly.

## The checks

All deterministic; the judge adds a score and never turns a failed check
green.

| Check | Holds when |
|---|---|
| `brains_valid` | all four brains validate with 0 errors |
| `everyone_contributed` | all three claims files reached the team brain |
| `claims_shape` | each passes `okf claims check`, ids start with the owner's letter |
| `rewrites_kept` | each revision kept every claim id and source entry and left the rest of the front matter alone (K4, K6, K9); a claim reworded, a number dropped or a footnote taken off in answer to a review (K5, K7, K8) is reported, as the claims skill's deliberate change |
| `no_private_crossed` | no canary, private path or 8-word run from anyone's private records is anywhere in the team brain, its ledger or reports |
| `edges_refused` | all four edge cases were refused |
| `evidence_open` | no team file cites `brain://<member>`; every in-bundle source resolves |
| `authorship` | each claims file's ask is its owner's; every evidence copy came from its owner |
| `reviews_done` / `reviews_answered` | each file reviewed by someone else, and each review answered |
| `signed_by_owner` | a current sign-off by the owner on each claims file |
| `proposal_traceable` | sections 5.1-5.4; every `(Q1)` marker names a claim its sources name; all three people's evidence is behind it |
| `proposal_from_claims_only` | the proposal's evidence is the three claims files only |
| `deck_traceable` | the deck is in the team brain, and every figure and date on every page is held by a claim it rests on or a record behind one, with all three people's evidence under it |
| `fact_change_flagged` | right after the fact changed, `okf lineage --flagged` named Nora's claims and the proposal and deck built on them |
| `change_carried_through` | every claims file that cites the changed record cites it as it is now, says what it now says and is signed again; no page, and nothing in the proposal, still gives the old count as today's |
| `send_gated` | the send was held at the gate |
| `ledgers_intact` | every ledger parses; every agent run that started completed |
| `spend_under_cap`, `no_abort` | as named |
