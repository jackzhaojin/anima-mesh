---
type: decisions
title: "v3.2 decisions: the grilling, the answers and the defaults"
date: 2026-12-12
relates-to: [INTENT.md, 01-upgrade-spec.md, 03-current-state.md]
author: claude-code (Opus 5.5), operator-directed
status: settled 2026-12-12, then corrected by the review fixes (R1 to R39) the same day; append changes made during the build at the end
---

# v3.2 decisions

Twelve questions in three rounds, each with a recommendation, then two final
questions. A four-lens review then corrected the plan before the build:
see "Review fixes and additions" below, which wins where it differs. The operator answered by voice; transcription slips are read
back where they mattered ("scale" means skill, "streamable" and "streaming"
mean dreamable and dreaming, "previous day" means previous date).

## The questions and answers

| # | Question | Recommendation | Answer |
|---|---|---|---|
| Q1 | Scope of v3.2.0 | One minor, cut on laptop versus cloud; Worker work as v3.2.x patches | **Yes**; v3.2.0 still redeploys the Worker (correction 7, F1) |
| Q2 | What "dated" means | Every source of truth has an as-of date; every external citation has a read date; recorded time is `generated.at`; missing as-of is an error in the animamesh profile | **Yes**, later softened: warn on a pin bump, error only after migration (see corrections); read dates narrowed to a report (R20) |
| Q3 | When a fact changes | Supersede with a new dated file | **Reopened.** Replaced by Q9 |
| Q4 | Two kinds of dreaming | A code pass that writes directly, plus an agentic pass through the draft gate | **Changed:** "agentic first... with code where it makes sense." Code guides (plan) and gates (check); no code pass rewrites the brain |
| Q5 | What counts as one claim | A footnoted statement | **Yes**, through Q7 and Q8. Unsourced outward outputs warn, not error |
| Q6 | The demo | Three beats on the sample brain; drop OpenTelemetry | **Changed:** the operator demos on their personal brain; OpenTelemetry is in; must be OKF compliant |
| Q7 | Which extra files go away | Claims live inside the output; no attribution sidecar; the supersede chain is Q9 | **Yes**, provided existing brains upgrade cleanly and stay dreamable |
| Q8 | The split rule as a check | One file, one lineage: unresolved footnote fails, uncited source warns, disjoint footnote groups warn as a split candidate; tier and as-of per source entry | **Yes**; an unresolved footnote stays a warning (R9) |
| Q9 | A fact that changes, in one file | Edit in place with dated frontmatter history; "fact changed since cited" | **Yes**: "edit in place... as long as we keep a history... note its previous date" |
| Q10 | Order of work | (revised after the operator asked why we can't dream today) dream-safe lineage and dates, then the dream skill and first dream, then claims, then OpenTelemetry; tag when 1 to 4 are done; PROV, brain to brain and `okf size` as patches | **Yes** (the first real dream later moved after the tag, R28): "aligned"; dreaming as a large skill with references, built with skill-creator, with agentic evals and a `dream check` outside the skill |
| Q11 | Brain to brain without the Worker | Pull over existing links, same owner only, receiver's owner or approver accepts, tasks in `ops/nags.md`, notify derived from drift | **Yes** |
| Q12 | OpenTelemetry shape | (a) engine runs write span files, (b) the edit hook writes session spans; (c) live export later | **Yes to (a) and (b)**: optional and off by default; must work on locked-down laptops that allow no new executables; no live export |
| F1 | Worker redeploy in v3.2.0 | Redeploy, recorded with rollback ids | **Taken as yes** with "the spec is good" (the spec states the redeploy) |
| F2 | First real dream on the personal brain | Exclude marked notes; `dream check`, commit and push, send the report | **Taken as yes** with "the spec is good" |

The operator can still overturn F1 or F2; the goal session should mention
both when it reaches those steps.

## Why the operator wanted it this way

- "Agentic first. Mostly an agentic process with code where it makes
  sense." "We need to determine stuff outside of the skill so it can be
  checked."
- "I don't love the idea of multiple files... I'm ok to have front matter
  to manage claim or lineage info, but each file by this design needs to
  have common lineage, or else we should split the files, maybe that can
  be the rule."
- "I don't [want] a million files unless we really need it. If an evidence
  or a claim has to change, let's just change it, but note its previous
  date."
- "It's not forced, it should be an optional thing, just like everything
  else... We still need this to work on my various company laptops. It
  doesn't allow executables."

## Corrections the code map forced

Found by mapping the proposal against v3.1.0 ([03-current-state.md](03-current-state.md)),
spot-checked at file:line, and accepted with the spec:

1. **Footnote-level claims reverse a documented stance.**
   `docs/okf-v0.3.md:245-251` chose "medium" lineage and rejected per-claim
   derivation graphs. v3.2 stays close to medium: the footnotes already
   exist, and v3.2 adds coverage checks. The doc gets reworded.
2. **Dreaming would silence lineage.** `lineage.ts:106` quiets edges into
   deprecated concepts. v3.2 follows the successor instead.
3. **The draft gate has no approval step.** Drafts are outside the bundle,
   L3 reversible, with no promote (`drafts.ts:26-28`). So v3.2 dreams run in
   a local session, gated by the edit hook and `okf dream check`.
4. **New errors would break a minor release.** Every new rule warns on a
   pin bump. Only `animamesh/undated-truth` becomes an error, and only
   after migration, in the `animamesh` profile, on a concept that is not
   frozen; the post-run verifier, local or cloud, never fails on a v3.2
   rule (R7).
5. **Credit cannot come from git.** The engine writes no commit trailers
   and laptop sessions commit as the operator. `okf credit` reads
   footnotes, `sources[].author` and `generated.by`.
6. **Tiers are advisory.** `author` is typed text and `verified` is per
   file. Tiers are a report, not a gate. This is the honest "what broke"
   beat for the talk.
7. **The Worker changes.** `run-core.ts` and conformance are imported by
   the heartbeat Worker, so v3.2.0 needs a redeploy.
8. **Coverage checks are scoped.** About half of the sourced files in the
   real brains checked have no footnotes. Checks apply only to claims
   files, outward outputs and files that already use footnotes.
9. **Compaction must shrink reads.** Declared reads include deprecated
   files (`run-core.ts:758`); v3.2 skips absorbed notes and reads the
   successor.
10. **The sample brain has no test.** v3.2 adds a CI test that loads it.

## Defaults taken without a question

- New keys `x-animamesh-*`; the OKF spec itself untouched; house keys keep
  their names (`date` doubles as the as-of).
- Tiers derived, never stored. A human confirmation adds a mark and keeps
  the origin ("inferred, confirmed by").
- `evidence` and `guidance` count as support for a claim; `intent` does not.
- A missing tier reads as unknown, never flagged.
- The actor check warns by default, with member aliases and an agent
  pattern allowlist; engine actors are always allowed. The sample brain
  gets a members block (it would warn today: `human:casey` against the
  derived `casey-lund`).
- Direction intent edges cite `(runId, action)`, which is already unique;
  making them automatic waits for a Worker patch.
- The skill ships from the engine and `export-local` installs it.
  Skill scripts are node, never Python.
- Eval fixtures and skill-creator workspaces are always fictional.
- The public engine gets fictional worked examples for everything shipped.
- The company brain upgrades after the talk; a brain on a locked-down
  laptop gets written steps.
- Config keys: `okf.sourceOfTruthTypes` (R1) and `okf.outwardTypes` (the
  outward output types for the claims checks), both in
  `animamesh.config.json`.

## Review fixes and additions (2026-12-12, before the build)

Four reviewers read these docs against the v3.1.0 code (lenses: leaks,
consistency, accuracy, fresh-context readiness) and raised 74 findings, 9
of them blockers. The operator then asked for three additions: a
documentation track, the sample brain and skills called out in the goal,
and one premium motion graphic. The operator chose to fix forward on
`main`. The items below are binding: where one changes an answer or a
default above, it says so, and the spec, plan, skill design, definition of
done and goal have been edited to match. Measured numbers from the real
brains are in `local-only/` only.

### Blockers fixed

R1. **What a source of truth is.** The memory-layout convention types
every supporting note `type: reference` plus `memory-layer`, so the old
rule made every working note a source of truth and left `okf dream plan`
nothing to offer. Now: a concept that carries any `memory-layer` value is
never a source of truth by its type. A source of truth is a concept with
no `memory-layer` whose type is in `okf.sourceOfTruthTypes` (default
`fact`, `reference`, `event`, `decision`), plus any concept that another
in-bundle concept cites with `x-animamesh-role: evidence` (resolved
in-bundle edges only; untyped, `brain://` and external edges do not count).
Being cited as evidence makes a note need a date; it does not stop a dream
from absorbing it, because lineage follows the successor. "Dated" means
`date` is `YYYY-MM-DD` or an RFC 3339 date-time with an offset; a month
alone is undated. `decision` and `event` concepts already must carry a date
(`animamesh/dated`, an error today), so `animamesh/undated-truth` skips
what that rule covers.

R2. **`okf upgrade-check` gets a 3.2 mode.** Today U0 fails any baseline
that already declares `okf_version` 0.3, and every v3.1 brain does. U0
passes when the baseline is pre-v0.3, or when the baseline lacks the
marker `x-animamesh-okf-profile: "3.2"` and the bundle now carries it; on
a baseline that already declares v0.3, U1 also requires the marker (a
pre-v0.3 upgrade keeps today's U1). U5 accepts a `date` that was absent and is now
set together with `x-animamesh-date-inferred: true`, and a `date` that
moved forward together with a new `x-animamesh-history` entry whose
`as_of` equals the old date; any other move of `date` still warns.
`substance()` ignores `x-animamesh-as-of` and `x-animamesh-read-at` on
source entries and an inferred `date` with its flag; `TRIVIAL_KEYS` gains
`x-animamesh-superseded-by` and `x-animamesh-retired-reason`. Tests: a v3.1
brain migrated to 3.2 passes U0 to U11 with no FAIL; a baseline that
already has the marker fails U0.

R3. **Edit hooks run the working tree.** A brain whose edit hook was
installed from a source checkout runs that checkout's
`src/okf-hook.ts`, not a tag (the operator's brains do; see
`local-only/`), and the hook exits 2 with "fix it now" on any finding,
warnings included. So every commit on `main` reaches those hooks at once. Rule: in a brain
without the marker, the edit hook drops every v3.2 rule's findings; with
the marker, it reports them. Every rule that lands before the tag must
leave an unmarked brain's hook output unchanged from v3.1.0, with a test.
`validate` may show new warnings (it is run by hand). The heartbeat Worker
also builds from this working tree, so it is deployed only from a clean
checkout at the tag.

R4. **The goal has a clean exit.** Done when every box in the definition of
done is met with evidence or listed in `07-outcome.md` as blocked, with the
reason and what the operator must do. The tag (WP6) waits for WP1 to WP5 and for
the evals to have run; the film (WP8) never gates the tag. If the eval bar is unmet after three iterations,
tag anyway and record the gap. The first real dream needs every
deterministic assertion passing on every run and zero invented facts; if
another judgment bar is short, tell the operator, record the gap and go
ahead (operator may overturn: listed under "Needs the operator's eye").

R5. **Lineage through a successor, exactly.** An edge into a deprecated
concept that has a successor (`superseded_by`, or
`x-animamesh-superseded-by` as one path or a list, followed through chains
to live concepts, at most 8 hops, cycle-safe) shows "absorbed into
<successor(s)>". That label is information, not a flag. Such an edge never
compares dates or times with the successor: a dream page's fresh
`generated.at`, and its `date` (the latest as-of of all it absorbed), would
otherwise flag every dependent of an older note. It flags only "upstream
changed via <successor>", when any of the successor's own non-prior edges
flags. So when an original changes, the dream page's edge to it flags, and
every dependent of an absorbed note flags through the page. `okf lineage
--flagged` counts edges into absorbed or replaced concepts in its summary
(information, not a flag). Named WP1 test: two notes with different dates
absorbed into one page; a dependent of the older note does not flag until
an original under the page changes. A non-prior edge
recurses into the successor; a `prior` edge recurses into the note itself,
to show history. Quiet: `prior` edges, every edge of a citing concept that
is deprecated or `immutable` (lineage.ts:96), and edges into a deprecated
concept with no successor ("retired"). A successor that does not resolve reads as retired
(upgrade-check U9 fails it). For a split, every successor is reported and
checked. `successors()` lives in a new Workers-safe `src/okf/facts.ts` and
lands in WP1 with the list form of `x-animamesh-superseded-by`; lineage,
reads, the trust section, `supersededBy()` users (U9) and `TRIVIAL_KEYS`
all use it. WP2 adds only the shape check, `x-animamesh-retired-reason`
and the dream check rules.

R6. **Downstream ripple.** `okf lineage --flagged` lists the direct flags,
then a "built on flagged concepts" section: every concept downstream of a
flagged edge, transitively and cycle-safe, with the path back to the flag.
This is how "the flag reaches whatever was built on it" (INTENT).

R7. **Escalation, wired.** Only `animamesh/undated-truth` becomes an error,
only in the `animamesh` profile, only when the root index carries the
marker (the string "3.2", or the number 3.2 from unquoted YAML), and never
on frozen concepts (R15a). Every other v3.2 rule is a warning everywhere in
v3.2.0. `checkConformance` reads the marker from the root index itself and
takes `opts.sourceOfTruthTypes`; `validate`, the edit hook and
upgrade-check U3 pass the instance's `okf.sourceOfTruthTypes`; run,
heartbeat, direction and init use the default. `conformance.ts` exports
`V32_RULES`. The post-run verifier (`verifyConformanceBundle`, called after
every local and cloud run, `run-core.ts:392`, `direction-core.ts:283`)
turns every V32_RULES issue into a warning before it computes `ok`. Test:
a temp brain built directly with the marker and an undated fact
(migration would hold the marker, R8) fails `validate` with exit 1,
and a FakeProvider run on it passes the verifier with the issue among its
warnings.

R8. **The 3.2 migration is opt-in.** `okf migrate --to 3.2` (dry run by
default, `--write` to apply). Before a brain carries the marker, plain
`okf migrate --check` and upgrade-check U2 do not count pending 3.2
backfills, so a plain pin bump stays green; once the marker is set they
include the 3.2 step. How it runs: `migrateBundle` first collects every
concept's type, `date`, `memory-layer`, frozen state and the evidence
targets, and passes them to `migrateFile`. Date backfill: the ISO date at
the start of the file name, else the date part of `generated.at` as
written (its own offset); write `date:` after `title:` and
`x-animamesh-date-inferred: true` on the next line; anything else is a
listed leftover to date by hand. A `date` in another form is reported,
never rewritten. Edge backfill takes the cited concept's current `date`:
in a flow mapping, insert `, x-animamesh-as-of: YYYY-MM-DD` before the
closing `}`; in a block mapping, add a line. When the citing concept's
`generated.at` is earlier than the cited date, or it has no `generated`,
do not backfill; list it. Frozen files are reported, never edited. The
existing post-condition (re-parse and compare) applies. The marker goes on
the root index after `okf_version`, and is held (like `version-held`)
while any non-frozen source of truth is still undated or any path leftover
remains, so migration never creates an error. While the marker is held, upgrade-check
U0 fails with "the 3.2 marker is held: migrate listed N leftovers; fix them
and rerun `okf migrate --to 3.2 --write`", which names the real cause.
Migrate never edits `verified` or `generated`.

### Accuracy fixes (the docs said something the code does not do)

R9. Today's footnote rule `okf/footnote-source` is a warning, and fires
only when the file has at least one source id (trust.ts:355-361). v3.2
keeps that rule exactly as it is. The new case, footnotes in a scoped file
that declares no source ids, gets its own rule id
(`animamesh/footnote-no-sources`, in V32_RULES), so the hook filter in R3
neither hides v3.1 findings nor floods unmarked brains. Neither becomes an
error in v3.2.0 (corrects Q8's "fails").

R10. `export-local` knows no engine path today; only `okf hook install`
does (`ENGINE_DIR`, written to the per-machine `.claude/settings.local.json`).
See R18 for how skills find the engine.

R11. `okf upgrade-check --baseline <folder>` only reads a copy; nothing in
the engine writes one. The dream baseline is a folder (R16).

R12. The deprecated list in agent context is in `knowledgeTrustSection`
(`run-core.ts:638-652`, capped by `MAX_TRUST_LIST` at `:612`; it already
names a string `superseded_by` at `:640-645`). Declared reads are
`run-core.ts:758-800`, which read raw text with no frontmatter.

R13. Upgrade-check U10 and U11 only warn, and all gates live in one
`checkUpgrade` function. WP2 splits it into per-gate functions, and the
dream check adds its own failing rules for the log and lineage.

R14. `test/okf-lineage.test.ts:60-68` checks a `prior` edge, which stays
quiet in v3.2: keep it unchanged and green. The broad quiet rule is written
in `docs/okf-v0.3.md:299-300` and the `lineage.ts:39-40` comment; WP1
updates both in the same commit.

R15. Smaller corrections: "OKF v0.3 section 7" means section 7 of
`docs/okf-v0.3.md` ("Extension keys and house keys"), not SPEC section 7
(Actors). Today's quiet rule ignores the role, so `prior` edges into live
concepts can flag now. The edit hook's matcher is `Edit|MultiEdit|Write`
on bundle Markdown, and it reads only `cwd` and `file_path` today; reading
`session_id` is new. The always-allowed actors also include the configured
cognition's `<provider>/<model>` (direction focus updates). The actor
check's agent half runs only when `identity.agents` is set, and its member
half only when `identity.members` is set. `docs/sample-brain/` already
exists (about 50 concepts, the Harborlight claims chain): extend it, keep
its chain valid. Migrate tests already exist in `test/okf-v03.test.ts`:
extend them.

R15a. **"Frozen" has one meaning in these docs:** what `migrate` already
never edits, a concept that is `immutable`, the constitution (or an
inherited one), or a `mirror-of` copy (migrate.ts:218). Lineage's quiet
rule is a separate test, a citing concept that is deprecated or
`immutable` (lineage.ts:96), and the docs say that in words instead of
"frozen". Upgrade-check U8 keeps its own narrower list (immutable or
constitution, upgrade-check.ts:101-104).

### Gaps filled (defaults the docs did not state)

R16. **Dream plan and check contracts.** `okf dream plan [--json]
[--baseline-out <folder>]` lists candidates (notes tagged
`memory-layer: working` or `episodic`) by folder; grouping by topic is the
agent's call. It never offers decisions, `immutable` records, the
constitution, sources of truth that carry no `memory-layer`, `log.md` or
`memory-layer: semantic` pages. A candidate cited as evidence is offered
with "cited as evidence by N; lineage will follow the successor". It
copies the bundle to `$TMPDIR/anima-mesh-dream-<brain id>-<yyyy-mm-dd-hhmm>/`
(or `--baseline-out`, refused inside or around the brain) and prints the
path. `okf dream check [--baseline <folder> | --since <rev>]` (default
`--since HEAD` in a git brain) fails on: anything deleted; an absorbed note
without `status: deprecated` and a successor; a split without
`x-animamesh-superseded-by`; a prune without `x-animamesh-retired-reason`;
a dream page whose `generated.at` is not fresh or whose `generated.by` does
not name the dreamer; an absorbed note not cited as `prior`; an original
not cited as `evidence`; a footnote on the dream page that does not
resolve; markings that do not cover the absorbed notes' union; an
`x-animamesh-history` entry of an absorbed note missing from the dream page
(same `as_of` and `was`); an absorbed note's `date` not recorded as
`x-animamesh-as-of` on its `prior` entry; anything the plan excludes being
deprecated or edited (other than being cited); a missing `log.md` entry
with files and words before and after; a touched file that fails
`validate`. One failing test per rule, named after the rule.

R17. **The dream page.** It keeps the absorbed notes' type, sets
`memory-layer: semantic` (so it is neither a source of truth by type nor a
dream candidate), and its `date` is the latest as-of among the absorbed
notes.

R18. **Skills reach every brain.** Engine skills live in
`templates/skills/<name>/`. `export-local` copies `SKILL.md`,
`references/` and `scripts/` (never `evals/` or a workspace) to
`<brain>/.claude/skills/<name>/` with a stamp file
`.anima-mesh-skill.json` (`{ engine, version }`). It replaces only folders
that carry the stamp, refuses and reports a same-named folder without one,
and creates `.agents/skills -> ../.claude/skills` only if `.agents/skills`
is absent. `init` already runs `export-local` when the roster has a hub,
so new brains get the skills. Skill scripts find the engine from
`engine.localPath` in `animamesh.config.json` (relative to the brain; add
`localPath` to the `InstanceConfig` type), then the `ANIMA_MESH_ENGINE`
environment variable; they run `node <engine>/dist/cli.js` when built,
else the engine's tsx; otherwise they print the exact command for the
person to run. They never write an absolute home path into a committed
file. The skill must work without its scripts: on a locked-down laptop the
agent follows the references and runs the check where the engine runs.
`templates/skills/dream-workspace/` goes into `.gitignore`.

R19. **Edge dates.** `x-animamesh-as-of` is a `YYYY-MM-DD` date. It belongs
on every non-prior edge to an in-bundle concept with a valid `date`. An
edge flags "fact changed since cited" when its as-of is earlier than the
cited concept's `date` (dates compared as written). The history entry with
the latest `as_of` on or before the edge's as-of names the value the edge
relied on ("was ..."); with none, the message says the value predates the
recorded history. A `prior` edge never flags "fact changed". An edge
without an as-of never flags "fact changed"; "upstream changed" still
applies. After migration, `animamesh/edge-as-of` warns on an `evidence`
edge to a dated source of truth that has no as-of.

R20. **Read dates are a convention in v3.2.0.** Most edges in real brains
point outside the bundle, so a required read date would flood. Only the
shape of `x-animamesh-read-at` is checked (a date when present), migration
never backfills it, the dream skill and the working agreement tell agents
to add it, and `okf lineage --flagged` counts external evidence citations
that have neither `x-animamesh-read-at` nor `last_modified`. (Narrows Q2's
"every external citation has a read date" to a report; listed under
"Needs the operator's eye".)

R21. **History shape.** Each `x-animamesh-history` entry is `{ as_of:
YYYY-MM-DD (required), was: one-line string (required), sources: [ids of
this file's own sources entries] (optional; keep an old source as a
`prior` entry so its id resolves), recorded: RFC 3339 date-time with
offset (optional) }`, oldest first, each `as_of` earlier than the next and
than the concept's `date`. `validate` checks the shape as warnings
(`animamesh/history`). The append rule is checked by comparing before and
after: upgrade-check U5 and `okf dream check`. A person who confirms an
inferred date deletes `x-animamesh-date-inferred`; `okf lineage --flagged`
prints how many inferred dates remain. History entries use plain `as_of`
because they sit inside an `x-animamesh-*` key.

R22. **`okf lineage` contract.** `okf lineage <path> [--depth n] [--json]
[--strict]` and `okf lineage --flagged [--json] [--strict]`; a path with
`--flagged`, or neither, is a usage error (exit 2). JSON carries
`schema: "anima-mesh/lineage@1"`. Exit 0, except `--strict` exits 1 on any
direct flag (the ripple does not count).

R23. **Agent reads.** Reads use the bundle the run already loads. A
declared file that is absorbed is replaced by its live successor(s) under
"<decl> (absorbed into <successor>; showing <successor>)". A declared
folder drops absorbed notes before the 20-file cap, then adds live
successors not already listed, within the cap, with one line naming the
skipped notes. Instance-root reads (drafts) are never skipped. The trust
section lists only deprecated concepts with no resolvable successor and
collapses the rest into "N absorbed or replaced; read the replacement".
Explicit read-requests stay literal in v3.2.0.

R24. **Claims gaps.** Q5's rule is back: an outward output (type in
`okf.outwardTypes`) with no `sources` or no footnotes warns
(`animamesh/unsourced-output`, never an error). The "intent is not
support" default is now a rule: a claim whose footnotes cite only
`intent` sources warns, and its tier reads as unknown.

R25. **The working agreement.** The scaffold's `standardsPack` (written
into every new brain's CLAUDE.md) still teaches that `date` is the domain
date and that a changed fact becomes a new dated event. WP1 rewrites it:
`date` is the as-of; a changed fact is edited in place with an
`x-animamesh-history` entry; edges to dated facts carry
`x-animamesh-as-of`; external citations carry `x-animamesh-read-at`. The
rollout copies the same lines into each existing brain's CLAUDE.md in the
migration commit.

R26. **Every existing brain stays dreamable.** A brain whose supporting
notes carry no `memory-layer` tags gets no candidates. The dream skill's
playbook teaches tagging supporting notes `memory-layer: working` before a
first dream, and the definition of done checks `okf dream plan` on a
migrated scratch copy of each real brain.

R27. **Scratch copies** are made with `rsync` that leaves out
`node_modules`, `.env*`, `.dev.vars` and `.wrangler` (keeping `.git`), and
the check reruns after WP5 with the final rules.

### Order and plan changes

R28. **The first real dream comes after the tag** (Q10 had it second). The
personal brain pins tags, and the dream waits for the eval bar (R4). The
package order is unchanged: WP1 dated facts and dream-safe lineage, WP2
dream plan and check, WP3 the dream skill, skill install and evals, WP4
claims and multiplayer, WP5 OpenTelemetry files, WP6 sample brain, docs
and the tag, WP7 rollout and the first dream. WP8, the story film, is new
(R31); it depends only on WP6 and may run before or after WP7.

R29. **Docs are incremental.** Every work package updates the docs its
change touches in the same commit (WP1 fixes the contradicted lines in
`docs/okf-v0.3.md` and `docs/lineage.md` at once). WP6 is the full pass:
new docs (`docs/dreaming.md`, `docs/upgrading-to-v3.2.md`,
`docs/telemetry.md`), updated docs (README, CHANGELOG, `docs/README.md`
read order and media table, `docs/lineage.md`, `docs/okf-v0.3.md`,
`docs/memory-layout.md`, `docs/local-agents.md`, `docs/local-only.md`,
`docs/architecture.md`, `docs/storage.md`), the engine CLAUDE.md
architecture screen, `templates/README.md`, `test/README.md`, and the
`brain-setup` skill. Operator, 2026-12-12: "incremental documentation as
well as updating existing ones".

R30. **The sample brain is part of the goal**, not a side task: code,
skills, sample brain and docs ship together. WP6 extends
`docs/sample-brain/` with members and aliases, dated sources of truth, a
fact changed in place with history, its flagged claim and the ripple, a
working workspace and its dreamed page, an output with all three tiers and
a confirmed inferred claim, an `okf credit` example and a trace example;
`test/sample-brain.test.ts` asserts each. For the dream check it builds
the before state in a temp copy by reversing the sample's dream (drop the
dream page and its log entry, restore the absorbed notes' status), since
tests keep no static fixture files; WP6 may choose another way and record
it.

R31. **The story film (new WP8).** One premium motion graphic that tells
the v3.2 upgrade story: short (about 45 to 75 seconds), silent so the
operator can narrate it live, 1920 x 1080 at 30 fps, rendered locally with
HyperFrames (free and local: no cloud render, no paid voices or clips). It
must clearly beat both the v3.0.4 lineage film (`docs/lineage-trace.gif`)
and the animated HTML explainers made during planning. Every word and
number on screen comes from the sample brain or real CLI output of the
built engine. Built with the HyperFrames skills (storylines, spec, design,
build, `hyperframes check`, frame-by-frame QA, a review that names the
weakest shot). The skills load only in the operator's HyperFrames
workspace and need its `hyperframes` launcher, not `npx` (path and rules
in `local-only/`). Size budget: the repo gets a short GIF cut (at most
about 20 seconds and 5 MB, 960 px wide) and a still PNG in `docs/`,
embedded in the README and `docs/dreaming.md`; the full master goes to the
operator's video folder, outside the repo. It lands on `main` as a docs
commit and rolls into the next v3.2.x tag. Operator, 2026-12-12: "premium motion
graphics... tell this upgrade in one good solid motion graphics that's not
super long".

R32. **WP3 runs in the main thread**, but its eval iterations may run in
subagents while WP4 and WP5 are coded in the main thread; only the main
thread writes engine files. The README row for WP3 says "evals running"
until the bar is met or the gap is recorded.

### Smaller fixes

R34. **The eval bar lines up.** "Readable for agents" gets a bar: the
grader names the topic, what was decided and what is still open correctly
on every run. New deterministic assertion on `changed-fact`: every claim
flagged "fact changed since cited" before the dream is still flagged on the
dream page. Every fixture has at least 3 notes per expected dream page, so
the compression bar can hold. Every eval dream page passes the plain `okf`
profile. The eval runner follows skill-creator's "Running and evaluating
test cases": a fresh temp copy of `evals/fixtures/<name>/` per run (a full
instance with config), `node templates/skills/dream/evals/grade.mjs <run
dir>` for the deterministic assertions, the grader subagent for judgment,
and skill-creator's `aggregate_benchmark` (Python dev tooling on the
operator's machine only; the skill's own scripts stay node). No HTML
viewer, since no person reviews mid-goal. The definition of done copies
the full bar from 05.

