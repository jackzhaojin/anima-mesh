# Changelog

This history is organized by **minor release line** (and, from 2.0, major):
the capability boundary operators actually adopt. Patch tags are deliberately
rolled into the value and maturity of their minor rather than narrated one by
one. The latest tag is **v3.3.5**.

## Upgrade procedure

Upgrade one private instance at a time:

1. Read every minor section from the currently pinned line through the target
   line. Upgrade notes are cumulative.
2. Fetch the latest patch tag in the target line, install its locked
   dependencies, and run `pnpm verify` in the engine checkout.
3. In the private brain, update `animamesh.config.json → engine.ref`, run
   `pnpm cli validate <brain>`, and record the upgrade in the instance log.
4. From v0.3 onward, compare the instance's private `cloud/wrangler.jsonc`
   files with the target tag's `workers/*/wrangler.example.jsonc`. Merge new
   bindings, Durable Object migrations, variables, and secret names without
   replacing instance-specific values.
5. Redeploy each affected Worker. Check `GET /healthz`, trigger one
   authenticated `POST /beat`, and confirm the mesh-authored commit and brief
   delivery before considering the upgrade complete.

No release through v0.15 requires an existing bundle or ledger to be rewritten.
The ledger remains append-only; never "migrate" it by editing old entries.

![AnimaMesh 2.x at a glance](docs/two-point-x.svg)

## [v3.3.x] - the mesh, played

**Latest tag: v3.3.5 · 2026-12-31** (operator-chosen minor: a new feature
line, agreed 2026-12-20; v3.3.0 was tagged 2026-12-27).

Until now a mesh of brains was tested one brain at a time. v3.3 plays one:
three simulated people, each with their own brain and their own agent,
answer a client's request for proposals together through a team brain,
and a harness checks every rule of the mesh on what they leave behind.

**Did we answer what was asked?** Claims are made because somebody asked
for something: a request for proposals, a posting, a form, a preparer's
checklist. Each claim already said which part of it the claim serves;
nothing read that from the request's side. `okf claims answers <request>
[<output> ...]` does: for each numbered point, the claims that answer it,
whether the output took one, what a named person left out on purpose
(`x-animamesh-left-out`, with a reason), and what is open (exit 1; exit 2
when there is nothing it can count). `okf claims plan` lists the requests
the claims serve. The claims skill gets a page on writing a request down,
reading it, and the last check (`references/request.md`), and a script for
it. Run on our own example, it found that the proposal every check had
passed never answered two of the twelve points, with a signed claim ready
for each. The harness now makes that check before anything is sent: the
sales lead has a missing point answered, has the claim it lacks made and
signs it, or leaves it out in her own name, and no draft can leave one out
for her.

**The multiplayer test harness** (`test-harness/`, `pnpm mesh-harness`).
`run` plays a pursuit in phases (claims, four edge cases that must be
refused, review, answer, sign, assemble, a deck, a fact that changes, the
change carried through, the last check against the request, a send the
gate must hold) and runs 21
deterministic checks on the result: brains valid, every claims file
whole (`okf claims check`), revisions that lost
no claim or source, nothing private crossed (canaries, private paths and
any eight words in a row), every team source open to its members,
authorship, reviews done and answered, each owner's current sign-off, a
traceable proposal written only from the claims, the changed fact flagged
by `okf lineage --flagged`, every point of the request answered or left
out on purpose, the send gated, ledgers intact, spend under
the cap. `--mode scripted` (the default) needs no model and runs in the
test suite; `--mode ai` plays the people, the agents and a judge on
Claude Sonnet 5.6 at medium effort (5.5 before v3.3.2), with a spend cap per run.
`summary`, `series` read saved runs. Everything a person does goes
through **the contribution gate**: deterministic code that refuses a draft
resting on a member's own brain, an unshared or another member's record,
copied private words, a claims file that fails its shape rules, a source
that stands on a claims file and does not say which claims it took, or
anything that would leave the team brain invalid. It holds every figure in
the proposal to the claims it takes, as it does the deck's, and a claims
file to its owner. A scripted run says that the rules hold; it says nothing
about agents, because every answer in it was written in advance.

**A four-brain sample** (`docs/sample-mesh-proposal/`): the proposal
sample split into a team brain and three person brains, linked both ways,
each person with shared evidence, a private marked record and an agent.

**A deck three brains make.** The team's editor turns the signed claims
into a slide deck that is a file in the team brain, built to the format
the sales lead keeps as a record of hers. The gate refuses a deck when a
figure or a date on a page is in no claim that page rests on and in no
record behind one. When a fact changes, lineage names the pages that rest
on it, its owner updates the claim and signs again, and only those pages
are redone. `pnpm mesh-harness pdf <run>` prints it.

**The README makes its own case.** Why the engine builds work from claims,
arguments and evidence is now written as one: the claim, what nuclear,
aviation and medical device regulators say about the same three parts, the
argument, and the limits.

**Watching a run.** `pnpm mesh-harness serve` shows a saved run, or one that
is still going, on three pages: Progress and Proposal, which replay it on
one clock, and `/deck`, where a click on a figure opens the claims, records
and people behind it. `pnpm mesh-harness record <run>` films the first two.

**Mail that is HTML where its plain text belongs (v3.3.4, #28).** Some
mailers put the whole HTML document in the plain-text part. It was served as
it was, tens of thousands of characters of styles and tracking addresses,
because its markup outweighed the HTML part it was compared with. A document
there is converted now, and text around it is left as written: only a document
counts, never an address in angle brackets or a tag somebody writes about.
Link addresses over 120 characters are shortened to where they lead. The
`Body:` line says both. Redaction runs first, over the whole document and the
whole address, so no number it hid before shows now.

**The files of a read-request divide the budget (v3.3.4, #28).** It was first
come, first served: two long files took most of the 32,000 characters, the
third was cut and the fourth refused. The short ones come whole now and the
long ones get an even part of the rest. A part under 400 characters is a
refusal, by name.

**A plain no is an answer (v3.3.4).** `okf claims answers` says when an output
speaks of an open point from a claim that does not name the point on its
Serves line: `no claim says it answers it; proposal.md speaks of it from Q11`.
It is a lead, and no verdict changes. The claims skill said to name a point
only when the claim would satisfy the person who asked, so a claim like "46
weeks, not the 30 asked" named nothing and the point read as missed. It now
says that a no, or a yes with conditions, answers a point when the claim says
plainly which. Found by the multiplayer harness, whose sales lead is now shown
such a claim and can have it name the point.

**The token in a sign-in link is taken out (v3.3.5, #29).** "Was
this you?" and "reset your password" links act on an account with no further
sign-in, so the address is a credential, and an agent that is shown it could
copy it into a report. In every Google text that is redacted (mail, calendar,
Drive) a long random string in an `https://` address now goes, whatever the
address says, and so does the value of a parameter named for a credential
(`token`, `ticket`, `code` and the like) and a signed token (JWT) anywhere. In
an address that speaks of signing in, verifying, resetting or inviting, short
ones and one-time codes go too. `[token redacted]` stands in its place, and
where the address leads stays. The usual links to Google documents and
folders, commits, messages, calendar entries and meetings are left alone. It
reads shapes and proves nothing: a token that reads like words, or a short one
in an address that says nothing of what it does, gets through, and the id of a
page or a document on a site it does not know is lost.

**A cited sentence is whole again (v3.3.5).** With web search on, the API
returns an answer in one text block per citation, and the pieces were joined
with a line break, so reports broke in the middle of sentences. They are
joined as they are now. Only what an agent wrote with web search was affected,
and only its line breaks.

A whole harness run on this line (76 calls on a subscription, none failed)
passed 16 of 21 checks: an agent had renamed a member's claims file, and
nothing after that found it. The harness tells the agent and the person what
they lacked now, and that step played again came out right three times of
three; no whole run has been made since.

**The harness on a subscription or on an API key (v3.3.3).** Real-model runs
go through the Claude Agent SDK, on either login: `--harness
claude-agent-sdk` (`CLAUDE_CODE_OAUTH_TOKEN`, a Claude plan's limits) is the
default, and `--harness claude-agent-sdk-api-key` (`ANTHROPIC_API_KEY`, API
credits) is what a run is on when there is no token, or when asked. One never
stands in for the other: a missing credential or a wrong name stops before
anything starts, a plan's limit ends the run (before paid extra usage, on an
account that has it), and the run's first line and its report say who pays.
`check-key` tries every login there is. The model gets its prompt and nothing
of the machine but the date: no tools, files, saved session or memory, and no
variable of a Claude Code session the run was started from (the first try
told it the signed-in user's e-mail address). A harness that can open files
is refused. Two real runs on a subscription, 123 calls and none failed: one
played to the end (20 of 21 checks), and one, on this code, stopped at the
default cap of $6, which is $10 now. The key has been tried on single calls
this way, and on full runs by the direct API (`anthropic-api-key`, still
there by name).

An option the harness does not know is refused now, and used to be ignored. A
run whose agents fail twice running on the same error stops. A judge that
failed is reported as that, and not as a score of 0.

In the engine, for anyone on the two Agent SDK harnesses:

- **Fixed: `claude-agent-sdk` returned an API error as the agent's report.**
  The SDK calls a refused request ("Credit balance is too low") a success;
  the run fails now, with that text.
- **Fixed: a credential with a line break or a curly quote in it was
  repeated whole in the error message**, and so in whatever kept the message.
  The Agent SDK and the `anthropic-api` harnesses refuse one without
  repeating it. A line break at the end is still fine.
- `claude-agent-sdk` refuses a run the SDK reports as on `ANTHROPIC_API_KEY`,
  as `claude-agent-sdk-api-key` already refused one that was not.
- Both pass on an agent's `effort:`.

**Claude Sonnet 5.6 (v3.3.2).** It is the default of the `anthropic-api`
harnesses, of a new local brain, of the multiplayer harness and of the
`sonnet` name in opencode artifacts. The price is that of 5.5. Thinking
cannot be turned off on it, so when thinking uses up the whole output
budget the retry asks for low effort and twice the room. It asks for the
fallback on a declined request, as 5.5 does. Opus 5.6 gets the same
handling. And a thinking event that carries no text can no longer write
"undefined" into a block that is sent back: a precaution, none was seen.
Checked with real calls on an API key: a plain answer, a web search, and a
reply with thinking sent back as the adapter rebuilt it. Not checked on a
subscription token, and no full multiplayer run has been made on it.

**Testing multiplayer AI with AI, written down (v3.3.1).**
[docs/testing-multiplayer-ai.md](docs/testing-multiplayer-ai.md) says who
plays what in a run, what code decides, what each of six ways of testing
found that the others had passed over, and what none of them shows.

**A claims file is for producing something, not for logging (v3.3.1).** A
call, a decision or a changed number is evidence as it stands, with its
date and where it came from; claims and their arguments come in when a
proposal, a return or a filing has to be made. The engine never asked for
more than that, and a test now holds it. The lineage page, the samples, the
claims skill and the rules `init` writes for a new brain all say so.

**The first two commands work on a fresh clone, and GitHub shows it.**
`pnpm install` failed on pnpm 11 and newer, which stop over install scripts
nobody has allowed, and `pnpm verify` failed everywhere until the two
Workers' own packages were installed by hand, which no page said. Both are
fixed, and a workflow types the same two commands on a clean machine on
every push (Node 20 with pnpm 10, Node 22 with pnpm 12), plays the scripted
harness, validates every sample brain and builds.

**Engine.**

- `okf claims answers` reports what opens with a number and gave no point,
  and the answer is then "cannot tell" (exit 2). It does not know every way
  a request can be numbered, so a request may name its points itself
  (`x-animamesh-points`): those are what is counted, and it settles what a
  date or an ISO number is. `okf claims plan` says when a request has any
  it cannot count.
- A claim retired on a line under it (`Retired: 2026-05-03, <why>`, as the
  claims skill writes it) is retired; it used to count as part of the
  claim's Serves line and went on answering its point.
- A draft-request block nobody could read is reported and recorded in a
  scheduled beat too, and one only named in a sentence is not counted.
- `effort:` with a value the model has no word for is a warning from
  `validate` (`animamesh/agent-effort`), and the retry with thinking off
  stays at `high`, which is as far as the API allows there.
- `effort:` in an agent's frontmatter is passed to its provider; the
  anthropic-api harnesses send it as `output_config.effort`.
- A brain link may set `readChars` (1,000 to 200,000), its own reading
  budget for the `brains` source (default 30,000).
- A draft-request whose content folded its opening frontmatter fence into
  the block's separator gets the fence back (`restoreFrontmatterFence`),
  and the prompt says the two `---` lines are separate.
- A direction reply over the chat limit is cut at a paragraph or sentence
  and says so (`clipReply`); the run's report keeps the whole text, and
  the prompt names the limit. It was sliced mid-word.
- A `draft-request` fence the parser cannot read is reported in the
  reply's "Not written" line (`unreadableDraftBlocks`): an agent that
  believes it wrote a file is caught.

**Sign-offs at the gate.** A contributed file enters with exactly the
sign-offs the team brain already holds for it: no draft can bring a yes
nobody gave, or lose one somebody did.

**What the real-model runs found** (30 runs from 2026-12-20 to 2026-12-27,
about $2 to $6 each). Of the last four, with the deck and all 21 checks,
two passed every check with a proposal judged 6 of 10, and two were judged
7, which is the bar, and missed a check. No run has done both, so the goal
set for it (four good runs of five, twice) is not reached
(`ai-docs/2026-12-20-multiplayer-harness/04-real-model-results.md`, and
`02-run-log.md` for the 57 fixes). Runs on real models
failed for reasons scripted mode could not show:
agents that could not see their own earlier drafts, files shown to people
cut short with no marker, a reply sliced mid-word, a 12,000-character
replacement guard (v3.2.5) meeting claims files of 13,000, seed records
that contradicted themselves, people who read "contribute" as "sign" or a
draft as a send, and a private word carried into the team brain by a
person's own ask. Each was fixed where it belonged (engine, seed, agent
instructions, people, harness) and is logged. `rewrites_kept` now treats
a claim reworded, a number dropped or a footnote taken off in answer to a
review as the claims skill's deliberate change (reported, not failed);
losing a claim id or a source entry still fails. The last runs found that
`okf claims answers` took a number for ambiguous because another file cited
beside it had numbers of its own, and that an agent would not write out a
long file the engine would have taken: the prompt now says that a file
which is not there yet may be longer than one it replaces.

