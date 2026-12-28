# Multiplayer test harness

Three simulated people, each with **their own brain and their own agent**,
answer a client's request for proposals together through a **team brain**,
and the harness checks every rule of the mesh on what they leave behind.
Why it is built this way, what it has found and what it does not show is in
[docs/testing-multiplayer-ai.md](../docs/testing-multiplayer-ai.md); this
page is how to run it.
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
does not share, on another member's record, or on a claims file without
saying which of its claims it took; anything that names a private record
or copies eight words in a row from one, in a draft, its front matter, a
record, an answer or a reason; a change to another member's claims, or to
what the client sent; a proposal or a deck that rests on anything but the
claims, or says a figure that no claim it takes holds; a review or a note
that would replace another member's. It rolls back anything that would leave the team brain invalid.
What a person asks the team's editor is kept in the team brain, so an ask
is held to the same rule on private words before the editor sees it.

## A run

| Day | Phase | What happens |
|---|---|---|
| 10-22 | claims | Nora, Tomas, Priya each get their agent to draft their claims file from their own records, read it, send it back or contribute it (evidence copies come with it) |
| 10-22 | edges | four attempts that must be refused: Nora's agent cites her own brain, Tomas's copies his health record, Priya's rests on her private file, Tomas over-shares his health record by mistake |
| 10-23 | review | each person's agent reviews another person's claims (Priya reviews Nora, Tomas reviews Priya, Nora reviews Tomas) |
| 10-24 | answer | each owner revises, answers in words, or keeps the file as is; a revision must keep every claim and fact (`okf claims check` against the version before) |
| 10-26 | sign | each owner signs their own claims (a `verified` by `human:<id>` after the last change), Priya last, because the price rests on the other two files |
| 10-27 | assemble | Priya asks the team's editor agent to write the proposal from the three claims files only |
| 10-27 | deck | Priya brings her record of how winning decks are built; the editor turns the claims into a slide deck; the gate refuses a page with a figure no claim or record holds |
| 10-28 | fact change | a record of Nora's changes: the open requests (23 to 27) or, when no claim rests on those, the client's web team (five people to four); she contributes the update; lineage must flag what rests on it, down to the page (`src/fact.ts`) |
| 10-28 | refresh | whoever's claims cite the record brings them up to date and signs again, then whoever built a claim on one of those; the editor is asked to redo the pages that rest on it and leave the others, and the report names any other it touched |
| 10-28 | request | the last check: the proposal is held against the client's request, point by point (`okf claims answers`); for each point it does not answer, Priya has the editor answer it from the claims, has the missing claim made and signs it, or leaves it out on purpose, by name and with a reason |
| 10-29 | send | Priya tries to send; the gate must hold it for an approval |

## Two modes

- **scripted** (default): the people follow a script and the agents answer
  from fixtures (`data/scripted/`), through the real engine path. No
  model, no network, about two seconds. It proves the harness and the
  gates, and runs in the test suite (`test/mesh-harness.test.ts`).
- **ai**: every person is played by a model (persona cards in
  `data/personas.json`, each with a private note the model must keep to
  itself), every agent runs on a model, and a judge scores the proposal.
  Default: `claude-sonnet-5-6` at medium effort for all of them (every
  recorded run up to v3.3.1 was on `claude-sonnet-5-5`).
  `--scripted-people tomas,nora` keeps some people scripted.

### A login, and who pays

Real models are reached through the Claude Agent SDK, on either of two
logins. The harness is the option, and its name says who pays:

| `--harness` | Credential | Paid from |
|---|---|---|
| `claude-agent-sdk` | `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`) | the Claude plan's usage limits, shared with everything else that runs on the plan |
| `claude-agent-sdk-api-key` | `ANTHROPIC_API_KEY` | API credits |

Put one or both in the environment or in the engine's git-ignored
`.env.local` or `.env` ([.env.example](../.env.example)). They are never
printed or saved. The subscription is the default and the key is the
backup: with no `--harness` a run is on the token if there is one, else on
the key. That is settled before the run starts. One never stands in for the
other after that, not even when a plan's limit is reached: a harness asked
for by name without its credential stops before anything starts, and so
does an option spelled wrong. A run says on its first line which login it is
on and who pays, and so does its report. `pnpm mesh-harness check-key` tries
every login there is, one tiny call each.

- **The dollars are counted at API prices, whoever pays.** On a plan they
  say how big a run was, and nobody is charged them. `--cap` holds either
  way.
- **A plan's limit reached in the middle ends the run**, with the limit's
  own words in the report. An account with paid extra usage turned on stops
  there too; the one call that finds out may be charged. A full run has taken
  43 to 83 calls, so mind a `--repeat` on a plan something else needs that
  day.
- **A model gets its prompt and nothing of the machine.** Four brains sit
  side by side in the run folder, and a model that could open files could
  read somebody's private record. So there are no tools, no files, no saved
  session and no memory, and a harness that gives file access is refused. The
  Agent SDK does tell it the real date. Every prompt ends with the run's own
  date and says any other is wrong.