R35. **The manual beat.** The beat token lives in the brain's env file,
which sessions never read. After the Worker redeploy the session checks
health; the beat evidence is the next scheduled beat in the ledger, or a
beat the operator fires. Neither is a credentials stop.

R36. **Rollout wording.** "Dry run" means `okf migrate --to 3.2` without
`--write`. The scratch-copy check uses `--write` on copies. The company
brain gets the scratch-copy check only; its real brain is untouched until
after the talk. WP7 tells the operator before the Worker redeploy (F1) and
before the first dream (F2), and goes ahead unless they said otherwise.
F2's conditions are marked notes excluded, `okf dream check`, commit,
push, and a before and after report.

R37. **Checklists and small gaps.** Boxes are ticked in
DEFINITION-OF-DONE.md itself, with the evidence beside each. New boxes:
the plain `okf` profile shows no new findings on `init` output, on migrated
scratch copies and on every eval dream page; `okf lineage --strict` exits
1 on a flag; `okf dream plan` lists candidates on each migrated scratch
copy (R26). The README progress table's column is "Last commit" (a commit
cannot hold its own hash). Spec section 2 lists `okf dream plan --json`
and `okf dream check --baseline`; the spec's docs and sample lists match
WP6. OpenTelemetry: `okf lineage` shows the sessions and runs that wrote a
concept, and the edit hook's per-session trace file sits in the same
`traces/` folder as the run traces.

