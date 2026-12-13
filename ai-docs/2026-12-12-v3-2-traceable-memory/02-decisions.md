---
type: decisions
title: "v3.2 decisions: the grilling, the answers and the defaults"
date: 2026-12-12
relates-to: [INTENT.md, 01-upgrade-spec.md, 03-current-state.md]
author: claude-code (Opus 5.5), operator-directed
status: settled 2026-12-12; append changes made during the build at the end
---

# v3.2 decisions

Twelve questions in four rounds, each with a recommendation, then two final
questions. The operator answered by voice; transcription slips are read
back where they mattered ("scale" means skill, "streamable" and "streaming"
mean dreamable and dreaming, "previous day" means previous date).

## The questions and answers

| # | Question | Recommendation | Answer |
|---|---|---|---|
| Q1 | Scope of v3.2.0 | One minor, cut on laptop versus cloud; Worker work as v3.2.x patches | **Yes** |
| Q2 | What "dated" means | Every source of truth has an as-of date; every external citation has a read date; recorded time is `generated.at`; missing as-of is an error in the animamesh profile | **Yes**, later softened: warn on a pin bump, error only after migration (see corrections) |
| Q3 | When a fact changes | Supersede with a new dated file | **Reopened.** Replaced by Q9 |
| Q4 | Two kinds of dreaming | A code pass that writes directly, plus an agentic pass through the draft gate | **Changed:** "agentic first... with code where it makes sense." Code guides (plan) and gates (check); no code pass rewrites the brain |
| Q5 | What counts as one claim | A footnoted statement | **Yes**, through Q7 and Q8. Unsourced outward outputs warn, not error |
| Q6 | The demo | Three beats on the sample brain; drop OpenTelemetry | **Changed:** the operator demos on their personal brain; OpenTelemetry is in; must be OKF compliant |
| Q7 | Which extra files go away | Claims live inside the output; no attribution sidecar; the supersede chain is Q9 | **Yes**, provided existing brains upgrade cleanly and stay dreamable |
| Q8 | The split rule as a check | One file, one lineage: unresolved footnote fails, uncited source warns, disjoint footnote groups warn as a split candidate; tier and as-of per source entry | **Yes** |
| Q9 | A fact that changes, in one file | Edit in place with dated frontmatter history; "fact changed since cited" | **Yes**: "edit in place... as long as we keep a history... note its previous date" |
| Q10 | Order of work | (revised after the operator asked why we can't dream today) dream-safe lineage and dates, then the dream skill and first dream, then claims, then OpenTelemetry; tag when 1 to 4 are done; PROV, brain to brain and `okf size` as patches | **Yes**: "aligned"; dreaming as a large skill with references, built with skill-creator, with agentic evals and a `dream check` outside the skill |
| Q11 | Brain to brain without the Worker | Pull over existing links, same owner only, receiver's owner or approver accepts, tasks in `ops/nags.md`, notify derived from drift | **Yes** |
| Q12 | OpenTelemetry shape | (a) engine runs write span files, (b) the edit hook writes session spans; (c) live export later | **Yes to (a) and (b)**: optional and off by default; must work on company laptops that allow no new executables; no live export |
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
4. **New errors would break a minor release.** New rules warn on a pin
   bump and become errors only after migration, and never in the cloud
   verifier.
5. **Credit cannot come from git.** The engine writes no commit trailers
   and laptop sessions commit as the operator. `okf credit` reads
   footnotes, `sources[].author` and `generated.by`.
6. **Tiers are advisory.** `author` is typed text and `verified` is per
   file. Tiers are a report, not a gate. This is the honest "what broke"
   beat for the talk.
7. **The Worker changes.** `run-core.ts` and conformance are imported by
   the heartbeat Worker, so v3.2.0 needs a redeploy.
8. **Coverage checks are scoped.** 79 of 164 sourced files in the
   operator's personal brain (and 50 of 81 in the company brain) have no
   footnotes. Checks apply only to claims files, outward outputs and files
   that already use footnotes.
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
- The company brain upgrades after the talk; the company-laptop brain gets
  written steps.

## Changes during the build

Append here, newest first, with the date and the reason, whenever the build
departs from the spec (a key renamed, a check moved, a scope cut).

- (none yet)