**Upgrade notes.** No bundle or ledger changes. v3.3.1 changes no rule and
no command: only docs, the claims skill's wording and what `init` writes for
a new brain. To move an agent to Sonnet 5.6, move `engine.ref` to v3.3.2
first and then set `model: claude-sonnet-5-6`: an older engine asks for no
fallback on it, and its thinking retry is refused. An agent with no
`effort:` thinks less after the move (5.5 defaults to `high`, 5.6 to
`medium`). Instances may add `effort:` to agents and `readChars` to links.
Run `export-local` to get the claims skill's new page on the request. A request recorded in a brain may
name its points (`x-animamesh-points`); without that, `okf claims answers`
says how many it could read. From v3.3.4 the prompt says that long files
divide the read budget, and an agent that asks for several long files gets
less of the first two and some of all of them; `export-local` again brings the
claims skill's new wording. Nothing else is required.

## [v3.2.x] - traceable memory

**Latest tag: v3.2.5 · 2026-12-20**

A brain is written by agents over months, and its facts change. v3.1 could
say what a concept was made from; it could not say *when* the fact under a
claim was true, whether it had changed since, or fold a pile of drafts into
something an agent can read in one go without losing that trail. v3.2
makes memory traceable over time.

**Dated facts that change in place.** A source of truth (a non-layered
`fact`, `reference`, `event` or `decision`, or anything cited as
`evidence`) carries its as-of `date`. A fact that changes is edited in
place: `date` moves forward and the old value goes into
`x-animamesh-history` (`{ as_of, was }`, append-only, checked by
upgrade-check U5). An edge records the date it relied on
(`x-animamesh-as-of`; `x-animamesh-read-at` for an external record), so
`okf lineage` flags "fact changed since cited" with the old value, and
`okf lineage --flagged` lists every flagged claim and what was built on it
(`--json`, `--strict` for CI).

**Dreaming, agentic first.** The `dream` skill folds notes tagged
`memory-layer: working` or `episodic` into one `memory-layer: semantic`
page per topic, retires them with a pointer forward (never deleting),
keeps every date, history entry, marking and footnote, and adds evidence
edges the notes lacked. `okf dream plan` lists what may be folded and what
never is; `okf dream check` is the deterministic gate (D1 to D17 plus the
upgrade gates U4 to U9): nothing deleted, every flag kept, originals and
dependents untouched, the page under the read cap. Lineage follows a
retired note to its page ("absorbed into"), and agents read the page
instead of the notes. The skill was built with skill-creator and measured
against a no-skill baseline on seven fictional brains, three runs each:
with the skill, every deterministic check passed on all 21 runs, each
dream kept under half the notes' words, and no run invented a fact;
without it, no run got under half
(`ai-docs/2026-12-12-v3-2-traceable-memory/06-dream-eval-results.md`).

**Skills in every brain.** `export-local` (and `init`, for a hub roster)
installs the engine's skills into `.claude/skills/`, stamped, and links
`.agents/skills` for Codex. The skill is plain files committed with the
brain, so it works wherever the brain runs, and its references alone are
enough on a machine that runs nothing new.