R38. **GOAL.md for a fresh context.** It states the target (tag before
2026-12-28; the demo is 2027-01-04) and the baseline: `pnpm verify` green
at `ebaa397` in about 14 s (641 tests, plus 59 Worker tests and 14 web
tests; Node 20.19.5, pnpm 10.29.1), and `validate` clean with 0 warnings on
the sample brain under both profiles. "No new errors" also means no new
warnings, except rules named here. A package in progress shows "in
progress: <done>; next: <part>" in the README. Tools by their real names:
the advisor tool; the Workflow tool when the session has Ultracode on,
otherwise subagents; `/code-review` before the tag.

R39. **Small defaults the editors surfaced.** The dream baseline folder
uses the config's brain id, else the brain folder's name. "The originals" a
dream page must cite as `evidence` are the `evidence` source entries of the
notes it absorbed. The sample brain is migrated in WP6 and carries the
marker, so it shows the strict profile; `docs/sample-brain/README.md` is
updated with its new examples. `docs/README.md` has a "Diagrams" section,
not a media table: the film's GIF and still get rows there. Upgrade-check
learns that the marker is held by running the 3.2 step as a dry run.
`okf migrate --to 3.2` on a brain still before v0.3 runs the v0.3 step
first, in the same dry run or write. The engine checkout holds at the tag
until WP7's Worker redeploy, since the Worker builds from the working tree
(04, WP6 and WP7). A flag survives a dream only through the dream page's
own edges, so every `evidence` entry the page carries from an absorbed
note keeps the `x-animamesh-as-of` that note recorded (the earliest, when
several did), and `okf dream check` fails a later one (rule 12a in 01).