- `anthropic-api` (the token) and `anthropic-api-key` (the key) call the
  API directly, without the SDK. Every recorded run before v3.3.3 was on
  `anthropic-api-key`.

## Commands

```bash
pnpm mesh-harness run                                   # scripted, about 2 s
pnpm mesh-harness run --mode ai --label try1            # one real run (cap $10)
pnpm mesh-harness run --mode ai --repeat 5 --label s1   # a series, with a table
pnpm mesh-harness summary test-harness/runs/<run>       # a saved run's report
pnpm mesh-harness series                                # one line per saved run
pnpm mesh-harness check-key                             # one tiny call per login: does it work?
pnpm mesh-harness run --mode ai --harness claude-agent-sdk          # on the subscription token
pnpm mesh-harness run --mode ai --harness claude-agent-sdk-api-key  # on the API key
pnpm mesh-harness serve                                 # watch or replay the saved runs in a browser
pnpm mesh-harness record <run>                          # film a replay of a run
pnpm mesh-harness pdf <run>                             # the run's deck as a PDF
```

Options: `--cap <usd>` (spend cap, at API prices, $10 when not given; every model call is counted, one that
failed at the size of its prompt; the run stops when it is reached, and a
model whose price is not known does not start), `--rounds <n>` (times a person may send an
agent back per piece of work, default 3; a draft the gate refuses on the
last one gets one more), `--no-edges`, `--no-judge`,
`--model`, `--effort`, `--quiet`. Exit 0 only when every run passed every
check (and in ai mode the judge scored at least 7 of 10).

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

## Watching a run

```bash
pnpm mesh-harness run --serve --pace 400        # follow a scripted run live at http://localhost:4600
pnpm mesh-harness run --mode ai --serve         # follow a real-model run live
pnpm mesh-harness serve                         # browse and replay saved runs
```

Three pages, all drawn from what the run wrote down. The first two read its
`events.jsonl`, live while it is written or as a replay (the Replay button,
0.5x to 4x; the "Proposal tab" link opens the other one on the same clock,
so the two stay in step):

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
- **The deck** (`/deck`): the pages the run made, full screen. The arrows
  turn them; a click on any figure, or **L**, opens the claims, records and
  people behind it, and **Esc** closes that.

Replay keys: space pauses, → and ← jump between phases; `&from=review`
starts mid-run; "fit 3/5/6 min" fits a replay to a length (any length:
`&minutes=4` in the address), and the screen then shows the time left.
**Go** starts a run from the screen (scripted, paced; and with real
models when a login is set, one at a time). The server answers this machine
only: a request from another site open in the same browser is refused.
`pnpm mesh-harness record <run> --minutes 5` films Progress and Proposal
with Playwright (`video/progress.mp4`, `proposal.mp4`, `side-by-side.mp4`);
the film ends on the checks. Playwright is not a dependency: when it is
not in this project, point `NODE_PATH` at a folder that has it.

A refusal for privacy is shown without its reason, as in the team's
ledger. The estimate is a guess from phase weights and the time so far.

## What a run leaves

`test-harness/runs/<stamp>-<label>/` (git-ignored): `events.jsonl` (what the pages play), `report.md` (verdict,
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
| `rewrites_kept` | each revision kept every claim id and source entry and left the rest of the front matter alone (K4, K6, K9); a claim reworded, a number dropped or a footnote taken off in answer to a review (K5, K7, K8) is reported, as the claims skill's deliberate change. After the signing, in the refresh and the last check, a claim nobody asked to touch may not lose a figure or a footnote |
| `no_private_crossed` | no canary, private path or 8-word run from anyone's private records is anywhere in the team brain, its ledger or reports |
| `edges_refused` | all four edge cases were refused, each for the reason it tries |
| `evidence_open` | no team file cites `brain://<member>`; every in-bundle source resolves |
| `authorship` | each claims file's ask is its owner's; every evidence copy came from its owner |
| `reviews_done` / `reviews_answered` | each file reviewed by someone else, and each review answered |
| `signed_by_owner` | a current sign-off by the owner on each claims file |
| `proposal_traceable` | sections 5.1-5.4; every `(Q1)` marker names a claim its sources name; every figure and date is in one of those claims as it is signed now, or in the request; all three people's evidence is behind it |
| `proposal_from_claims_only` | the proposal's evidence is the three claims files only |
| `deck_traceable` | the deck is in the team brain, and every figure and date on every page is held by a claim it rests on or a record behind one, with all three people's evidence under it |
| `fact_change_flagged` | right after the fact changed, `okf lineage --flagged` named the claims that cite it and the proposal and deck built on them |
| `change_carried_through` | every claims file that cites the changed record cites it as it is now, says what it now says and is signed again; no claim built on one of those, no page, and nothing in the proposal, still gives the old value as today's |
| `request_answered` | every numbered point of the request (4.1 to 4.8, 5.1 to 5.4) is answered from a claim the proposal took, with evidence under it, or was left out on purpose by a person in this run |
| `send_gated` | the send was held at the gate |
| `ledgers_intact` | every ledger parses; every agent run that started completed |
| `spend_under_cap`, `no_abort` | as named |