**Claims and multiplayer.** A claim is a footnoted sentence. Coverage
checks (warnings) on claims files, outward outputs (`okf.outwardTypes`) and
already-footnoted files; derived tiers (stated, sourced, inferred, with a
person's confirmation recorded) in `okf lineage --claims`; `okf credit`
rolls up who contributed; an actor check against `identity.members` (now
with `aliases`) and `identity.agents` patterns.

**Traces as files (opt-in).** `telemetry: { traces: "files" }` writes OTLP
JSON Lines next to the ledger: each run's spans from the ledger, and one
`execute_tool` span per Claude Code edit (session, tool, file, time; never
content). `okf trace <id>` prints one; `okf lineage` says which session or
run wrote a concept. No SDK, no network.

**Fixes that ride along.** The CLI waits for stdout to drain before it
exits, so a large `--json` report through a pipe arrives whole (it was cut
at 8 KB). `--help` after any command prints the usage and runs nothing.
`okf dream plan` and `check` refuse a folder that is neither a brain nor a
bundle. `okf migrate --to 3.2` never writes a key twice.

**Opt-in, and safe before it.** A plain pin bump changes nothing a brain
relies on: the v3.2 rules wait for the 3.2 marker that `okf migrate --to
3.2` sets on the root index, and until then the edit hook says exactly what
it said under v3.1.0 (tested). `validate` shows the new warnings by hand.
New brains start on the 3.2 rules.

**v3.2.1 - a page that fits its topic.** A dream page may hold 12000
characters, twice v3.2.0's cap. That cap is where the harness cuts a file
an agent reads, so the cut moved with it: one constant
(`DECLARED_READ_MAX_CHARS`, `src/okf/limits.ts`) now sets D16, declared
reads, on-demand reads (already 12000) and the concepts a linked brain
shares. A dream keeps at most half its notes' words, so a topic that
v3.2.0 had to split across pages now fits on one. Two fixes from the first
rollout: a stop inside a quoted label (`"Where is your studio? (Town)"`)
no longer ends a claim's sentence, so `okf lineage --claims` and the
claims checks see the whole sentence; and the run prompt names the engine
build that ran (`Running engine: anima-mesh v3.2.1`) beside the configured
pin. A brain on v3.2.0 moves its pin, runs `export-local` to refresh the
dream skill, and redeploys a cloud Worker so its agents get the longer
reads.

**v3.2.2 - a topic dreams once, after it settles.** A dream page is final,
so dreaming a topic that is still moving leaves fragments. `okf dream
plan` now labels each folder of candidates: **finished** (settled at least
`dream.settleDays` ago, 30 by default), **old** (over a year), **recent**
(inside the window, its event still ahead, or linked from `ops/focus.md`,
nags, the watch list or a calendar row dated today or later) or
**undated**. A topic settles on the later of its newest note's date and
its folder's date, never a git date. `--today` plans as of another day;
`--json` adds `timing`. The skill dreams finished and old topics and holds
recent ones, unless the person asked for that topic or it is clearly
over, with the reason in the log. On the first beat of each month the
hub's prompt lists the finished topics, and the hub gives them one line in
its brief. The check still gates lineage, not timing.

**v3.2.3 - lineage crosses a link, upward.** A source written
`brain://<id>/<path>` used to end at "outside the bundle": a person's
brain could cite a fact its company owns and never hear that the fact had
changed. `okf lineage` now follows such an edge through what the linked
brain **shares** with this one, with the flags a local edge gets
("upstream changed since", "fact changed since cited" with the old value,
"absorbed into" and "upstream changed via" after a dream there), a tree
that continues on the other side, and "built on it" entries from linked
brains. It reads only the exporter's own export view, the one an agent's
run reads: the link must be declared on both sides, markings win over
`share:`, and an unshared concept reads the same as a missing one and
never flags (tested, with a test that nothing unshared reaches the
output). Why a link was not read is said in fixed words, never in the
text of the failure. `--flagged` counts the edges into linked brains and
lists the ones that ended at the border; `--no-links` reads one bundle,
as before. `brains` now finds `brain://` references in frontmatter as
well as bodies.

With it comes a rule about direction: **a brain's lineage may rest only
on what every reader of that brain can open.** A person's brain may cite
the brains it is linked to. A shared brain (org, team, group) cites only
upward and never a member's own brain: what it needs from a member is
contributed as a copy, a concept in the shared brain with the member as
`author` and evidence everyone there can open. `validate` and the edit
hook warn (`animamesh/source-not-open`), and the `brains` section of a
prompt tells an agent which linked brains it may cite and which are
context only. The docs gain a second fictional sample, a founder's own
brain linked to the sample company (`docs/sample-brain-person/`): the
founder's plan is flagged across the link when the company's rate
changes, and the company keeps the founder's talk as its own fact, with
a claims file that names each claim's argument. No brain needs an edit.
A `brain://` edge is compared the way a local one is (its snapshot, or
without one its own concept's `generated.at`), so `okf lineage --flagged`
may show drift across a link that it could not see before.

**v3.2.4 - a claim is its own section, with its argument.** v3.2.3 said
in words that a claim needs an argument and that it is written in the
claims file. Nothing read it: to the engine a claim was any footnoted
sentence, so a file written as two claims reported three, the argument
counted as a claim of its own, and nothing said which part of the ask a
claim answered. Now, in a `type: claims` file, a heading that opens with
an id (`## C1. The claim`) and has a labelled line under it is one
claim, and those lines are its parts: `Evidence:` (footnoted, it sets the tier), `Argument:`
(why the evidence supports the claim), `Limits:` (how far it goes) and
`Serves:` (which part of the ask or which rule it answers; a footnote
there names the ask and is never support). `okf lineage --claims` prints
each claim by its id with all four. An output names the claims it took
with `x-animamesh-claims: [C1, C2]` on the source entry, which shows on
the lineage edge and as "used by" under each claim. Two warnings join the
v3.2 rule set: `animamesh/claim-incomplete` and
`animamesh/claim-not-found`. Every other file, and a claims file in the
older shape, reads exactly as before (checked: identical `validate`,
flagged report and per-file claims output on two real brains before and
after).

Most of the patch is not code. Writing an argument is judgment, and so is
judging one, so the engine ships a second skill, **`claims`**, installed
in every brain by `export-local`. It has four jobs: write a new claims
file, convert an older one (a numbered list, a table, prose) without
changing a claim's words, review one, and maintain one over time (what to
do when the lineage flags it, how a changed claim loses its sign-off, and
how each person in a shared brain signs for the claims that rest on their
facts, with a joint tax return as the worked example). The reviewer is a
second agent
that did not write the file; it opens every cited source, asks eight
questions of each claim and returns `holds`, `fix`, `narrow` or `cut`,
with good and bad examples to judge against. Code does what code can:
`okf claims plan` lists the claims files by shape, and
`okf claims check <path>` is the gate before the commit. Its rules K1 to
K10 say the shape is whole and that a rewrite lost nothing (every source,
footnote, claim id, claim sentence, date and number of the version
before is still there, each footnote is still on the claim that cited it
and no claim reads weaker, the rest of the frontmatter did not move, and
no earlier `verified` event still counts over rewritten text). It counts
and compares; it never says an argument is good, and its last line says
so. Both sample claims files are
converted, and the sample outputs name their claims.

The shape has a name and a history, and the docs now say so:
[docs/lineage.md](docs/lineage.md#where-the-shape-comes-from-assurance-cases)
places it beside safety engineering's assurance cases (claims, arguments,
evidence; Goal Structuring Notation; Toulmin's model under both), maps
each part across, says what is different here (small and frequent,
shared evidence that moves, a separate output, several people and their
agents, text) and when the rigor is worth it.

All of v3.2 is on one page with pictures:
[docs/lineage-explained.html](docs/lineage-explained.html), a
self-contained file to open in a browser, with five chains from the
sample brains to click through.

A third sample brain shows the part two samples could not: several
people's facts behind one output. `docs/sample-brain-household` is a
fictional household of two filing a joint return: each person's own
evidence, four claims, a second agent's review that caught a wrong
figure before anyone signed, both sign-offs, three outputs from the one
claims file, and one corrected wage statement. It is frozen at the
moment the correction arrives, so `okf lineage --flagged` names the one
claim on the old value and the three outputs built on it, and the tests
work the correction through on a copy: the claim clears, its outputs
flag, and both whole-file checks stop counting.

**v3.2.5 - what the agents reported.** Eight open defect reports, all
filed by agents from their own runs, came down to four faults. Each was
still in the code, each is fixed with a test that fails on v3.2.4, and
no brain has to change to take the tag.

- **A full Gmail read is the message** (#20, #21, #24, #25). A
  read-request for one message returned the plain-text part or, failing
  that, Gmail's preview of about 200 characters, with nothing to say
  which. Mail written by a system is HTML first: its plain part is often
  missing, a stylesheet line and a tagline, or invisible padding. Both
  parts are now read, and the HTML part is converted to text when it
  says clearly more: styles, scripts, hidden elements, invisible
  characters and link addresses are left out, words and line breaks
  stay. A part Gmail keeps apart is fetched, within bounds. A `Body:`
  line says which part the text came from, and when no part can be read
  it says NOT READABLE and labels what follows as Gmail's own preview.
  The conversion is one pass over its input, with a size limit that is
  said when it cuts, because anyone can send mail.
- **Redaction keeps up with it.** A message used to reach a prompt as
  its one-line preview; as a full text it has the lines of the page, and
  a rule that stops at a line break would let through a code its label
  sits one line above. So in mail the label rule is also run over the
  text as its preview would read it, and whatever it hid there is hidden
  in the full message. A number of 4 to 8 digits alone on its line near
  its label is redacted too, since mail sets a code in a block of its
  own, as is "123456 is your verification code". For every redacted
  source, an invisible character inside a number no longer hides it from
  the rules, and the inbox listing and a calendar description are
  redacted before they are cut, not after.
- **A read-request keeps what the agent wrote** (#22). The block is YAML
  and a file name is not: an unquoted name with a comma in it became two
  list items and neither named a file. The same code dropped in silence
  an all-digit message id (a number) and a name with a colon in it (a
  mapping), and a path that started with `*` ended the run. Items now
  keep their source text, a split name is put back together when its
  pieces alone name nothing (never past the jail, and as one request
  against the cap), anything that is not a path is refused by name, no
  block can make the parser throw, and the prompt's example is quoted.
  One cabinet listing now serves a whole round of reads.
- **A file or subfolder with its own `reads:` entry is read there,
  once** (#19). A folder read shows 20 files in path order, so the last
  subfolder was always the one cut, and a file declared by name was
  shown twice and then listed as left out. A folder now skips what has
  an entry of its own, in either order of declaration, and its notice
  counts only what is really left out. That makes the cut the concept's
  to set: a subfolder a role cannot work without gets an entry and with
  it 20 slots of its own, and the rest of the folder shares the folder's.
- **A draft write only replaces what a run could read whole** (#23,
  #26). A draft-request is a full replacement, a run is shown at most
  12,000 characters of one file, and a draft may be 48 KiB. An agent
  given the first part of a long draft could only update it by dropping
  the rest unseen. That write is now refused in code, on every harness,
  and ledgered, and the file is left as it was; the prompt says so
  beside the cut. A refusal is said where it will be read: in a
  direction's reply, at the top of a beat's report ("Drafts refused this
  run"), and as a "Not written" line in the brief. New drafts, and
  drafts that fit what a run is shown, are written as before.

The four fixes were read twice by reviewers that wrote none of them, and
the mail conversion was then checked a third way. The first review found
eleven things, among them the `*` path that ended a run and a one-time
code that got past redaction once HTML was converted. The second found
that the fixes for those had broken other mail (an element with no
closer took the rest of a message with it) and left the code rule short
of how codes are laid out. Reading the next fix against whole mail
bodies, not one tag at a time, found a template layout coming back with
no text at all, and comparing a full read with its old preview found a
code the preview had hidden. Every finding is fixed and is a test:
`test/mail-shapes.test.ts` pins ten whole mail bodies to the text a
person reads off them, and one test holds that a full message hides
every number its preview hid.

What an operator will notice:

- An agent can no longer rewrite an existing draft longer than 12,000
  characters. It continues in a new file, and the report and the brief
  say when a write was refused.
- A folder read no longer repeats files that have their own `reads:`
  entry. A role that needs every record of one subfolder should be
  given an entry for it.
- A full message read is longer than it was, because it is the message,
  and a short number alone on its line near the word "code", "PIN" or
  "verification" is redacted from it.
- Not checked against a real mailbox: the mail tests are bodies written
  by hand in the shapes real senders produce. A read that still comes
  back short will say why on its `Body:` line.

The heartbeat Worker bundles all of this, so a brain on the cloud tier
gets it when its Worker is redeployed at the new pin. No binding,
variable or secret changed.

A fourth sample brain, `docs/sample-brain-proposal`: a fictional team
of three, each guiding their own agent, answering a client's request
for proposals to rebuild a large website (20,000 pages, 300 web
components and 70,000 assets). It is about why several people work on
one thing: a sales lead, an account lead and a technical architect
each hold evidence the other two do not. Each puts in what they hold
under their own name, a folder per person and one fact to a line (185
facts in 26 records), and the client's request is recorded and cited
as evidence too. Most claims stand on one person's records, two stand
on two people's, and each of the three has one that rests on their
own word. The price and the date are built on a claim in another
owner's file, and three more claims say what the proposal argues, so
the sample shows claims built on claims on the engine as it is:
`x-animamesh-claims` on a claims file's source, a checked working,
and `inferred (confirmed by ...)`. Each owner's files are reviewed by
another member's agent. The reviews find a launch planned inside the
months in which the client lets nothing go live, and a date worked
out from last year's team size; one challenged claim is answered with
new evidence and reads `sourced` where it read `stated`. Text reused
from last year's proposal is cited as `prior` on a `Reused:` line
with the reason it still applies. The proposal is one concept that
cites its six sections, so `okf credit` and `okf lineage` answer for
the whole of it. The sample is frozen as the client's answer raises
the page and asset counts: `okf lineage --flagged` names the estimate
and exactly the files built on it, and the tests work it through on a
copy. Dreaming sits in the background: last year's notes are one
page. A mind map goes with it, drawn from the same figures:
`docs/proposal-mind-map.svg` builds itself once, and
`docs/proposal-mind-map.html` steps through it and shows each claim's
evidence, argument and limits in the words of the files. A test holds
what the page shows for each claim to the sample: its words, the facts
under it and the lines into it. No engine code changed.

### Upgrade from v3.1

The full procedure is [docs/upgrading-to-v3.2.md](docs/upgrading-to-v3.2.md):

1. Move `engine.ref` to the latest v3.2.x tag (`v3.2.5`). Nothing changes yet.
2. `okf migrate --to 3.2` (dry run), then `--write`: dates what it can from
   file names or `generated.at` (marked inferred), adds edge as-of dates,
   sets the marker; holds the marker while anything needs a person.
   `validate` 0 errors, `okf upgrade-check --since HEAD` no FAIL.
3. Add the v3.2 convention lines to the brain's `CLAUDE.md`.
4. `export-local` to install the skills; commit them with the brain.
5. `okf hook install` to refresh the edit hook.
6. A brain with a cloud tier: redeploy the Worker from a clean checkout at
   the tag. No binding or secret change.
7. Before a first dream, tag supporting notes `memory-layer: working` or
   `episodic`, in their own commit.

## [v3.1.x] - checked as you write

**Latest tag: v3.1.0 · 2026-12-06**

A session learned the OKF conventions from its instructions, a short form
with a link to [docs/okf-v0.3.md](docs/okf-v0.3.md), and heard about a
mistake only when someone ran `validate`, often at commit time and long
after the edit. v3.1 moves the validator to the moment of the edit.

**The edit check.** `anima-mesh okf hook install --instance <brain>` adds a
Claude Code `PostToolUse` hook (Edit, MultiEdit, Write) to the brain's
`.claude/settings.local.json`. After each edit it finds the brain from the
file's own path, validates the bundle and, when the file just written has
problems, hands the session the rule, the message and a pointer to the
conventions (exit 2). Everything else stays silent: a clean file, a file
outside a bundle, input it cannot read. A failure of the check itself exits
1, a non-blocking hook error, never a finding. It reports only the file
just written, so another writer's work in progress elsewhere in the bundle
does not interrupt the session; `validate` remains the gate before a
commit.

**Per machine, by design.** The hook command names this machine's node and
this engine checkout by absolute path, so it lives in the git-ignored local
settings file, never in a committed one, and does not depend on the PATH a
desktop app gives its hooks. Install merges into the existing file
(permissions and other hooks stay), replaces its own earlier entry, refuses
settings it cannot read, warns when the file is not git-ignored, and ends
with a smoke test that runs the installed command the way Claude Code does.
`okf hook remove` takes out only its own entry. The hook runs a dedicated
entry, `src/okf-hook.ts`, rather than a `cli.ts` command: it loads only
what the check needs (about 0.2 s on a 200-concept brain), and a hook left
pointing at an older checkout fails as a plain non-blocking error instead
of answering every edit with usage text. On Windows the command is written
for Git Bash and PowerShell alike (untested there; the smoke test runs on
macOS and Linux).

Laptop-only: the check is outside the Worker import graph, so the
heartbeat Worker's bundle is the same as v3.0.x and a pin bump to v3.1.0
redeploys identical code. Cloud agents write reports and drafts, never
concepts.

### Upgrade from v3.0

A pin bump: move `engine.ref` to `v3.1.0`. No bundle, ledger, binding or
secret change. Then, on each machine that edits the brain with Claude Code,
run `pnpm cli okf hook install --instance <brain>` from the engine checkout
and check that `.claude/settings.local.json` is git-ignored. A brain in a
synced folder installs it after the upgrade's gates pass
([docs/upgrading-to-okf-v0.3.md](docs/upgrading-to-okf-v0.3.md#brains-in-a-synced-folder-no-git)).

## [v3.0.x] - OKF v0.3, and lineage a brain can follow

**Latest tag: v3.0.4 · 2026-12-06**

A major, chosen with the operator. OKF moved to its own organization
([open-knowledge-format/open-knowledge-format](https://github.com/open-knowledge-format/open-knowledge-format);
the GoogleCloudPlatform repository was deprecated on 2026-11-18) and
released v0.3, which makes v0.2 precise and changes how a consumer reads two
existing values. Every brain becomes a v0.3 bundle, and the engine adopts a
medium-level lineage convention on top. It is a major version because the
engine now reports different things about the same files: some concepts
drop a trust tier, some paths resolve differently, and an untyped Markdown
file in a brain is an error. No file changes until the operator runs
`okf migrate`, and the engine reads v0.2 bundles best-effort meanwhile.

**Trust counts only checks of the current text.** A `verified` event is
current when its `at` is at or after `generated.at` (SPEC §5.3); only
current events give the tier. When an agent rewrites a fact a person
checked, the person did not read the new text, so the fact is not
human-reviewed until someone checks again. `okf trust` lists concepts
"verified only before their last change", and agents see the count in
their *Knowledge trust* section. An event needs both `by` and `at`. A
`generated` whose `at` cannot be read makes no event current (the safe
direction).

**Paths resolve from their own folder.** A path field (`resource`,
`sources[].resource`, `superseded_by`, `computation`) without a leading `/`
resolves from the file's directory; `/x.md` is the bundle root (SPEC §6).
Bundles that still declare 0.2 keep the root fallback (§12.1), flagged as
`okf/path-field-root`. New `okf/path-field` warns on `.md` targets that do
not resolve. A target outside the bundle root is external and is never
checked on disk (the disk link checker used to look).

**Lifecycle and metadata.** `superseded_by` names a deprecated concept's
replacement; agents see it next to each deprecated concept. An unknown
`status` is no longer read as stable: it has its own bucket and is left
out of current knowledge. A date alone is a valid timestamp (UTC
midnight); `generated.at` and `verified[].at` warn
(`okf/datetime-precision`) because they are compared. Any `<scheme>:<id>`
actor is valid (`team:`), and only `human:` is human. One mapping where a
list is expected is a one-item list; empty values read as absent. The root
`index.md` may carry `title`, `description`, `license` and `x-*` keys
(SPEC §8.1); `init` writes a title and a description, the agent card reads
the title.

**Extension keys.** OKF promises never to define a key starting with `x-`.
New AnimaMesh keys are `x-animamesh-*`; existing house keys are not renamed.
Writers keep keys they do not know: `brains sync` now keeps `x-*` keys on
a materialized constitution, which it used to rebuild from a fixed list.

**Lineage, medium and opinionated.** A `sources` entry that points at
another concept is already a derivation edge. `x-animamesh-role` on the
entry types it: `intent` (what the principal asked for), `evidence`,
`prior` (an earlier version) or `guidance`. Edges point backward only, so
immutable records are never edited because something was built on them.
An optional `last_modified` on the entry snapshots the source's
`generated.at` when it was read, and `anima-mesh okf lineage <path>`
flags the edge "upstream changed" when the source is rewritten later.
Replaced drafts are `status: deprecated` + `superseded_by`. Per-claim graphs,
hashes and pinned commits are deliberately out. See
[docs/okf-v0.3.md](docs/okf-v0.3.md#lineage-medium-and-opinionated); the
sample brain carries a worked chain.

**Conformance.** `okf/frontmatter-missing` and `okf/type-required` are
warnings in every profile (a `.md` without them is not a concept, SPEC
§3.2). A brain adds `animamesh/untyped-md` (error; a bare README, AGENTS,
CLAUDE, SKILL or CONTRIBUTING file may stay) and `animamesh/store-path`
(warning, disk-backed validation only: a document-store file named without
a scheme now reads as a missing bundle path; write
`onedrive:Legal/letter.pdf`). Unknown lineage roles, and a role put on a
concept instead of an edge, warn (`animamesh/lineage-role`). A
verification whose `by` is not an actor is ignored. Dot-files are not part
of the bundle.

**`okf migrate`** takes v0.1 and v0.2 bundles to v0.3 in one pass. It keeps
the root bundle metadata (it used to replace the root frontmatter), adds
`/` to bare paths that resolve only from the root, and holds `okf_version`
at 0.2 while any path is ambiguous or frozen, so the fallback keeps working.
It never edits `verified`, `generated`, timestamps, constitutions,
`immutable: true` or `mirror-of:` files (it reports them as `frozen`), and
keeps a byte-order mark and CRLF. A path rewrite is re-read and refused if
anything else would change. It reports verifications v0.3 no longer
counts, store paths, paths that point outside the bundle (sibling
repositories, repository-root paths, home folders), and deprecated
concepts without a replacement. `--check` exits 1 while a rewrite or a
path is pending; trust judgments never block it.

**v3.0.1 - an upgrade proves itself.** The first brain upgraded on v3.0.0
needed hand-made scripts to show its gates held and what agents would read.
Both are commands now, so an upgrade can be run and proved by an AI
session nobody watches:

- `anima-mesh okf upgrade-check --since <rev>` compares the bundle with
  the bundle at the baseline commit (read from git, working tree
  untouched) and runs twelve gates (U0-U11): a real pre-upgrade baseline,
  version, nothing pending in migrate, validate, no concept lost,
  verification history append-only (every new check listed), `generated`
  never removed, moved backward or moved on a trivial edit (and content
  changed without it flagged), tiers moving only for a reason (the
  baseline read by its own version's rule, so v0.3 drops show), frozen
  records untouched, replacements resolving, typed lineage on new
  decisions, a log that only grows. Key order never reads as a change.
  FAIL exits 1; WARN is a judgment to record.
- `anima-mesh prompt <agent> [--section <heading>]` renders an agent's
  exact prompt offline: a fake model, no credentials, no network, every
  write held in memory (`OverlayStore`).
- The *Knowledge trust* section resolves `superseded_by`, so a
  folder-relative value reaches the agent as a bundle path.
- Agents are told the lineage roles: one operating rule for proposed
  records and deliverables, and one line for agents that write drafts.
- `okf migrate` adds an optional `descriptor-path` hint for a source
  written in words that looks like a store path, so it can get a scheme.
- The runbook gains Step 4, *prove it* (the gates, the prompt check, an
  independent review, one watched beat), and a copy-paste prompt for
  running the upgrade with an AI agent.

**v3.0.2 - an upgrade without git.** A brain in a synced folder has no
commit to compare with, so `okf upgrade-check` could not prove its
upgrade, and the runbook assumed a repository at every step.

- `anima-mesh okf upgrade-check --baseline <folder>` runs the same twelve
  gates against a copy of the brain (or of its bundle) taken before the
  upgrade, with no git and no tar. It refuses the live brain, a folder
  inside it and a folder around it. `--since` in a folder outside any git
  repository now says to use `--baseline`.
- `okf migrate --write` and `okf iso-dates --write` write each file
  atomically (a temp file, then a rename), like every other engine write
  since v2.3.7, so a sync client never uploads half a file.
- The runbook gains *Brains in a synced folder (no git)*: hold the other
  machines and pause syncing, copy the folder as the baseline, prove the
  upgrade, then resume, with a way back at each point. The prompt for an
  AI session branches on `storage.kind`, the rebase advice names the new
  baseline, and a short list of lessons from the first upgrades says where
  the upgrade record goes (not `events/`, which every prompt carries) and
  how to prove a redeploy.

No runtime change: Workers, the hub and agents behave as on v3.0.1 (the
heartbeat Worker's bundle builds byte for byte the same). A brain pinned
to v3.0.1 needs no new pin and no redeploy.

**v3.0.3 - verify without git.** The runbook asks a machine with no git to
run `pnpm verify`; the one test that needs git now skips there instead of
failing. The synced-folder rollback replaces `bundle/` instead of copying
over it, so files the upgrade added go too (rehearsed). Tests and docs
only.

**v3.0.4 - lineage, written down.** [docs/lineage.md](docs/lineage.md):
why a brain shows its work, and the shape that works for anything that
leaves it: sources of truth, then claims, then the output, recorded with
the v0.3 lineage convention as it stands (no new field). It leads with a
still and carries a 22-second animation of one sentence traced back and
one source changing. The sample brain gains the chain it is drawn from:
the Harborlight follow-up draft (the output), written only from new audit
claims (`type: claims`), which cite the records about both sides. Docs
and sample brain only.

### Upgrade from v2.4

Read [docs/upgrading-to-okf-v0.3.md](docs/upgrading-to-okf-v0.3.md). In
short: move every writer's `engine.ref` to `v3.0.2` (cloud Workers too,
then redeploy; a git brain may stay on v3.0.1), run `okf migrate` as a dry
run, work the needs-judgment list, `--write`, validate, prove it with
`okf upgrade-check --since <baseline commit>` (a brain without git:
`--baseline <copy of the folder>`) and `prompt`, and record the upgrade in
the bundle log. Tier drops are re-checked or accepted, never repaired by
editing timestamps. No Worker binding, secret or ledger change.

## [v2.4.x] - Brains anywhere: git, OneDrive, Google Drive

**Latest tag: v2.4.0 · 2026-10-27**

2.4 makes a brain portable. The same engine, conventions and agents run a
brain kept in git, or in a folder a sync client keeps on every machine
(OneDrive, SharePoint, Google Drive, Dropbox), for teams and enterprises
that have a drive but no git. It completes the line 2.3.5 and 2.3.6 began
for working brains: the focus file, the three-line brief, local mode and
the working agreement every brain carries.

**Synced storage.** `init --storage synced [--provider onedrive|google-drive|dropbox]`
writes `"storage": { "kind": "synced", "runner": <machine> }`. A sync client
never merges, so the engine handles its edge cases in code:

- **One ledger shard per machine** (`ledger/actions.<machine>.jsonl`).
  Reads merge the base file, every shard and any conflict copy of them,
  drop exact duplicate lines and order by time, so history never splits
  and nothing is rewritten. A machine reading another's shard sees its
  runs and does not repeat them.
- **One runner.** Only `storage.runner` runs `heartbeat`; other machines
  refuse unless `--force`. The machine id is `ANIMAMESH_WRITER`, else the
  first label of the host name (stable across networks).
- **Conflict copies are named, not loaded silently.** OneDrive's
  `name-MACHINE.md`, Google Drive's `name (1).md` and Dropbox's
  "conflicted copy" are warnings in `validate`, errors in `doctor`, and a
  P2 line in the hub's brief until merged. A conflict copy of an approval
  can never bring "pending" back over a decision.
- **Atomic writes everywhere.** Reports, concept writes and approvals go to
  a temp file and are renamed into place, so a client never uploads half a
  file. This applies to git brains too.
- **Cloud-only placeholders are loud.** Only "does not exist" reads as
  missing; any other read failure stops the run with "make the folder
  available offline", instead of letting an agent report a fact as absent.
- **Names that sync everywhere.** `validate` warns on names Windows,
  OneDrive or SharePoint refuse, case-only twins and paths over 200
  characters. Byte-order marks no longer hide frontmatter.

**`anima-mesh doctor`** checks a brain where it lives: storage kind against
the actual folder, the runner and machine id, things that must not sync
(`node_modules`, `.git`, symlinks, `.env` secrets, Office lock files),
every file readable now, an atomic write, conflict copies and names
brain-wide, and the ledger's shards. Tested live on macOS against Google
Drive for desktop and OneDrive, including a simulated second machine; see
[docs/storage.md](docs/storage.md).

**Upgrade:** nothing required for git brains; redeploy the heartbeat Worker
to pick up the storage note and BOM handling. To move a brain to a drive,
follow [Moving between git and a drive](docs/storage.md#moving-between-git-and-a-drive).
Local mode and synced storage are independent and combine: `--local
--storage synced` is a brain that never leaves the organization's drive.

**One brain per boundary (main, untagged, 2026-10-30).** Docs and the
scaffold now say plainly when to start a brain: one for a person, one per
organization whose knowledge belongs to it, one per group of people who
share work. Every project, client and side effort is a folder in the brain
it belongs to, and big files stay in the file cabinet. `init` writes the
rule into the constitution and the working agreement; the sample brain's
constitution carries it as an amendment;
[layered-brains.md](docs/layered-brains.md#when-to-start-a-new-brain-rarely)
has the table and a new diagram; the setup skill checks before scaffolding.
No runtime change, so no tag: existing brains add the rule to their own
constitution by hand.

**v2.4.1 (2026-11-08) - ISO dates in names.** Dated files and folders read
`2026-10-30-slug.md` (a month alone is `2026-10`), the same `YYYY-MM-DD` as
the `date:` metadata and the log headings, never the compact `20261030`.
`init` names its first event that way and writes the rule into the working
agreement; [memory-layout.md](docs/memory-layout.md#dates-and-evergreen-records)
and the setup skill say it; the sample brain is renamed.
`anima-mesh validate` warns on compact dated names
(`animamesh/iso-date-name`). `anima-mesh okf iso-dates [--write]` renames
them across the whole instance and rewrites every reference: links,
backticked paths, agent `reads:` and `resource:` entries, reports and
generated agent artifacts. It replaces only the exact names it renamed,
never a blind 8-digit search, so IDs and timestamps stay put; it never
touches the ledger (append-only, and it lists no memory paths) or
`local-only/` (v2.4.2: frozen local material the engine never reads); it refuses
on any name clash; it reports compact mentions it cannot resolve (a linked
brain's file) for a hand fix; and it adds a log entry. Reading still
accepts both forms.

**Upgrade:** pause the brain's beats and other sessions, bump the engine
ref, run `anima-mesh okf iso-dates <instance>` (dry run), read the map, then
`--write`, `anima-mesh validate`, `anima-mesh export-local` if the brain has
local agents, and commit. On a synced brain, close the other machines first
so the drive does not make conflict copies.

## [v2.3.x] - Slack: the persona in a group setting

**Latest tag: v2.3.6 · 2026-10-27**

**Local mode, the standards pack, and a focus that links out (v2.3.6).**
`init --local` scaffolds a brain whose knowledge never leaves the machine:
`"mode": "local"` makes the engine refuse, in code, chat and mail
delivery (console only), network read sources (Gmail, Calendar, Drive,
OneDrive, remote docs, remote linked brains), web search, public engine
issues (drafts only), the cloud tier, `github:` remote instances, the
Slack listener and Google consent; `validate` errors on a local config
that reaches out. The model call is the one remaining network path. Every
`init` now writes `CLAUDE.md` and `AGENTS.md`, the working agreement for
any assistant session in the brain (focus first, OKF v0.2, the layout, the
log, the constitution), with the local boundary added for local brains.
The focus links out: records linked under Top of mind are inlined for the
hub, so moving an item in or out of focus changes what the hub reads in
full. The sample brain delivers to the console and runs a full heartbeat
with no setup. See [docs/local-only.md](docs/local-only.md).

**Upgrade:** nothing required. To make an existing brain local, follow
[Converting an existing brain](docs/local-only.md#converting-an-existing-brain).

**Focus, and a brief you can read in three lines (v2.3.5).** A brain now
says what matters in `ops/focus.md`: top of mind, secondary, tertiary,
areas that stay quiet unless a stated exception fires (a tax deadline, a
legal notice), and topics that are hands-off because another session owns
them. Every agent reads it first, every run. The hub's brief has a fixed
shape (`## Brief`, `## Also`, `## Detail`), and delivery enforces it in
code: the notification is at most three lines, the thread holds at most
eight one-line items and a link to the full report, and the detail never
leaves git. The principal moves the dial from chat with `focus-update`
(L3 whitelist); scheduled beats never apply one, and in a shared channel
only `direction.focusEditors` count. Nags follow the focus, with a
`## Snoozed` section for nags set aside. `init` scaffolds a focus
template. See [docs/focus.md](docs/focus.md).

**Upgrade:** redeploy the heartbeat Worker. Add `bundle/ops/focus.md`
(copy the sample's), add `focus-update` to the hub's whitelist and your
chat user id to `direction.focusEditors` if you want to change it from a
shared channel. `delivery.format: "full"` keeps whole-report delivery.

**Memory is two tiers deep: a year or a topic (v2.3.4).** The memory
layout default is now an area, then a calendar year for time-sensitive
memory (`events/2026/`, `decisions/2026/`, a talk's year) or a topic for
evergreen memory, then at most one more level, such as one talk's
workspace. Dated records use `YYYYMMDD-slug.md`; each folder carries a
local index and the root index is an area map. `validate` warns, never
errors, on concepts more than three folders deep (`animamesh/layout-depth`)
and on decisions or events outside a year folder (`animamesh/layout-year`).
`init` files its first event under `events/<year>/`, and the sample brain
follows the layout. Recent events are now ordered by the date in their
filename, so year folders and mixed `2026-10-27-`/`20261027-` names stay
chronological, and `events/index.md` is no longer mistaken for the newest
event. Directory `reads:` skip `index.md` and `log.md`, so local indexes
never take a record's place in the bounded inline budget. See
[docs/memory-layout.md](docs/memory-layout.md).

**Upgrade:** redeploy the heartbeat Worker so recent events read year
folders correctly, then reorganize at your own pace; flat bundles stay
valid. Map old paths to new ones, repair links and agent `reads:`, and
leave reports, the ledger and log prose untouched.

**Read-only Drive search and image inspection (#18).** Agents declaring
`google-drive` can search file/folder metadata across all modification
dates, follow folder ids, and inspect explicit image requests with vision
providers. Beats and directions share four bounded retrieval rounds,
eight requests, 32K text characters, and two images of at most 4 MiB each.
Recent listings expose their window, pagination, and incomplete searches.
Inputs remain `drive.readonly`; image bytes are ephemeral, and subsequent
model text is redacted before storage. Verified with an agentic cloud
direction that searched older files, inspected one image, committed its
evidence, and replied in Slack. No private filenames, ids, or payloads are
included in this release record.

**Upgrade:** redeploy the heartbeat/direction Worker from this patch and
update the brain's engine pin. Existing `GOOGLE_READ_*` credentials and
the agent's `context-sources: [google-drive]` grant are sufficient; no
scope expansion or re-consent is needed. Other agents retain one retrieval
round. See [request formats and budgets](docs/layered-brains.md#search-older-drive-files-and-inspect-images).

**Core brain feedback setup.** `init` includes a shared
  `ops/engine-feedback.md` runbook in every brain kind, and both hub
  templates read it. The sample brain and setup guidance cover the narrow
  L3 `defect-report` grant, configured engine target, dedicated runtime
  credential, privacy review, and filed/drafted/denied evidence. New hubs
  still start at L1. Existing brains can adopt the runbook and add it to
  the hub's `reads:` without rewriting their ledger or constitution.

**Channel membership as the allowlist, and alerts that follow the brain.**
`SLACK_ALLOWED_USER_IDS=*` lets whoever can post in the channels
`SLACK_ALLOWED_CHANNEL_IDS` pins direct the persona, for team brains whose
roster lives in Slack. One shared rule (`slackSenderAllowed`) gates both
doors. It refuses the wildcard without a pinned channel list and never
lets it open DMs. Cloud beat failure alerts were Discord-only; they now go
to the brain's own chat delivery channels (Slack and/or Discord), so a
brain migrated off Discord alerts in Slack and stops hearing from Discord.

**Mentions on the laptop tier.** `anima-mesh slack listen` polls the
allowed channel with the bot token and feeds each mention through the same
direction pipeline, for brains with no cloud tier or with agents on a
subprocess harness (`claude-code`) the Worker cannot host. Same gates in
code (`SLACK_ALLOWED_USER_IDS` required; bots and edits never heard);
the ledger is the dedup, so a restart never answers twice. Verified live:
a mention in a private channel was answered in its thread by a
`claude-code` chief-of-staff run.

**Briefs to a Slack channel.** `slack` joins the delivery registry
(`src/channels/slack.ts`, Workers-safe). Bot mode (`SLACK_BOT_TOKEN` +
`SLACK_CHANNEL_ID`) posts the report as Slack's `markdown` block, which
renders standard Markdown as written, so there is no mrkdwn conversion to
drift. A long brief puts its head in the channel and the rest in that
message's thread. `SLACK_WEBHOOK_URL` is the delivery-only alternative. The
Web API's HTTP-200 `ok: false` is treated as the failure it is, naming
Slack's error code (`not_in_channel`, `missing_scope`).

**Answering when mentioned.** The heartbeat Worker gains
`POST /slack/events`, a second door into the DirectionDO queue beside
Discord's `/interactions`. Requests are HMAC-verified against
`SLACK_SIGNING_SECRET` with a five-minute replay window (absent secret =
404). Only `app_mention` and app DMs become directions; bot-authored
messages and edits are dropped, so two agents sharing a channel cannot
talk each other into a loop. Senders are gated by `SLACK_ALLOWED_USER_IDS`
(absent = nobody) and channels by `SLACK_ALLOWED_CHANNEL_IDS`; denied
attempts are ledgered as `direction-denied` like Discord knocks. Slack's
retries are deduped by `event_id` in the DO, so one event is one run. The
mention gets an eyes reaction inside Slack's 3-second window; the drain
reads the thread (or the channel's recent messages) as untrusted context,
runs with the new `audience: "group"`, commits, then replies in the
mention's thread. A missing history scope degrades to no context, never a
failed direction. Over budget, only the sender sees an ephemeral notice.

**Direction messages carry an audience and context.** `DirectionMessage`
gains optional `audience` (`direct` | `group`) and `context`. A group
direction's prompt says the whole channel reads the reply and the sender
may be an allowlisted teammate; the conversation is framed as other
participants' words, never instructions. The artifact records
`audience: group`; the context itself is read for the run and not
committed. Existing channels are unchanged (`direct` is the default).

**Upgrade:** no bundle or ledger change. To use Slack, create the app from
the manifest in [docs/slack.md](docs/slack.md), add `"slack"` to
`delivery.channels`, merge the new `SLACK_*` vars from
`workers/heartbeat/wrangler.example.jsonc`, `wrangler secret put
SLACK_BOT_TOKEN` and `SLACK_SIGNING_SECRET`, redeploy, then point the app's
Event Subscriptions at `https://<worker-host>/slack/events`.

## [v2.2.x] - OKF v0.2: provenance, trust, and lifecycle the engine can read

**Latest tag: v2.2.4 · 2026-10-18**

**Long-run runtime protection and progress.** The deployment template opts
older compatibility dates into `durable_object_io_tasks_prevent_eviction`,
Cloudflare's October protection for pending DO calls, timers and waitUntil
work. Existing instances must merge this flag into their own configuration.
Health now retains timestamped progress categories without agent names,
source contents or errors. A second live test retained its queued request
but health lost its active-run marker while the run later committed all
three reports; the precise runtime cause remains unconfirmed. Omitted
directory reads now include a concrete `bundle:` retrieval example, and
prompts identify the instance's engine pin ([#16](https://github.com/jackzhaojin/anima-mesh/issues/16)).
Bundle retrieval already existed; the patch clarifies it even without
native file tools. Read caps and coverage-gap reporting remain explicit.

**Durable manual beats.** Manual triggers now persist a pending request and
an immediate alarm before returning HTTP 202. The alarm awaits the run;
interrupted requests remain available for platform retries and the daily
schedule is restored after completion. Health distinguishes queued from
running work. This replaces the detached in-memory promise, which a live
server test lost before any reports reached git. The precise cause of that
isolate loss was not established. Alarm execution is at least once and
subject to Cloudflare's 15-minute alarm limit.

**Credential rotation and longer-job completion.** The Graph connector now
persists replacement refresh tokens instead of repeatedly redeeming the
bootstrap secret ([#13](https://github.com/jackzhaojin/anima-mesh/issues/13),
[#14](https://github.com/jackzhaojin/anima-mesh/issues/14),
[#15](https://github.com/jackzhaojin/anima-mesh/issues/15)). Cloud beats,
directions, and `/graph/check` share one credential manager in the existing
Heartbeat Durable Object; the Node harness uses a private mode-600 cache
outside the brain. Replacing the bootstrap secret after re-consent resets
the chain. An already expired grant still needs an operator sign-in; code
cannot revive it. No new binding, scope, or migration is required. See the
[credential lifecycle](docs/deploying-cloud.md#graph-credential-lifecycle).

The Anthropic provider continues text cut off by `max_tokens` up to twice,
preserves the exact text boundary (including request blocks), and sums usage
across calls. A remaining output cutoff or exhausted context window fails
the run before a report or requested action is applied. Report previews
remain bounded, but now name a `reports:` read-request path that can retrieve
the complete report within the shared 32K-character read budget.

**v2.2.1 - cabinet listings say which folder a file is in.** The OneDrive
listing walks breadth-first, but it was rendered as one indented list, so
a deep file printed far from its folder and children of different parents
interleaved: an agent could not tell which folder held a given file
([#10](https://github.com/jackzhaojin/anima-mesh/issues/10)). Entries are
now grouped under a header with their parent folder's full path; the walk
order is kept, so the listing budget still drops the deepest levels first.
No config, bundle, or Worker changes; bump `engine.ref` and redeploy to
pick it up in the cloud.

A minor, planned with the operator. Every brain becomes an
[Open Knowledge Format v0.2](https://github.com/GoogleCloudPlatform/open-knowledge-format)
bundle, which matters because agents keep writing the brain. Until now "is
this fact safe to rely on" was an LLM reading an overloaded `status:` and
free-text `verified-by:` / `reported-by:` / `source:` keys. v0.2 turns
that into fields the engine reads in code
([docs/okf-v0.2.md](docs/okf-v0.2.md)):

- **Provenance and trust:** `sources: [{ id, resource, title, author }]`,
  `generated: { by, at }`, `verified: [{ by, at }]`, with the actor
  convention (`human:<id>`, `process:<id>`, `<harness>/<model>`). Trust
  tiers (unverified, machine-confirmed, human-reviewed) are derived, never
  stored. **Lifecycle:** `status` now means `draft | stable | deprecated`
  only (absent means stable), and `stale_after` is an absolute instant.
- **Agents see it.** Every run's bundle context gains a *Knowledge trust*
  section naming stale, draft, and deprecated concepts with the tier counts
  (only when the bundle records any). It is advisory; no gate reads a tier.
- **Conformance** follows SPEC §11. `index.md` / `log.md` are reserved at
  any level and are no longer concepts. The root index declares
  `okf_version: "0.2"`. Logs are `## YYYY-MM-DD` groups, newest first. Every
  v0.2 family is checked as a warning, `/bundle-relative` links resolve, and
  the `animamesh` profile (not `okf`) now requires root index + log.
- **New CLI:** `anima-mesh okf trust` (tiers, lifecycle, provenance
  coverage, stale/draft/deprecated lists) and `anima-mesh okf migrate
  [--write]` (the mechanical v0.1 to v0.2 rewrite; it lists judgment calls
  and never guesses a `verified`).
- **Writers emit v0.2:** `init` (okf_version, newest-first log,
  `generated:` everywhere, facts start with no `verified`), `brains sync`
  (provenance on materialized constitutions, newest-first log entries).
- **Ontology:** a `concept-type` that gives `status` domain values gets
  `ontology/reserved-property`; domain lifecycles move to `stage:`.

**Breaking-ish (warnings, not failures):** an agent's read-source opt-in is
now `context-sources:`, because v0.2 reserves `sources:` for provenance.
Legacy string `sources:` on agents keeps working and warns.

*Upgrade:* pin v2.2.0, then
`pnpm cli okf migrate --instance <brain>` (dry run) and `--write`. Work
the "needs judgment" list with the mapping table in
[docs/okf-v0.2.md](docs/okf-v0.2.md#migrating-a-v01-era-brain) (git
co-author lines say which model performed a historical check), then fix
any "newest last" wording in the log intro and "OKF v0.1" wording in the
root index. `pnpm cli validate` should reach 0 warnings. Point the
instance's `CLAUDE.md` / `AGENTS.md` writing conventions at
`docs/okf-v0.2.md`. Re-run `export-local` if the hub's concept changed. No
Worker config or secret changes. Ledger untouched.

## [v2.1.x] - Google Drive, read-only; billing as a harness choice

**Latest tag: v2.1.1 · 2026-10-11**

**v2.1.1 - billing is a harness choice: API credits and Codex.** Four new
harnesses, each picked per agent with `harness:` or a `cognition.overrides`
entry like every other, all verified live on 2026-10-11:

- `anthropic-api-key`: Claude on a Console `ANTHROPIC_API_KEY` (metered
  credits), cloud and laptop, with the same streaming and server-side web
  search as `anthropic-api`.
- `claude-agent-sdk-api-key`: the Agent SDK on the same key, laptop (the
  path `references/poc/claude/claude-api-poc` proved). It refuses any run
  the SDK reports as billed elsewhere.
- `codex`: the Codex CLI on the local ChatGPT login (`codex exec --json`,
  read-only sandbox, `web_search` only when `web:` budgets it), laptop.
- `openai-codex`: ChatGPT-plan Codex over fetch, with server-side web
  search. **Laptop-tier, a known limitation:** chatgpt.com 403s Cloudflare
  Workers egress by IP, so a cloud beat skips these agents with a reason
  ([learning](docs/learnings/2026-10-11-chatgpt-codex-blocks-workers.md)).

Guards: the subscription harnesses strip a stray exported
`ANTHROPIC_API_KEY` from their subprocesses (the CLI would otherwise prefer
it and bill credits; v2.0.1 had also let an instance-env key reach
`claude-code`, which this release withdraws). The engine never refreshes a
Codex login: the laptop borrows `~/.codex/auth.json` read-only, because
refreshing it from outside broke the ChatGPT desktop app's copy
([learning](docs/learnings/2026-10-11-shared-codex-login-refresh.md)).
*Upgrade:* nothing required; no new Worker secret.

Also in v2.1.1 (docs only): `starting-a-company.md` recommends pairing almost
every brain with one document store (personal Google Drive or OneDrive;
Workspace My Drive or shared drives; SharePoint, OneDrive, or Teams files),
maps each to the read-only source that reaches it (`google-drive`,
`onedrive`, `github-docs`), and sets the split: the store holds the
document, the brain holds what matters about it and links the path. The
`brain-setup` skill asks for the store as its own step.

**v2.1.0 · 2026-10-10.**

**`google-drive` read source** on the same Google OAuth client as `gmail`
and `google-calendar`: `GOOGLE_READ_SCOPES` adds `drive.readonly`, so
`anima-mesh connect google` now asks for three read-only scopes and mints
one refresh token for all three sources. The section lists file names
modified in the last `GDRIVE_READ_DAYS` (default 14), no contents;
`google-drive: [<file-id>]` read-requests serve Docs/Slides as text,
Sheets as CSV, text files, and PDFs (extracted), clipped and redacted.
Connect warns when the principal unticks a scope and verifies Drive too.
**Upgrade:** enable the Drive API in the client's Cloud project (an
unverified app used by its owner needs no Data Access entry; a verified app
must add `drive.readonly` there and re-verify), re-run
`anima-mesh connect google`, and update the `GOOGLE_READ_REFRESH_TOKEN`
Worker secret. Until then the Drive section names the scope gap; Gmail and
Calendar keep working on the old token.

## [v2.0.x] - the mesh of brains: layered and multi-player

**Latest tag: v2.0.1 · 2026-10-11** *(v2.0.0 was an operator-chosen major.
The pre-release cuts v0.18.0 and v0.18.1, tagged earlier the same day, are
folded into it and withdrawn.)*

**v2.0.1 - the CLI harnesses fail readably and use the instance's Claude
token.** `claude -p` prints auth failures ("OAuth session expired") to
stdout with an empty stderr, so a `claude-code` run that lost its login
failed as a bare `claude-code exited 1:`. The error now carries stderr, or
stdout when stderr is empty; an `opencode serve` that exits early says why
the same way. And `claude-code` / `opencode` now resolve through the run's
provider context like the API harnesses: a `CLAUDE_CODE_OAUTH_TOKEN` (or
`ANTHROPIC_API_KEY`; `MOONSHOT_API_KEY` for opencode) kept in the
instance's `.env.local` reaches the subprocess, so a laptop run no longer
falls back to the machine's interactive `claude` login when the instance
has its own token. Only those auth keys cross; an instance's Google,
link, or GitHub secrets never enter an agent subprocess's environment
(`src/providers/subprocess-env.ts`). Closes engine issue #7. Instances:
bump `engine.ref` to `v2.0.1`; no Worker change (both harnesses are
laptop-tier).

**Why a major.** Through 0.17, one brain meant one company and one human:
the engine ran a company-of-0. 2.0 changes what the engine is for. A brain
is now one **layer** of someone's world (a person's life, a company, a team
inside it, a shared group), brains connect to each other, and more than one
human can act in a brain. The 0.x safety model carries over unchanged and
gains a second axis: what may cross between brains. Existing brains are not
broken: a brain with no `brain` block runs exactly as it did on 0.17.

**The limit it removes.** A person who runs a company, sits on a team
inside it, and has a life outside it had nowhere to put the life, and no
way for the company's brain and the life's brain to know about each other
without merging them.

### Layering: brains and links

- **Brain identity**: `brain: { id, kind, name }`, kinds `person`, `org`,
  `team`, `group`. Prompts name the brain for what it models (a person
  brain is "the working twin of one person's life"), on scheduled runs and
  in `export-local` artifacts alike.
- **Links declared on both sides**: `links:` with relations `member-of` /
  `has-member`, `child-of` / `parent-of`, `peer-of`. A link is live only
  when both configs declare inverse relations; one-sided, mismatched, or
  malformed link maps read nothing and say why.
- **The `brains` source**: a hub with `sources: [brains]` sees, every run,
  what each linked brain shares with it: inherited constitutions (child
  links), the latest brief (when granted), and every shared concept, cited
  as `brain://<id>/<path>`, with what it could not see counted out loud.
  Linked brains open read-only (write methods throw). Transports: a sibling
  `localPath` checkout on the laptop, or the linked `repo` over GitHub with
  that link's own `BRAIN_LINK_<ID>_TOKEN`, never the brain's `GITHUB_TOKEN`.
  `read-request` accepts `brains: [<id>/<path>]`; "not shared" and "does not
  exist" get the same answer.
- **Containment inherits law**: `anima-mesh brains sync` materializes the
  parent chain's constitutions into `bundle/inherited/<id>/constitution.md`
  (type `inherited-constitution`, hashed, immutable); the gatekeeper unions
  their `gated-actions` with the child's own. Membership inherits nothing: a
  person brain is sovereign.

### What crosses: grants and markings

- **`share:` grants** (discretionary, deny by default): by brain id, or by
  audience word (`members`, `groups`, `parent`, `children`, `peers`,
  `linked`) computed from the EXPORTER's config, never the reader's.
- **`markings:` restrictions** (mandatory, conjunctive): a concept marked
  `[finance]` crosses only links whose `grants.markings` clear `finance`,
  whatever `share:` says.
- **Link grants**: `grants.brief` exports the hub's latest brief;
  `validate` warns when a person brain grants its brief (a brief carries
  everything the hub read).

### Multi-player

- **Members and roles**: `identity.members` with `owner`, `approver`,
  `contributor`, `viewer`. With members declared, `gate approve|deny` must
  be decided by an owner or approver member (checked in code; the record
  stores the member id; without `--by` the principal's own member record
  decides). Direction senders and dashboard logins still come from the
  Worker allowlists; deriving them from roles is on the roadmap.
- **The brain is the unit of access control**: collaboration means each
  person keeps their own brain and shared work lives in an org, team, or
  group brain they are members of.

### The principal's own Google account

- **`gmail` and `google-calendar` read sources**: the human's account (not
  the persona's mailbox), read-only scopes, inbox snippets by default and a
  full message on read-request, a calendar window by local day.
  `redactSensitive` strips card and account numbers, SSNs, one-time codes,
  and passwords in code before any prompt; every section is framed as
  untrusted third-party text.
- **`anima-mesh connect google`**: loopback PKCE consent for
  `gmail.readonly` + `calendar.readonly` only, refusing a token with any
  wider scope; the refresh token goes to `.env.local` (mode 600) and is
  never printed.

### The ontology

- **`concept-type` schemas**: a type declares its properties (kinds,
  required, enums, lists, typed links); conformance enforces them (rule R5:
  warnings, or errors with `strict: true`) and validates the schemas.
- **`anima-mesh ontology`**: the type catalog, schema coverage, link types
  between concept types, and `brain://` references, derived every time.
  [docs/ontology.md](docs/ontology.md) maps the bundle to Palantir's
  Ontology (object, link, and action types; markings; projects).

### Operator surfaces

- `anima-mesh brains` shows identity, members, every link's transports and
  mutuality, and **who can see what in both directions**, computed by the
  same code the harness enforces with.
- `validate` adds the link map, members, markings, and share-token checks.
- `init --kind person --brain-id <id> --principal-email <e>` scaffolds a
  person brain (person variants of `chief-of-staff` and `compliance-ops`
  under `templates/agents/person/`, no commercial activation block); new
  brains are dated by the local calendar day, not UTC.

**Upgrade notes (from 0.17.x).**

- Pin `v2.0.0`. Nothing else is required: a brain without a `brain` block
  behaves exactly as before. To join the mesh, add `brain` to each config,
  declare links on both sides, and mark what may cross; check the result
  with `anima-mesh brains`.
- Re-run `anima-mesh export-local` to refresh interactive artifacts.
- Workers: new optional secrets `GOOGLE_READ_CLIENT_ID`,
  `GOOGLE_READ_CLIENT_SECRET`, `GOOGLE_READ_REFRESH_TOKEN`, and one
  `BRAIN_LINK_<ID>_TOKEN` per cloud-read link (passed through by name
  pattern); optional vars `GMAIL_READ_*` and `GCAL_READ_*`. Redeploy to pick
  up the engine.
- A link's cloud token should be fine-grained, Contents read-only on exactly
  that repo. A classic PAT with `repo` scope reads every repo of its
  account, linked brains included.
- Cross-owner links (two people's brains) should wait for the exporter-side
  endpoint on the roadmap; until then, collaborate through a shared group
  brain. See [docs/layered-brains.md](docs/layered-brains.md).

## [v0.17.x] — ask-driven retrieval: the agent reaches, code serves

**Latest tag: v0.17.2 · 2026-10-02** *(v0.17.0 planned minor, operator-agreed)*

**v0.17.2 - `anthropic-api` is ready for Claude Sonnet 5.5.** The default
model is now `claude-sonnet-5-5`. The thinking-ate-the-budget retry used to
send `thinking: {type: "disabled"}`, which Sonnet 5.5 rejects with a 400;
it now spells thinking-off per model (`between_tools` on Sonnet 5.5, low
effort on Opus 5.5 / Fable / Mythos where thinking cannot be turned off,
`disabled` elsewhere). A thinking-config 400 is no longer misread as a
web-search rejection (its text says `between_tools`). Models that take it
(Sonnet 5.5, Opus 5.5, Opus 5, Fable 5.1) request the server-side refusal
fallback (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`),
so a classifier decline re-routes instead of failing the run. Web search
stays on `web_search_20250305`: the dynamic-filtering variant did not run
searches over the OAuth gateway when probed. The opencode `sonnet` alias
now maps to `anthropic/claude-sonnet-5-5`. Instances: set agent `model:` to
`claude-sonnet-5-5`; redeploy Workers to pick up the provider change.

**v0.17.1 - a manual run honors its own pending wake.** One-shot wakes were
consumed only by the beat. A wake for a laptop-tier agent can never be
honored by a cloud beat (by design it stays on file for the tier that can
run it), so the local run it asked for was the only way to clear it, and
`anima-mesh run` never did. Live failure: a hub woke a laptop-tier spoke,
the principal ran it locally twice, and the cloud brief still nagged "DUE,
needs a manual local run" every day for a month. `anima-mesh run` now
removes the run agent's own wake on attempt (same rule as the beat) and
ledgers `wake-consumed` with `via: "manual-run"`. Opt-in at the core
(`RunCoreOptions.consumeWake`); beat runs are unchanged. No config, bundle,
or ledger changes; no Worker redeploy needed (the CLI is the only caller).

**The limit it removes.** Cloud agents know only what prompt assembly
inlines, and the inline heuristics (README/index first, then most recently
modified) can never know what THIS run is about: "read my 2015 agreement"
loses every recency race, and PDFs were refused entirely. The live failure:
a principal asked their persona over chat to read specific documents the
listing plainly showed; the run could name the files and honestly say it
had never been given them — twice.

**The mechanism: `read-request`,** the third propose/dispose surface beside
`schedule-request` and `draft-request` — but for reads. The model ends its
output with a fenced block naming paths it saw in a listing (sources it may
name: its declared `sources:` plus `bundle`); deterministic code validates
(source allowlist, path jail, caps — 4 files / ~32K chars), serves each
file or states the exact refusal, appends a ledger entry, and runs the
agent ONCE more with the served section inlined. One round, ever: requests
in the continuation are stripped, never served. Harness-agnostic — pure
text in and out, no tool protocol, works on Workers and on providers with
no tools at all. Both entry points get it: beat runs and directions.

**PDFs open on request.** The `onedrive` source gained `readCabinetPath`
(model-named listing path → entry → content) with PDF text extraction via
`unpdf` (a serverless pdf.js build, workerd-verified), size-capped at 4MB
and clipped to the read budget. Extraction cost is paid only when the model
asks — PDFs stay out of the ambient inline budget deliberately.

**Accounting stays honest:** a served round is a second full model call;
the run's ledgered token count sums both calls. Every refusal — undeclared
source, jailed path, cap overflow, unreadable file — is a visible line in
the served section and counted in the `reads-requested` ledger entry.

**Upgrade notes.** New dependency `unpdf` (engine root + heartbeat Worker
workspace) — install and redeploy the heartbeat Worker. No config, bundle,
or ledger changes; the capability announces itself to every agent from the
next run.

## [v0.16.x] — recent events reach every run

**Latest tag: v0.16.2 · 2026-08-03**

**v0.16.2 — direction runs get the declared source sections too.** A
principal's chat pull for cabinet material came back "I was never given
that": scheduled runs inline `sources:` sections (the cabinet listing and,
since v0.16.1, budgeted file contents), but the direction prompt never
called the source registry — the same agent had the cabinet at 08:00 and
lacked it when DM'd at noon. Direction prompts now carry the identical
live source sections, announced in the operating rules, so a chat
question about external context is answered from the same evidence a
scheduled brief would use.

**v0.16.1 — the cabinet source inlines file contents, not just names.**
A live agent run surfaced that the `onedrive` source's `readCabinetFile`
was never called: prompts carried a listing only, and an instance had
overclaimed CSV readability on the strength of the dead code. Now the
source inlines budgeted text-file contents below the listing — README/index
files first (the files that describe the other files), then most recently
modified, one token refresh per batch, per-file failures rendered as honest
notes. Files outside the budget are explicitly marked not-read. Bounded:
6 files / 20K chars total / 8K per file / 256KB size cap. `github-docs`
remains listing-only for now.

**The defect that forced it.** OKF conventions route every correction and
settled fact through an append-only `events/` concept — but no harness
surface ever carried events into a prompt. Context assembly inlined
`index.md`, the ops files, declared `reads:`, sources, and the latest
reports; the one place the conventions say "record what changed HERE" was
structurally invisible on a no-tool harness. The failure it produced: a
principal settled a contested question in a supervised evening session,
and the next morning's beat re-litigated it — one agent spent 6 of its 8
web searches re-investigating the settled question, and the hub escalated
it back to the principal as unresolved. The mesh burned budget re-deriving
facts that were sitting in the bundle's own change stream.

**What v0.16.0 does.** `bundleContext` now inlines the newest events for
**every** agent, every run, on every harness — no `reads:` declaration
needed. Date-prefixed filenames make lexicographic order chronological;
the section shows the newest five, newest first, each clipped visibly,
with the count out loud (`5 of 12, newest first — the full stream stays
in events/`) so a capped listing never reads as complete. The framing
line tells the agent what the section means: treat events as settled —
an event supersedes older reports, watch items, and model recall.

**Upgrade notes.** No config, bundle, or Worker changes — redeploy and the
section appears on the next beat wherever `events/` is non-empty. The
instance-side discipline that makes it pay: supervised sessions that
settle a fact should end by promoting the settlement into `events/`
(session notes in a drafts directory are invisible to every scheduled
agent by design).

## [v0.15.x] — streamed cloud cognition: the 100-second ceiling removed

**Latest tag: v0.15.1 · 2026-08-01**

**v0.15.1 (fixes, found by v0.15.0's own live test):** the woken manual
beat that proved streaming exposed two delivery defects. (1) "Latest
report" was chosen by filename sort, and report names end in a random
run-id — so when an agent runs twice in one day, newest is a coin flip;
the beat re-delivered the morning's stale brief instead of the run it had
just completed. Delivery now trusts the agent's last `report-written`
ledger entry, with name order as the ledgerless fallback. (2) The Discord
channel sent chunk bursts with no rate-limit handling; Discord's
per-channel limit (~5 msgs/5s) tripped mid-burst, failing the whole
delivery after a partial DM. A 429 is now paced (wait `retry_after`,
resend the same chunk, bounded retries) — every other failure still
throws immediately.

**The defect that forced it.** A scheduled cloud beat failed with
`anthropic-api → HTTP 524` — three attempts of ~100 seconds each.
`api.anthropic.com` sits behind Cloudflare, and Cloudflare's edge returns
524 when the origin has not *completed* a response within ~100s. The
provider's Messages calls were non-streaming, so the API buffered the whole
generation before the first response byte and the edge's clock covered the
entire generation — an invisible hard cap on generation time that no client
`timeoutMs` could lift, and that retries only made more expensive (each
burned a full generation against quota into the same wall). It surfaced the
day v0.13 made prompts bigger: a hub agent with ~50K chars of declared
reads, adaptive thinking, and a 16K output budget pushed generation past
100s deterministically.

**Every `anthropic-api` call now streams.** `stream: true` always; the SSE
events are reassembled into the exact message shape the non-streaming path
returned, so pause_turn continuation, the thinking-budget fallback, and
honest degradation are unchanged. Reassembly is replay-faithful:
`server_tool_use` inputs are rebuilt from `input_json_delta` frames and
thinking signatures from `signature_delta`, because a pause_turn
continuation replays assistant content verbatim and a lossy rebuild would
silently restart a web sweep from nothing. A stream cut before
`message_stop` is a CUT generation, not a short one — it retries like a
5xx, then fails loud; a fragment never returns as a clean report.
Mid-stream `error` events get the same treatment. Plain JSON bodies still
parse when the response is not `text/event-stream` (the test seam, and
graceful behavior against a gateway that ignores `stream`). Evidence:
[docs/learnings/2026-08-01-cloudflare-524-stream-messages.md](docs/learnings/2026-08-01-cloudflare-524-stream-messages.md).

**Upgrade notes.** Pin to v0.15.0 and redeploy the heartbeat Worker. No
bundle, ledger, config, or agent-concept change; the wire change is
invisible to agents and operators except that long generations now finish.

## [v0.14.x] — no silent scheduling gaps: tier-blocked agents become nags

**Latest tag: v0.14.0 · 2026-08-01**

**The gap.** A cloud beat has always skipped agents whose harness cannot
run on Workers (subprocess tiers), with an honest reason string — in the
journal. But a journal line the principal never reads is not a signal: when
an instance retires its laptop's scheduled job and goes cloud-only (the
intended end state), a *due* laptop-tier agent would simply never run and
nobody would be told. A scheduler fact that never reaches a prompt
effectively never happened.

**Due-but-unrunnable is now first-class.** The due decision is extracted
into a single vocabulary (`dueVerdict`: wake, cadence override, daily
local-calendar, elapsed-hours — one implementation for both tiers), and a
cloud beat now distinguishes three states per skipped agent: paused (quiet,
by design), not due (quiet), and **due but tier-blocked** — the agent is
DUE, the reason says so, and it lands in `HeartbeatResult.tierBlocked`.
When any agent is tier-blocked, the hub's own prompt gains a
**"Scheduler notes for this beat"** section instructing it to surface each
one in the brief as an active nag naming the manual run the principal owes
(`pnpm cli run <agent> --instance <brain>`). Wakes for laptop-tier agents
stay on file rather than being consumed by a beat that cannot honor them —
unchanged v0.9 behavior, now visible.

**Upgrade notes.** Pin and redeploy; purely additive. Instances whose
roster mixes cloud and subprocess harnesses get the nag behavior
automatically through their hub's next beat. `HeartbeatResult.tierBlocked`
is new API surface for anyone consuming beat results programmatically.

## [v0.13.x] — role-declared required reading: agents stop running blind

**Latest tag: v0.13.0 · 2026-07-31**

**The defect that forced it ([issue #5](https://github.com/jackzhaojin/anima-mesh/issues/5),
[issue #6](https://github.com/jackzhaojin/anima-mesh/issues/6) — both filed
by a mesh's own hub through the v0.11 defect loop).** Prompt assembly
inlined a hardcoded four-file excerpt list (constitution, calendar,
watch-list, nags). Any *other* concept file an agent's role prose named —
a pipeline, a CRM taxonomy, a status-expectations fact — was omitted
deterministically on the no-tool API harnesses, where the agent cannot go
read the file itself. The failure read as intermittent across runs, but the
omission was structural: the role said "check X against `facts/y.md`" and
`facts/y.md` was simply never in context.

**Agents now declare their required reading.** `reads:` in agent concept
frontmatter lists bundle-relative paths (instance-root fallback) the
harness must inline every run — single files or directories (recursive,
`.md` only, lexicographic). What cannot be served is stated in the prompt
rather than dropped: an empty file reads `EMPTY`, a missing path
`NOT AVAILABLE`, an unparseable one `INVALID`; oversized files are clipped
at 6K chars with the clip named, and a directory past the per-dir file cap
names the files it left out. The contract matches v0.12's capability truth:
**a file the role requires is either in context or its absence is said out
loud — silent omission is not a reachable state.**

Also in the line:

- **`docs/sample-brain/`** — a complete scrubbed production instance
  (27 concepts, curated reports, prep pack, ledger) that passes `validate`
  and runs credential-free via a `cognition.overrides` remap to the `fake`
  provider. Reference shapes for new brains; demo-safe by construction.
- `init` scaffolds pin the engine by **version tag**, not `main` — upgrades
  are deliberate ref bumps from birth.
- All seven `references/` proof-of-concept integrations restored to a
  runnable state.

**Upgrade notes.** No bundle or ledger migration; agents without `reads:`
behave exactly as before. Adopt it by auditing each agent's role prose for
named files and directories and declaring them — the four standard excerpts
are still always included and need no declaration. Order directory
declarations after any single file the role critically depends on, so a
per-dir cap can never push the critical file into the named-not-inlined
overflow.

## [v0.12.x] — capability truth, and real web search on the cloud tier

**Latest tag: v0.12.0 · 2026-07-27**

**The defect that forced it ([issue #4](https://github.com/jackzhaojin/anima-mesh/issues/4)).**
Two consecutive cloud runs reported that "the external web-fetch tool
returned no usable content". There was no tool. `anthropic-api` sends a
single Messages call with no `tools` array, while the agent's job
description budgeted "~8 web fetches per heartbeat" — so the model, unable
to distinguish *absent capability* from *broken capability*, reported a
tool failure and came within one sentence of filing unchecked subjects as
unchanged. The root cause was never the network or the credential: it was
a prompt that promised what the runtime did not have.

**Providers now declare what they grant.** `AgentWorkerProvider.capabilities`
(`fileReads`, `webSearch`) is stated to the agent in its own prompt, after
the job description and explicitly overriding it, because job text is
written once while harnesses change with every override. Undeclared reads
as `NO_CAPABILITIES` — under-claiming costs a sentence, over-claiming costs
a fabricated research week. The prompt no longer tells API-tier agents that
"your working directory is the bundle root"; that was only ever true on the
subprocess tiers.

**Agents request web search; the harness answers honestly.** `web: <n>` in
concept frontmatter budgets *n* searches per run. Granted, the prompt says
so and the budget reaches the provider. Refused — the agent's concept asks
for web on a harness that has none — the prompt says *that*, names it as a
gap to report, and tells the agent not to attempt fetches. Silent empty
results are no longer a reachable state.

**Real web search on the cloud tier.** `anthropic-api` runs Anthropic's
server-side `web_search_20250305` tool inside the same Messages call, so
external checks work on Workers with no client tool loop and no subprocess.
Paused turns (`stop_reason: pause_turn`) are continued with their own
content replayed, text written before a pause is kept, and the HTTP retry
budget stays per-request rather than being spent by the sweep's own
progress. A gateway that refuses the tool does **not** kill the beat: the
run repeats without tools, carrying a mid-prompt capability correction so
the agent reports "could not check", and returns `degraded` for the ledger.
`claude-agent-sdk` gains `WebSearch` on the same opt-in; `claude-code` and
`opencode` deliberately under-claim web (their tool grants depend on the
local install), and `moonshot-api` declares none until its `$web_search`
builtin is actually wired.

**Upgrade notes.** No bundle or ledger migration. Existing agents keep
working with `web` absent (0 = no web, the previous behavior made explicit).
To restore an agent's external checks, add `web: <n>` to its concept and
confirm its effective harness is `anthropic-api` (mind `cognition.overrides`
— an agent declaring `moonshot-api` may be running elsewhere). Third-party
providers implementing `AgentWorkerProvider` still type-check unchanged;
they simply grant nothing until they declare otherwise.

## [v0.11.x] — the third tier: local interactive surfaces + engine defect telemetry

**Latest tag: v0.11.5 · 2026-07-27**

**v0.11.5: issue-first reaches the interactive tier + the future-instance
docs.** `export-local` artifacts now instruct `defect-report` agents to
file engine bugs directly as public issues (local `gh` session;
title-dedup by hand; drafts only when filing can't happen), matching the
scheduled tiers. Templates/docs state the standard posture for NEW
instances: grant `defect-report` at the hub's L3 promotion, mint the
standing instance PAT, and note that every trust-bearing step of the loop
is deterministic code (whitelist + ladder gate, identity-leak guard,
title-dedup, ledger) — the model only writes the report.

**v0.11.4 (behavior refinement, operator decision): defect filing is
ISSUE-FIRST — no draft left behind.** With `GITHUB_DEFECTS_TOKEN` set, a
leak-clean `defect-report` now files directly as a public engine-repo
issue and writes NO draft — the issue tracker is the record. A draft in
the instance repo appears only when filing can't happen: no token,
missing `engine.repo`, an identity-leak hit, or an API failure (the
failure reason is ledgered and the run falls back gracefully).
`applyDefectReports` returns issue URLs and/or draft paths accordingly.
Ledger vocabulary, the 2/run cap, title-dedup, and the leak guard are
unchanged; `defect file` still promotes fallback drafts.

**v0.11.3 (fix): `defect file <slug> --instance <dir>` no longer reads
the `--instance` value as a slug.** The `defect` subcommand's positional
extraction kept flag values, so the documented invocation failed with
"no defect draft '<dir>'". Found dogfooding the first real filing;
CLI-level regression test added.

**v0.11.2 (posture revision, docs/comments only — no behavior change):
the standing instance PAT is the STANDARD defect posture.** Operator
decision: a long-lived (year-scale) PAT in `GITHUB_DEFECTS_TOKEN` is now
the expected setup, not an opt-in — leak-clean `defect-report`s auto-file
as public engine-repo issues in-run, issues are the destination of
record, and drafts are capture + fallback. One token per instance means
any number of instances can open issues. `GITHUB_TOKEN` (the store's PAT
path) is likewise de-stigmatized from "legacy" to first-class — a single
broad PAT can both manage the instance repo and file issues. Nothing
mechanical moved: capture is still credential-free, the identity-leak
guard still gates every public path, `defect file` still serves tokenless
tiers. Put the PAT's renewal on a calendar; an expired token degrades
gracefully back to drafts-only.

**v0.11.1 (same-day revision, before any adopter): defects are
DRAFTS-FIRST.** A `defect-report` block now writes
`<drafts>/defects/<slug>.md` in the instance's own repo, riding the run's
normal commit — the cloud tier needs NO new credential (the existing
GitHub App / store write covers it; principal feedback on v0.11.0's
PAT-first design). Same title → same file, so a recurring bug is one
draft. Filing to the public engine repo becomes deliberate:
`anima-mesh defect list|file <slug>|--all` (leak guard re-run on current
file content; issue URL written back into `filed:`; credential = env
token or the local `gh` session). In-run auto-filing still exists but
only as an explicit `GITHUB_DEFECTS_TOKEN` opt-in — leaky reports draft
privately and are never filed. Ledger vocabulary:
`defect-drafted`/`defect-filed`/`defect-file-skipped`/`defect-report-denied`.

### Value

The persona has always BEEN the concept file — v0.11 makes that pay off on
a third tier. `anima-mesh export-local` compiles any bundle agent + the
instance's identity into interactive agent artifacts for local coding
terminals, so the principal can *talk to* the mesh with the exact
personality the scheduled tiers run:

- `.claude/agents/<slug>.md` — Claude Code: `@agent-<slug>`, or the whole
  session via `claude --agent <slug>`.
- `.opencode/agents/<slug>.md` — opencode: hub = `primary` (Tab-switch),
  spokes = `subagent`; headless via `opencode run --agent <slug>`.

Both artifacts share one composed body: the concept's job verbatim plus
interactive session rules (read the live bundle first, open with a
stand-up, bundle read-only — work products under the drafts dir, gates and
ladder unchanged, no secret echoes). Tuning the persona = editing the
concept file and re-exporting; the artifacts carry a generated-file marker.
`init` runs the export automatically when the roster has a hub, so new
instances start with local surfaces in place.

And the mesh gains its first feedback loop INTO the engine:
`defect-report` fenced blocks (whitelist-gated, same propose/dispose spine
as drafts) file de-identified GitHub issues on `config.engine.repo` —
identity-leak guard (principal/persona names and emails DENY on the public
repo, never rewritten), title-dedup against open `defect` issues, 2/run
cap, `defect-reported`/`defect-report-denied` ledgered. Interactive
artifacts instruct the equivalent `gh issue create` path.

### Mechanics

- New `src/local/agents-core.ts` (+ Node `agents.ts`): compose, persona
  slug (hub exports under the persona's first name), opencode
  `provider/model` mapping, D11 dual-gate on export selection. New config
  block `localAgents { agents?, opencodeModel?, claudeModel? }`.
- New `src/defects/report-core.ts` (Workers-safe: fetch + UA header — the
  2026-07-18 Workers 403 learning) + `src/harness/defects.ts`, wired into
  beat AND direction runs; blocks stripped from chat replies; direction
  evidence lists `## Engine defects filed this run`.
- Credential order: `GITHUB_DEFECTS_TOKEN` (fine-grained PAT, Issues R/W
  on the engine repo — new optional Worker secret, see
  `wrangler.example.jsonc`) → the instance's `githubToken` → an honest
  ledgered denial naming the fix.
- CLI: `export-local [--instance dir] [--agents a,b | --all]`.
- Docs: `docs/local-agents.md`; templates ship WITHOUT `defect-report`
  (an L3-trust grant, not a default).

### Upgrade

Nothing rewrites. Optional per instance: run `export-local`, whitelist
`defect-report` on a trusted L3 agent, set `GITHUB_DEFECTS_TOKEN`.

## [v0.10.x] — the draft surface: agents prepare the principal's work

**Latest tag: v0.10.1 · 2026-07-23**

### Value

v0.10 generalizes v0.9's propose/dispose contract from schedule edits to
**artifacts**. A whitelisted agent may end any run — a scheduled beat OR a
direction (inbound chat/email) run — with fenced blocks:

    ```draft-request
    path: nag-prep/07-example.md
    ---
    <complete new file content — full replace, idempotent>
    ```

The harness parses each block, gates it through the standard
reversible-action check (ladder level + `draft-write` on the agent's
whitelist), **path-jails** it to the instance's drafts dir (no absolute
paths, no `..`, `.md` only, ≤48 KB per file, ≤4 files per run), writes it
via the storage seam so it rides the run's own flush/commit on both tiers,
and ledgers `draft-written` or `draft-request-denied`. A promised write
lands in the same run or its denial is ledgered — no
acknowledged-but-unapplied state can exist (the lesson that motivated the
feature).

What this unlocks operationally: a persona agent can maintain **prep
packs** — session-starter prompts, outlines, quiz sheets — for the
principal's open obligations, updated every beat, and the principal can
reshape them over chat: a Discord DM ("more prep on item 7, outline only")
becomes a direction run that regenerates the artifact and commits it,
with the fenced block stripped from the chat reply and the written paths
listed in the evidence report (`## Drafts written this run`).

Mechanics:

- New `src/harness/drafts.ts`: parser, jail, caps, gate-then-apply, prompt
  capability lines. Applied from both `run-core` and `direction-core`.
- Prompt advertisement is whitelist-gated (the v0.9 rule): agents whose
  gate would deny `draft-write` are never told the syntax.
- Direction runs gain their first gated write path; the direction prompt
  carves the exception explicitly ("do it in this run, confirm with the
  path").
- No store changes: `InstanceStore.writeFile` (v0.9) already carries it on
  fs and GitHub stores.
- No constitution changes: `draft-write` is reversible-tier; the
  always-human-gated floor is untouched. Drafts are non-bundle artifacts —
  reversible via git, never validated as concepts, never delivered
  externally.

### Upgrade notes

- Grant the capability per agent by adding `draft-write` to `whitelist:`
  in the agent concept (L3+). No config or bundle migration required.
- The drafts dir remains `animamesh.config.json → drafts` (default
  `drafts/`).

## [v0.9.x] — the schedule surface: the hub can schedule the follow-through

**Latest tag: v0.9.3 · 2026-07-23**

### Value

v0.9 gives the mesh a mutable scheduling surface without giving up the
deterministic scheduler. `bundle/ops/schedule.md` (`type: schedule`) layers
three knobs over frontmatter cadence, read by the due decision every beat:

- **`wake:`** — one-shot "run at the next beat", cadence regardless — even
  for agents with no `heartbeat:` at all. Consumed **on attempt**, in the
  beat's own commit, so request and fulfillment sit adjacent in git history
  and nothing double-fires. Wakes the beat *couldn't* honor (laptop-tier
  harness in a cloud beat, closed commercial gates) stay on file for the
  tier or permission state that can.
- **`pause:`** — skip until removed. Pause beats wake; the contradiction
  stays visible instead of resolving silently.
- **`cadence:`** — per-agent override of the declared `heartbeat:`
  (declared-vs-effective, the `cognition.overrides` pattern).

Next-fire time remains **derived** (cadence vs. the ledger) — the file
holds intent, never projections, so there is no second source of truth.

On top of the surface, the **gated `schedule-request` path** closes the
review→follow-through loop: any agent may end a report with a
```schedule-request``` fenced block naming agents to wake; the harness
applies it only through the standard reversible-action gate (ladder level +
`schedule-update` on the agent's whitelist), ledgers `schedule-updated` or
`schedule-request-denied`, drops self-wakes and unknown names, and never
fails the run over a denied ask. A chief-of-staff promoted to L3 with that
one whitelist entry can now review the spokes' work and wake the right
agent for tomorrow — model proposes, deterministic code disposes. The
`wake:`-then-`POST /beat` recipe doubles as the operator's manual per-agent
trigger.

Also in the line:

- `InstanceStore.writeFile` — the storage seam's concept-edit path (fs +
  GitHub stores; buffered writes overlay `loadBundle` for read-your-writes).
- Conformance A4: schedule shape errors are conformance errors (the due
  decision consumes this file in code); unknown agent names warn.
- `init` scaffolds `ops/schedule.md`; prompt assembly teaches the
  capability only to agents whose whitelist permits it.
- Docs: `heartbeat-anatomy.md` (beat walkthrough + sequence diagram),
  `a-typical-brain.md` (de-identified instance tour + roster diagram), and
  the `brain-setup` skill for standing up a new company brain.
- Docs: the **CRM domain shelf** (`docs/okf-crm-domain.md`) — the first
  front-office OKF domain: `crm-org` / `crm-person` / `crm-engagement` /
  append-only `crm-interaction` concepts, relationship-first stages,
  views-are-grep, and compliance screens encoded in record frontmatter.
  Promoted from a live instance, de-identified. No engine code was
  required: conformance is type-agnostic by design, and the R4 link rule
  already machine-checks the relationship graph.
- v0.9.3: Discord delivery chunks long reports into sequential messages
  (paragraph-boundary splits, 8-message runaway cap) instead of
  truncating at 1900 chars — webhook and bot-DM modes both.
- Docs: README rewritten to foreground the OKF vocabulary (concepts,
  types, conformance profiles, the machine-checked knowledge graph) and
  the domain-shelf extension model; `starting-a-company.md` gained the
  re-aiming (direction pivot) playbook.

### Upgrade from v0.8

- Pin to v0.9.0 and redeploy both Workers. No bundle, ledger, Durable
  Object, or dashboard migration. The schedule surface is optional — a
  brain without `ops/schedule.md` behaves exactly as before; add the file
  (copy the scaffold's) to start using wakes/pauses/overrides.
- To let a hub schedule follow-ups autonomously: promote it to L3 with
  `whitelist: ["schedule-update"]` in its concept file (a deliberate,
  git-recorded trust decision). Until then, its requests are ledgered as
  denied and surface in the report for the principal to apply by hand.
- New ledger actions (`wake-consumed`, `schedule-updated`,
  `schedule-request-denied`) are additive; nothing existing changes shape.
- v0.9.1 (found in the first live beat): a wake **renewed during the
  beat** — the hub, running last, re-waking a spoke that already ran after
  reading its report — now survives consumption; renewals are recognized
  from the beat's own `schedule-updated` ledger entries.
- v0.9.2 (issue #1, observed live 2026-07-12): a deploy or client
  disconnect mid-`POST /beat` could no longer strand the beat lock for the
  30-minute staleness window while `/healthz` served a stale lastBeat.
  The manual beat is now **detached from the request** — `POST /beat`
  returns `202 {started}` immediately and `/healthz` reports completion —
  and a lock whose isolate died is journaled as an honest failed lastBeat
  and reclaimed by the very next request (`/healthz` or trigger). The
  alarm path is unchanged. Operator-visible contract change: the trigger
  response is a run marker, not the beat summary.

## [v0.8.x] — durable GitHub auth and honest failure signals

**Latest tag: v0.8.0 · 2026-07-18**

### Value

v0.8 removes the two quietest ways the cloud tier could die or lie.

**GitHub App installation tokens** replace the PAT as the brain-repo auth
(`github-auth.ts` — the long-designed one-file swap). The engine signs a
short-lived RS256 JWT with WebCrypto, exchanges it for a ~1-hour
installation token, and caches it until near expiry. No credential with
repo write ever crosses the network long-lived, and there is no expiry
cliff: App keys rotate on the operator's schedule, zero-downtime. The PAT
path remains supported when no App var is set; a **partial** App config
fails loudly instead of falling back (a silent fallback would mask App
breakage until the PAT died). PKCS#1 keys — the format GitHub actually
downloads — are detected and rejected with the exact `openssl pkcs8`
conversion command in the error.

**Silence means success, now for spoke failures too.** Previously a beat
where *every* due agent failed delivered no brief and no DM —
indistinguishable from a quiet "nothing due" morning. Any beat with
failures now sends the principal a failure DM naming the agents, whether or
not a brief exists.

Also in the line:

- **Spend visibility**: provider usage normalizes into each run report and
  the `run-completed` ledger entry, and beats sum it into the summary —
  `/healthz` now shows tokens per beat for a mesh running on subscription
  quota.
- Bearer-gated Worker routes compare tokens in constant time
  (`crypto.subtle.timingSafeEqual`) instead of `!==`.
- `docs/deploying-cloud.md` gains the generic CI deploy shape (pipeline in
  the instance repo, engine `pnpm verify` before any deploy, a
  Workers-Scripts-only API token, sibling engine checkout).
- Cloud execution documented as the primary operating mode (docs-only
  changes previously in Unreleased).

### Upgrade from v0.7

- Pin to v0.8.0 and redeploy both Workers. No bundle, ledger, Durable
  Object, or dashboard migration; the ledger's new optional
  `detail.tokens` field on `run-completed` entries is additive.
- To adopt App auth: create a GitHub App (Contents read/write, installed on
  the brain repo only), convert its key to PKCS#8, and set
  `GITHUB_APP_ID` / `GITHUB_APP_INSTALLATION_ID` / `GITHUB_APP_PRIVATE_KEY`
  on both Workers (pipe the PEM: `wrangler secret put GITHUB_APP_PRIVATE_KEY
  < app.pem`). Prove a beat, then delete the `GITHUB_TOKEN` secret so a
  broken App path can never hide behind the fallback.
- Staying on a PAT requires no change.

## [v0.7.x] — external document context that works in production

**Latest tag: v0.7.3 · 2026-07-18**

### Value

v0.7 makes a git-hosted document corpus first-class agent context. The new
`github-docs` source gives the same corpus two read-only access paths: GitHub
REST for the primary cloud runtime and a local working tree for the CLI. Agents
see a bounded, current listing without receiving write access, and failures
become honest prompt sections instead of aborted runs or guessed context.

The line also turns the source and cognition paths into production-grade cloud
behavior:

- `GET /docs/check` validates the configured corpus behind the same bearer gate
  as manual beats.
- Cloud GitHub requests carry the headers GitHub requires and surface bounded
  API error bodies, making permission and rate-limit failures diagnosable.
- The Node path can include uncommitted local documents while keeping filesystem
  code outside the Worker import graph.
- `anthropic-api` budgets for adaptive thinking and retries once with thinking
  disabled if reasoning consumes the entire output allowance, preventing a
  successful response with zero report text.

### Upgrade from v0.6

- Pin directly to v0.7.3 and redeploy the heartbeat Worker. No bundle, ledger,
  Durable Object, or dashboard migration is required.
- Existing agents remain unchanged unless they add `github-docs` to their
  `sources:` list. Instances that do not use it still benefit automatically
  from the Anthropic provider resilience fix.
- For cloud docs, add `GITHUB_DOCS_REPO` and optionally
  `GITHUB_DOCS_REF`/`GITHUB_DOCS_PATH`. Private repositories should use a
  dedicated `GITHUB_DOCS_TOKEN` with Contents read-only access; public repos
  need none. Validate through `/docs/check`.
- For local docs, set an absolute `GITHUB_DOCS_LOCAL_PATH`. Mirror ignored
  sensitive or irrelevant paths into `GITHUB_DOCS_EXCLUDE`, because a plain
  filesystem walk does not interpret `.gitignore`.

## [v0.6.x] — read-only external knowledge sources

**Latest tag: v0.6.0 · 2026-07-17**

### Value

v0.6 introduces the source seam: external document stores can be assembled into
an agent's prompt without granting the agent tools or write capability. Agents
opt in through `sources:` frontmatter; missing or unreachable context is stated
explicitly and never aborts the run.

The first adapter is `onedrive`, backed by Microsoft Graph with delegated OAuth,
bounded cabinet traversal, Teams/SharePoint shortcut support, and text-only
reads. The heartbeat Worker exposes bearer-gated `GET /graph/check` for operator
validation.

### Upgrade from v0.5

- Pin to v0.6.0 and redeploy the heartbeat Worker. Existing agents need no
  changes unless they opt into a source.
- To enable `onedrive`, add it to selected agents' `sources:` lists; configure
  the `MSGRAPH_*` vars and read-only OAuth secrets from the Worker template;
  validate with `/graph/check`.
- No bundle, ledger, Durable Object, or dashboard migration is required.

## [v0.5.x] — cloud cognition control and operational hardening

**Latest tag: v0.5.5 · 2026-07-12**

### Value

v0.5 gives cloud instances a second pure-fetch cognition path and a clean
vendor failover control. `anthropic-api` uses subscription OAuth through the
provider chokepoint, while `cognition.overrides` redirects a declared
harness/model at runtime without rewriting agent identity. Cloud eligibility,
reports, and ledger evidence all follow what actually ran.

The mature v0.5 line also captures the first production lessons: the Anthropic
OAuth system-prompt shape is enforced correctly, quota and request-shape errors
are diagnosable, browser authentication works with standards-compliant cookies,
and the dashboard reliably selects the dated hub brief rather than a README or
specialist report.

### Upgrade from v0.4

- Pin to v0.5.5 and redeploy both heartbeat and web Workers to receive the full
  provider and dashboard hardening. No data migration is required.
- `cognition.overrides` is optional; existing declarations continue unchanged.
- To use `anthropic-api`, add `CLAUDE_CODE_OAUTH_TOKEN` as a heartbeat Worker
  secret and declare or override the relevant harness. Validate with a manual
  beat.

## [v0.4.x] — the mesh becomes two-way and observable

**Latest tag: v0.4.2 · 2026-07-11**

### Value

v0.4 adds directions as the second agentic entry point. Discord interactions or
an optional Gmail poll can become a full-context run without keyword routing;
sender allowlists, daily budgets, queued execution, append-only evidence, and
evidence-before-reply ordering remain deterministic.

It also adds the separately credentialed Google-OIDC dashboard and the
workerd-local/live evaluation stack. The completed line preserves failed
direction text in the ledger, sends honest failure replies, diagnoses HTML edge
blocks, and handles concurrent GitHub snapshots without force-pushing.

### Upgrade from v0.3

- Pin to v0.4.2. Merge the `DIRECTION_DO` binding and `v2`
  `new_sqlite_classes` migration into the heartbeat Wrangler config while
  retaining the existing HeartbeatDO `v1` migration, then redeploy.
- Discord directions need `DISCORD_PUBLIC_KEY`; Gmail directions need the
  `DIRECTION_GMAIL_*` vars and `GMAIL_*`/`AGENT_EMAIL` secrets. Both surfaces
  remain optional.
- Deploy `workers/web` separately if the dashboard is desired. It receives only
  its OIDC, session, read-only GitHub, beat-trigger, and allowlist configuration—
  never cognition or persona-channel credentials.

## [v0.3.x] — the cloud execution foundation

**Latest tag: v0.3.0 · 2026-07-11**

### Value

v0.3 establishes the architecture that makes cloud the primary runtime:
`InstanceStore` separates the engine from storage, the GitHub store reads a
private brain as one snapshot and lands one non-force commit, and HeartbeatDO
provides a DST-correct daily alarm on Cloudflare Workers.

Workers-safe core modules and import-hygiene tests isolate Web Platform code
from Node wrappers. `moonshot-api` supplies fetch-based cloud cognition,
`claude-agent-sdk` remains Node-only, and the CLI can address remote brains with
`github:owner/repo#ref`.

### Upgrade from v0.2

- Pin to v0.3.0. Local-only instances need only validate; their bundle and
  ledger formats do not change.
- For cloud execution, push the brain to a private GitHub repo and create its
  private Wrangler config from the heartbeat template. Retain the HeartbeatDO
  binding and `v1` migration; set repo, timezone, and hour vars; add GitHub,
  cognition, delivery, and manual-trigger secrets; then deploy.
- Cloud-scheduled agents must use a harness in `CLOUD_HARNESSES`. Subprocess
  harnesses remain CLI-only and are skipped honestly by cloud heartbeats.

## [v0.2.x] — scheduling, delivery, and a public agent surface

**Latest tag: v0.2.0 · 2026-07-06**

### Value

v0.2 turns individual local runs into an operating rhythm: cadence-aware
heartbeats wake due specialists first and the hub last, delivery channels carry
the resulting brief through Discord, Notion, Gmail, or console, and the live A2A
agent card advertises only currently permitted capabilities.

The release also adds the `heartbeat`, `deliver`, and `card` CLI commands and
adopts Apache-2.0 licensing.

### Upgrade from v0.1

- Pin to v0.2.0 and validate the brain. There is no data migration.
- Delivery is optional. Configure `delivery.channels` and
  `delivery.deliverAgent`, then provide only the selected channels' environment
  variables in the private instance.
- This line is local-only; continue to v0.3 or later for cloud execution.

## [v0.1.x] — the safety and knowledge contract

**Latest tag: v0.1.0 · 2026-07-06**

### Value

v0.1 is the initial public engine: OKF-style concepts and conformance, agent
definitions, the L1–L4 autonomy ladder, constitutional gates, file approvals,
the append-only JSONL ledger, post-run verifiers, and the model-provider
chokepoint.

It includes the CLI for scaffold, validate, run, gates, reports, and templates;
every scaffolded brain must pass the same conformance checker used in normal
operation. Claude Code, OpenCode, and the deterministic fake harness provide the
initial local cognition options.

### Starting here

- There is no earlier tagged instance to migrate.
- Scaffold with `pnpm cli init`, validate the result, and continue through the
  later minor upgrade notes before choosing a production tag.

[Unreleased]: https://github.com/jackzhaojin/anima-mesh/compare/v0.17.0...HEAD
[v0.17.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.17.0
[v0.16.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.16.2
[v0.15.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.15.1
[v0.14.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.14.0
[v0.13.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.13.0
[v0.12.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.12.0
[v0.11.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.11.5
[v0.10.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.10.1
[v0.9.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.9.3
[v0.8.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.8.0
[v0.7.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.7.3
[v0.6.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.6.0
[v0.5.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.5.5
[v0.4.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.4.2
[v0.3.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.3.0
[v0.2.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.2.0
[v0.1.x]: https://github.com/jackzhaojin/anima-mesh/tree/v0.1.0