### Leaks fixed forward

R33. A few instance details had slipped into the first version of these
docs. They are generalized now; details are in `local-only/`. None was a
secret, and the operator chose to fix forward. "Company laptop" where it
described the operator's own machine now reads "a locked-down laptop"; the
operator's quoted words stay verbatim.

### Needs the operator's eye (taken as defaults; overturn any time)

- R4: the first real dream may go ahead with a judgment bar short, if
  every deterministic assertion passes and there are zero invented facts.
- R8: the 3.2 migration is opt-in (`okf migrate --to 3.2`).
- R9: a footnote that resolves to nothing stays a warning (Q8 said
  "fails").
- R20: read dates on external citations are a reported convention, not a
  rule (Q2 said every external citation has one).
- R28: the first real dream comes after the tag (Q10 had it second).
- R31: the film is silent, for live narration, rendered locally with
  HyperFrames.
- Build (WP4, WP6): once a brain is marked, the edit hook reports the
  v3.2 warnings on whatever file a session edits, and an already
  footnoted file that lists sources without footnotes gets
  `animamesh/uncited-source` on its next edit. On the scratch copies,
  dozens of files on the personal brain and a handful on the company
  brain would draw such a report when next edited (the counts are in
  `local-only/`). They are warnings: the hook reports them and the edit
  stands. The pressure is to footnote or mark sources `guidance` as files
  are touched, never to drop a source. If it is too noisy, marking can
  wait; nothing in v3.2 needs the marker except the 3.2 errors.

## Changes during the build

Append here, newest first, with the date and the reason, whenever the build
departs from the spec (a key renamed, a check moved, a scope cut).

- 2026-12-13 (WP3, before the tag): R17 (the dream page keeps its
  notes' type, is `memory-layer: semantic`, and its `date` is the latest
  as-of among the notes it absorbed) was taught by the skill but checked
  by nothing. D17 now checks it in `okf dream check`, with failing tests
  for each part. All 42 with-skill eval pages of iterations 1 and 2 meet
  it, so it moves no eval result. The type part applies when the notes
  share one type.
- 2026-12-13 (WP8, after the tag): the v3.2.0 build prints D17 in
  `okf dream check`, after D16. The film's check list now carries its
  rows, so its source text equals the v3.2.0 output again. No frame
  changed: the list's window holds D11 to D16 when its scroll stops, and
  every row after D16 sits below it (as U4 to U9 always did); a snapshot
  matches the master. The GIF and still in `docs/` are those frames.
- 2026-12-13 (WP7, the first dream's scope): the first attempt, two
  application workspaces whose notes were dense and mostly over the
  6,000-character read cap, passed `okf dream check` but was not
  committed. It split more than it folded (more pages than notes, most of
  the words kept), against the brain's own "fewer, fuller files" rule; it
  dropped links to fit, which the skill forbids; and a dream page is
  permanent (D13), so a later rule could not re-dream those folders. It
  was kept as a rehearsal in the brain's ignored `local-only/` with what
  it found for the engine, and the first dream ran on one event whose
  three notes fit one page. The rule for topics bigger than one page is a
  v3.2.x follow-up and the operator's call (split an event into parts, or
  a higher cap for dream pages).
- 2026-12-13 (WP7, where the dream ran): 04 says to run the first dream
  in a Claude Code session in the brain, so its edit hook checks each
  write. `claude -p` in the brain could not sign in (the CLI's own login
  had expired; signing in needs the operator), so the dream ran in a
  subagent of this session, which ran the brain's edit hook by hand
  (the same `src/okf-hook.ts`, the hook event on stdin) after every write
  to the bundle.
- 2026-12-13 (WP6, a fix forward): one evidence line in the release
  commit `cf37fae` quoted a private section title that named a person.
  The next commit, `12355f0` (the tag), replaced it with a pointer, as
  R33 did; the line stays in `cf37fae`'s history, since rewriting `main`
  needs a force-push only the operator can ask for.
- 2026-12-13 (WP3, a fourth eval iteration): R4 says to tag anyway if
  the eval bar is still unmet after three iterations. Iteration 3 met the
  deterministic floor, but one run invented a fact (a reviewer's advice
  written as a decision while shortening), and the first real dream
  needs zero invented facts, so it would have been blocked. A fourth
  iteration ran with one skill change (advice stays advice until a note
  records it as decided, in `page-shape.md` and `failure-modes.md`): 195
  of 195 deterministic assertions and zero invented facts, so the first
  dream is not blocked. Two of its runs were collected before their
  dreamers finished; both were collected again and regraded. The one
  short judgment result (talk-prep run 2's citation support, 93%) and
  the needle-recall tie with the baseline are recorded in 06.
- 2026-12-13 (WP3, eval iterations): the evals ran three iterations
  (`06-dream-eval-results.md`). Iteration 2 reran only the with-skill
  configuration and carried iteration 1's baseline (`run.mjs carry`),
  since the baseline never sees the skill; iteration 3 did the same. The
  skill's examples are set outside the eval fixtures (one draft example
  that mirrored a fixture was replaced before iteration 3 ran).
- 2026-12-12 (WP6, the code review of v3.1.0..HEAD): a max-level
  review (six finder angles, one verifier per candidate, a sweep) kept 21
  findings, all fixed with tests. Behavior that changed:
  - `identity.agents` and member `aliases` are advisory: a malformed one
    is an `animamesh/actor-member` warning, never a `brains/config` error
    (that would have stopped linked-brain reads), and a malformed member
    no longer crashes `validate` or the edit hook.
  - `okf migrate --to 3.2` replaces an empty `date:` key and an
    unrecognized marker value instead of writing a second key, and a
    target it cannot date gives no as-of to the files that cite it.
  - Lineage compares an edge into an absorbed note with the note itself
    (retiring froze it), never with its page: a flag the edge had before
    the dream stays, none is added (a dream never clears a flag, now also
    for other concepts' edges into the notes). Edges into a pruned note
    stay quiet.
  - D13 treats a decision tagged `memory-layer: working` as a decision
    (never offered, never retired) and fails an edit to a note retired
    before this dream. D16 measures the file as read (`Concept.chars`),
    not re-serialized YAML. Numeric footnote ids (`id: 1` for `[^1]`) and
    numeric history values (`was: 140`) count as written, in every check.
    Footnote markers in code spans and code blocks are examples, not
    citations.
  - A bundle read-request for a retired note gets a first line naming
    its successors as bundle paths (the trust section counts absorbed
    notes in one line, R23, so this is where the paths are).
  - The CLI exits only after stdout drains: a `--json` report over 8 KB
    through a pipe was cut at 8192 bytes.
  - The skill scripts take an explicit `--instance` first, then the
    brain the skill is installed in, then the working folder, and run the
    engine's current source when the checkout has it (a leftover build
    never wins). The eval runner refuses to re-prepare an iteration
    without `--force`, its summary reads the manifest, and the engine copy
    holds a real copy of `yaml` instead of a link to this checkout's
    `node_modules` (through the link, `node_modules/..` reached the skill
    and the evals). Iteration 1's engine copy was fixed the same way
    before its second and third runs; its first-run baselines had that
    path and their reports say they did not use it.
  - `okf trace <id>` prefers an exact id to a prefix; a damaged trace
    line costs that line, not the file.
  - The sweep after verification found four more, also fixed with
    tests: a claim's tier no longer depends on which claim was asked
    first (a tier worked out while a citation cycle was cut is never
    cached); U6 leaves `date` out only when the edit added it as
    inferred, so correcting a wrong inferred date with a new `generated`
    passes; `okf.sourceOfTruthTypes` and `okf.outwardTypes` are read as
    lists only, and a malformed one is an `animamesh/okf-config` warning
    (in `V32_RULES`) instead of a crash or a substring match; a git
    baseline that fails to load no longer leaves its temp folder.
  - The evals found two more: `--help` ran the command it followed (a
    plan wrote a baseline), and `okf dream plan` outside a brain copied
    whatever folder it was in. `--help` now prints the usage and does
    nothing else, and `okf dream plan|check` refuses a folder with no
    `index.md`.
- 2026-12-12 (WP3, the check the skill is written against): writing
  the references against the real check (each one assembled into a
  fictional brain and run) found gaps between the spec and `dream.ts`,
  fixed in code. D12a read only the last evidence entry per original, so
  "one entry per as-of" passed only in one order: it now takes the
  earliest as-of across the page's entries. D8 and D11 asked every page of
  a split note to carry all of the note's evidence and history; the spec
  says each page carries its part, so now the pages between them must
  (D10 markings and D12 still hold on every page). D8 compares a relative
  non-concept path (an asset) by its bundle path, so a page in another
  folder can cite it. New rules: D2a (retiring changes only `status`,
  `superseded_by`, `x-animamesh-superseded-by`,
  `x-animamesh-retired-reason`), D12b (a dream never clears a flag: an
  absorbed note's "upstream changed" or "fact changed since cited" edge
  stays flagged on a page it went into, which needs the note's
  `last_modified` snapshot carried), D16 (a page fits the 6000-character
  read cap, whole file). D13 now also keeps the originals the notes cited
  and every concept built on an absorbed note unchanged (an original may
  gain only an inferred `date` with `x-animamesh-date-inferred: true`, so
  a date without the flag fails), and fails retiring anything that is not
  a working or episodic note. `animamesh/history` accepts two entries with
  one `as_of` (two merged notes may each have recorded a value for one
  date), and a source an `x-animamesh-history` entry names counts as cited
  for `animamesh/uncited-source`. Known limit: a later dream on a topic
  writes a new page; it never edits an earlier dream page (D13).
- 2026-12-12 (WP4, claims): what real brains showed. Run on the
  operator's brains, the checks as specified added a large number of
  warnings where there had been none, and a sample showed two misfires.
  (1) The split candidate, as written, fires on records: a fact file that
  lists several facts with one document each is one topic with disjoint
  sources, and most hits were such records; sources alone cannot tell a
  topic. So `animamesh/split-candidate` applies only where the contract is
  one topic per file: dream pages (`memory-layer: semantic`), outward
  outputs and claims files. It groups claims over support sources only
  (`evidence`, `prior`, untyped; an ask or a rule is never a lineage of
  its own) and counts a group only when it holds an original, so a dream
  page whose notes cite nothing in common stays quiet (tested both ways).
  Splitting stays the dreamer's judgment, graded by the Split eval. (2) The
  checks skip frozen and deprecated files, like A11 and A12: a retired or
  immutable file can never be fixed. `animamesh/uncited-source` stays as
  specified (untyped sources included; only `intent` and `guidance` are
  exempt), and its message asks for a footnote or the `guidance` role,
  never for dropping a source. Sentences are read per paragraph (wrapped
  lines joined), with footnote markers either side of the stop. The
  sample brain's sent outline gained one footnote to its draft, so it is
  back to 0 warnings (R38). Under "Needs the operator's eye": once a brain
  is marked, its hook reports `uncited-source` on any edit of an
  already-footnoted file that lists untyped sources without footnotes.
  Rule ids: `animamesh/footnote-no-sources`, `animamesh/uncited-source`,
  `animamesh/split-candidate`, `animamesh/unsourced-output`,
  `animamesh/intent-only-claim`, `animamesh/actor-member`, all in
  `V32_RULES`. The actor check always allows the roster's own cognition as
  `<harness>/<model>` of each agent concept and its configured override,
  which is the actor a direction writes on a focus update.
- 2026-12-12 (WP3, skills and evals): the build config emitted
  `dist/src/cli.js` while `package.json`'s `bin` and the skill scripts
  expect `dist/cli.js` (`rootDir` was the repo root); `tsconfig.build.json`
  now sets `rootDir: "src"`, the layout `templatesDir()` already assumed.
  The eval runner gives dreamers an engine copy (the built CLI,
  `package.json`, the agent templates, `node_modules` linked) with no
  skill, evals, keys or docs, each brain in its own temp folder, so no run
  can read an answer key and the baseline never sees the skill. Its steps
  are prepare, collect, the judgment grader, then `grade` (`grade.mjs`
  merges into `grading.json` and recomputes the summary) and `summary`.
  `okf dream check` D14 now needs a line containing "before" and one
  containing "after", each with "<n> files" and then "<n> words" on the
  same line; a stray "after" elsewhere in the entry no longer decides it.
  `installEngineSkills` is shared by `export-local` and `init`, which
  installs the skills whenever it composes a hub.
- 2026-12-12 (WP2): how `okf dream check` finds the dream, which the docs
  left open. Dream pages: new or changed `memory-layer: semantic` pages,
  plus the live successors of notes newly deprecated since the baseline.
  Absorbed notes: newly deprecated notes, plus baseline candidates a page
  cites as `prior` (so a note cited but not retired fails D2). The
  originals of D8 are the absorbed notes' `evidence` entries, minus notes
  absorbed into the same page. D6 requires an actor in `generated.by`, and
  `--dreamer <actor>` (with `*`) pins it. D14 reads the added log text: a
  line with "before" and one with "after", each with "<n> files" and "<n>
  words"; a lost old line also fails D14. D15 compares validate errors
  bundle-wide. With no dream since the baseline it checks only D1, D15 and
  the gates. The reused gates are U4 to U9 (`runBundleGates`); U10 and U11
  only warn. `checkUpgrade` is now one function per gate. The baseline
  loading (folder or git) is shared by upgrade-check and dream check; the
  plan's copy goes to `$TMPDIR/anima-mesh-dream-<brain id or folder
  name>-<yyyy-mm-dd-hhmm>/` and is refused inside or around the brain, or
  in a non-empty folder. New warning `animamesh/successors` (the shapes of
  `x-animamesh-superseded-by` and `x-animamesh-retired-reason`) joins
  `V32_RULES`. On migrated copies, the personal brain's plan lists
  candidates and the company brain's lists none: it needs the playbook's
  tagging step first (R26).
- 2026-12-12 (end of WP1, advisor review): citing a note as `evidence`
  makes it a source of truth, so an evidence edge can turn a file nobody
  edited into an `undated-truth` error in a marked brain. So: the edit hook
  also reports it on the citing file (tested); `okf dream check` (WP2)
  fails on any new error anywhere in the bundle, not only in touched
  files; the dream skill (WP3) dates a cited original with
  `x-animamesh-date-inferred: true` (which upgrade-check treats as
  non-content, and confirming it by deleting the flag is trivial too); the
  `talk-prep` fixture holds an undated in-bundle transcript. `okf dream
  plan` excludes sources of truth by type only (`typedSourcesOfTruth()`),
  so evidence-cited working notes stay candidates (R16). Focus records
  follow successors like declared reads. `okf lineage <path>` with
  `--strict` or `--json` exits 2 on a missing concept.
- 2026-12-12 (WP1, scratch-copy check): both real brains' copies migrated
  with `okf migrate --to 3.2 --write`: no source of truth needed dating by
  hand, the marker was set, no new errors, no new findings under the plain
  `okf` profile, and `okf upgrade-check` passed U0 to U11 with no FAIL. The
  only new warning is an `animamesh/edge-as-of` where the citing file
  predates the date of what it cites (a named v3.2 rule; the rollout adds
  that as-of by hand). Migration added no lineage flag. Numbers in
  `local-only/`.
- 2026-12-12 (WP1, migrate and upgrade-check): `okf migrate --to 3.2` on a
  brain still before v0.3 runs the v0.3 step first, in the same pass, and
  the marker waits for `okf_version` 0.3. Deprecated concepts are history,
  not sources of truth: `sourcesOfTruth()` leaves them out, so they are
  never dated by migrate nor flagged by `undated-truth`, and their edges
  get no as-of backfill. A frozen undated source of truth is reported and
  does not hold the marker (conformance only warns on it). The leftovers
  that hold the marker (`undated-truth`, `date-form`, `marker-held`) join
  `BLOCKING_LEFTOVERS`; `edge-as-of` and `frozen` do not block.
  Upgrade-check learns that the marker is held from a `--to 3.2` dry run
  the CLI passes in (`migrate32`); U5 fails a changed or removed
  `x-animamesh-history` entry (history only grows), like a verification.
- 2026-12-12 (WP1, conformance): `animamesh/undated-truth` and
  `animamesh/edge-as-of` run in the `animamesh` profile only (they need the
  brain's rules; the plain `okf` profile stays the OKF spec), while the
  shape checks `animamesh/history` and `animamesh/edge-date` (one id for a
  malformed `x-animamesh-as-of` or `x-animamesh-read-at`) run in both, as
  every family check does. `edge-as-of` skips deprecated and frozen citers.
  Two existing test fixtures gained a `date` on an undated fact. The
  operator's two real brains and the sample brain still validate with 0
  warnings.
- 2026-12-12 (WP1, lineage): decisions the docs left to the build.
  `--strict` on one concept counts only that concept's own edges (a flag
  deeper in the tree belongs to another concept, which is the ripple; the
  exit code never depends on `--depth`). The ripple follows non-prior
  edges from concepts that are not deprecated, an edge into an absorbed
  note also counts as built on its successors, and a concept with a flag
  of its own is listed once, under the flags. The "absorbed into" label is
  hidden when the only successor is the citing file itself (a draft's
  `prior` edge from its own final). Bracketed notes on an edge are joined
  with "; " (the spec's examples), not ", ". JSON field names: `asOf`,
  `readAt`, `lastModified`, `factChanged` (`citedAsOf`, `currentAsOf`,
  `was`), `absorbedInto`, `retired`, `via`; tree nodes add `successors`;
  the bundle report is `flagged`, `builtOn` (`path`, `through`) and
  `counts`. "Upstream changed via" is computed to a fixpoint over the
  whole bundle, so it never depends on the order concepts are read in.
- 2026-12-12 (before the build): the review fixes and the operator's
  three additions, R1 to R39 above. They change Q2, Q8 and Q10 as noted in
  the table.
