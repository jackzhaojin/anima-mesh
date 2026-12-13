---
type: current-state
title: "v3.1.0 code map against the v3.2 proposal"
date: 2026-12-12
relates-to: [README.md, 01-upgrade-spec.md, 02-decisions.md]
author: claude-code (Opus 5.5, six read-only readers plus a critic, operator-directed)
status: snapshot of tag v3.1.0 (HEAD ebaa397); decisions listed here as open were settled in 02-decisions.md
---

# v3.1.0 code map

Six read-only readers mapped each area of the original feature-set proposal against the engine at v3.1.0, with file:line references, then a critic checked the whole map. This is the ground truth the build starts from. Key findings were spot-checked by hand (lineage.ts:106, okf-v0.3.md:251, brains/core.ts:194-219, drafts.ts:26-28, run-core.ts imports from the Worker). Line numbers are as of v3.1.0 and will drift as the build lands.

The "Proposal corrections" lists are where the original proposal misstated what v3.1.0 has. The "Decisions it raised" lists were open at mapping time; their answers are in [02-decisions.md](02-decisions.md).


## Time and changing facts: dates on sources of truth, fact history (valid time vs recorded time), and flagging claims built on superseded facts

**Size:** M - the deterministic core (narrowed quiet rule plus a 'source superseded' edge flag, a dated-source warning, a bundle-wide flagged report, date/filename/year consistency checks) is a few hundred lines with tests; the risk that could make it L is the bitemporal schema choice and back-filling dates in existing brains without voiding verifications.

### What exists

- Seven distinct date notions already exist: `date` (house key, domain date), `generated.at` (last meaningful content change), `verified[].at` (check time), `stale_after` (review-by instant), `sources[].last_modified` (edge snapshot), `synced:` on inherited constitutions, and log/filename ISO dates. (`docs/okf-v0.3.md:80-95,162-166,277-280; src/okf/conformance.ts:391-394; src/okf/log.ts:22`)
- Timestamp parsing follows OKF v0.3: RFC 3339 date-time with offset, or date-only meaning UTC midnight; isDateOnly rejects impossible calendar dates. (`src/okf/trust.ts:101-134`)
- Trust is time-aware: a verification counts only if its `at` is at or after `generated.at`; older events stay as history and show up as 'verified only before the last change'. (`src/okf/trust.ts:164-190, 424`)
- Freshness exists only as `stale_after`; unparseable counts as stale, and stale concepts are listed in `okf trust` and in every agent's Knowledge trust section. (`src/okf/trust.ts:217-226; src/cli.ts:582; src/harness/run-core.ts:621-636`)
- Lifecycle is `status` (draft|stable|deprecated, unknown is not stable) plus a single-path `superseded_by`; setting them is a lifecycle edit that does not move `generated.at`. (`src/okf/trust.ts:202-215, 293-299; docs/okf-v0.3.md:147-160; src/okf/upgrade-check.ts:56`)
- The Knowledge trust section lists deprecated concepts with their resolved replacement, capped at 12 entries per list. (`src/harness/run-core.ts:612, 638-652`)
- `okf lineage` flags an edge 'upstream changed' when the source's `generated.at` is later than the edge's `last_modified` snapshot, or later than the citing concept's own `generated.at` when there is no snapshot. (`src/okf/lineage.ts:93-117; docs/okf-v0.3.md:277-293`)
- Edges are quiet when the citing concept is deprecated or `immutable: true`, and for ANY edge whose source is deprecated. The tested intent is narrower: only 'the deprecated draft never flags its replacement'. (`src/okf/lineage.ts:96,106; test/okf-lineage.test.ts:60-68; docs/okf-v0.3.md:299-300`)
- `downstream()` already computes what was built on a concept by scanning, so finding the claims built on a superseded fact is cheap. It is only used by the per-path CLI view. (`src/okf/lineage.ts:119-129, 176-180; src/cli.ts:559-567`)
- The animamesh profile requires a `date` only on `decision` and `event` concepts (A2); the check is a prefix regex, so 2026-02-30 passes. (`src/okf/conformance.ts:303-306, 449-454`)
- Instances can already require a date on any type through a concept-type schema (`date: { kind: date, required: true }`, `strict: true` makes it an error), with no engine change; isDateValue is also prefix-only. (`src/okf/schema.ts:159-161, 193-194, 229-235`)
- A8 warns only on compact `yyyymmdd` names and `okf iso-dates` renames them; A6 checks that decisions and events sit under some year folder. (`src/okf/conformance.ts:340-358; src/okf/iso-dates.ts:15-38, 119-146`)
- Family checks warn on malformed `generated.at`, `verified[].at`, `stale_after` and `sources[].last_modified`, plus date-only precision on generated/verified, but never require any of them. (`src/okf/trust.ts:301-347`)
- log.md is date-grouped newest first under `## YYYY-MM-DD`, enforced as warnings; addLogEntry is the only writer and refuses a non-ISO date. (`src/okf/log.ts:42-101`)
- `okf upgrade-check` U5/U6 fail when a verification is rewritten or `generated.at` moves backward, and warn when `date` or `stale_after` moves. These run only during an upgrade check, not in validate or the edit hook. (`src/okf/upgrade-check.ts:192-250`)
- The documented convention for a changing fact is to update evergreen facts in place and record the change as a separate dated event or decision. Nothing requires that event to link to the fact. (`docs/memory-layout.md:83-96; src/init/scaffold.ts:497`)
- The focus file has a date-based freshness fallback (30 days after `date` when there is no `stale_after`), which is the only place age-by-date is used. (`src/harness/focus.ts:30, 180-189`)
- OKF v0.3 explicitly defers validity windows, source drift signals and a `refuted` event to extension keys (§12.2), and says staleness SHOULD come only from `stale_after`. `usage_window` is a usage-count window, not validity. (`docs/okf-v0.3.md:363-368; src/okf/trust.ts:56; OKF SPEC §5.1, §5.2, §11, §12.2`)
- In the public sample brain 16 of 32 concepts have no `generated`. Every source-of-truth file in the worked chain (founder-boundary, harborlight-media, the engagement, taxonomy, sam-tran) has only `date`, so edges to them can never flag drift. (`docs/sample-brain/bundle/facts/founder-boundary.md:1-4; docs/sample-brain/bundle/crm/orgs/harborlight-media.md:1-5; src/okf/lineage.ts:104,113`)
- Descriptor sources carry their date only in prose ("founder direction in chat, 2026-07-14") and are rendered as 'described, not a path'. (`docs/sample-brain/bundle/crm/engagements/2026-harborlight-content-audit/2026-07-29-audit-claims.md:7-12; src/okf/lineage.ts:169`)
- Context sources (onedrive, github-docs, gmail, calendar, drive, brains) are fetched live and labelled 'fetched this run'. The ledger has no source-read action, so when a source was read is not persisted anywhere a concept can cite. (`src/sources/registry.ts:18-44, 62, 77; src/ledger/ledger.ts:9-21`)

### Gaps

- (a) No rule requires a date on a source of truth. A2 covers only decision/event types, and 'source of truth' has no mechanical marker (no type or role says 'this is a fact layer'), so 'always dated' has nothing to attach to yet.
- (a) There is no structured date on descriptor sources (conversations, calls, verbal asks); the date lives in prose. The spec-consistent fix exists but is unused: OKF `sources[].last_modified` means 'when the source itself last changed', which for a conversation is when it was said.
- (a) Nothing records when a source was read, as distinct from which version was read. `last_modified` snapshots the source's version, live context-source reads are never persisted, and brain:// and external edges are never drift-checked.
- (a) `date` is ambiguous on evergreen records. The docs call it the domain date, but on a crm-org or fact it neither moves when content changes nor says 'true as of', so it is not an as-of.
- (b) There is no valid-time notion anywhere in the engine: no valid_from, valid_to, as_of, or interval. A grep finds only the reserved `usage_window` and the 'deferred upstream' doc line.
- (b) Recorded time is a single value. `generated.at` keeps only the last content change, the prior value of a fact is overwritten in place, and history lives in git. Synced brains (no git, v2.4+) have no engine-readable history at all.
- (b) There is no distinction between change (true then, not now) and correction (never true). Both collapse into an in-place rewrite or deprecated+superseded_by, and OKF's `refuted` event is deferred upstream.
- (b) The explaining dated event is not linked to the fact it changed, so 'what did we believe on date X' cannot be reconstructed from the bundle.
- (c) Claims built on a superseded fact are silent. lineage.ts:106 quiets every edge to a deprecated source (wider than its tested intent), and superseding never moves `generated.at`, so even without the quiet rule the time comparison cannot fire.
- (c) No drift or superseded signal reaches anyone automatically. Lineage flags exist only in per-path `okf lineage` output, not in `okf trust`, the agents' Knowledge trust section, validate, or the v3.1.0 edit hook.
- (c) There is no warning when a write cites a deprecated concept as `evidence`, `guidance` or `intent`. Only a `prior` edge to a replaced draft is the intended use.
- A single `superseded_by` path cannot record a fact that splits into two successors.
- No check ties filename date, `date:` and year folder together: A6 accepts any 4-digit folder, and A8 checks only the compact form.
- Date checks are inconsistent. conformance.hasDate and schema.isDateValue accept 2026-02-30, while trust.isDateOnly rejects it. `usage_window.from/to` are OKF timestamp keys but are never validated.
- The append-only history protections (U5/U6) run only in `okf upgrade-check`, so day-to-day writes can rewrite a verification or move `date` without any warning.

### Proposal corrections

- The proposal never addresses the operator's time requirement. It has no field, rule or acceptance criterion for dated sources of truth, valid time, fact history, or flagging claims on superseded facts.
- §4 'Originals stay in git' assumes git. Synced brains have run without git since v2.4.0 (docs/storage.md:9-12; upgrade-check --baseline exists for them), so an in-place fact rewrite there leaves no engine-readable history.
- §5.4 dreaming retires absorbed concepts as `status: deprecated` + `superseded_by`. Because lineage.ts:106 quiets every edge to a deprecated source, every claim built on compacted material goes silent, and the deprecated list in agent context truncates at 12 (`MAX_TRUST_LIST`, run-core.ts:612). The proposal does not notice this.
- §5.4 `okf dream check` requires 'the new page carries no verified until a check after its generated.at'. That is already guaranteed for any page with a fresh `generated.at` (trust.ts:172-177); the check actually needed is that the page has a new `generated.at` rather than one copied from its inputs.
- §5.4 `okf dream plan` picks 'files older than N days', but working and episodic notes are not required to carry `date` or `generated` (A2 covers only decision/event; memory-layout.md:105-108). OKF also says staleness SHOULD come only from `stale_after`, so there is no reliable age field to select on.
- §5.6 says cross-brain lineage 'flags upstream changes like it does locally', and the notify row promises 'an upstream-changed flag in the person brain'. Locally the flag appears only when someone runs `okf lineage <path>` on one concept (cli.ts:559-567). There is no bundle-wide, ambient, hook or agent-context flag to mirror.
- §2 lists `last_modified` snapshots as present lineage without noting two limits. They are optional, and they are inert when the source has no `generated.at`, which is true of every source-of-truth file in the public sample brain.
- §5.1 claim tiers treat 'Stated' as the strongest tier, using the time-bound example "I'm presenting on January 4." Tiers carry no as-of date, so a stated claim that later stops being true keeps its top tier with no expiry or supersession signal.

### Hard parts

- Mechanically defining 'source of truth' so 'always dated' can be checked. Options are per-type via config or ontology, per edge (every `evidence` edge from a claims/deliverable concept must carry a date), or per layer. Each one draws a different line around existing brains.
- Back-filling dates without destroying trust. Adding `generated.at: now` to an old fact voids every existing verification (trust.ts:172-177; the sample's corporate-identity already shows this), so a migration must date sources with a different key or keep the original instant.
- Modelling bitemporal facts in plain markdown. Valid time needs x-animamesh-* keys (OKF §12.2), and recorded-time history needs one of: a version chain of files (bloats the bundle and fights compaction), an in-file history list (agents must keep it true), or git (absent in synced brains).
- Narrowing the deprecated-source quiet rule (lineage.ts:106) changes tested behaviour (test/okf-lineage.test.ts:60-68) and the documented rule (docs/okf-v0.3.md:299-300). It must stay quiet for the successor's own `prior` edge and for immutable decisions, while flagging evidence/guidance edges on a superseded fact.
- Separating change from correction (superseded vs refuted) without waiting for OKF. Choosing extension keys now risks a later rename if OKF settles §12.2 differently.
- Time zones. Date-only values are UTC midnight (trust.ts:127-134) but domain dates are local, so same-day comparisons between a date-only snapshot and an offset `generated.at` can misorder.
- Cross-brain time. brain:// edges are never drift-checked, so a superseded fact in a linked or parent brain cannot flag the child's claims until cross-brain lineage exists.

### Decisions it raised

- What must carry a date, and how strictly? Options: (1) every `sources` entry gets `last_modified` (said-at for descriptors, version for bundle paths, source change for URLs); (2) only chosen source-of-truth types get a required `date`/as-of via ontology schemas; (3) both. Warning by default, or error under the animamesh profile?
- Which keys carry time? (A) Reuse OKF only: `date` as domain/valid date, `generated.at` as recorded time, `last_modified` on edges. (B) Add `x-animamesh-valid-from` / `x-animamesh-valid-to` for a true valid interval. (C) Add a single `x-animamesh-as-of` on facts.
- How does a changing fact keep its history? (i) Today's convention: in-place rewrite plus a dated event, with history only in git and none in synced brains. (ii) A new version file, with the old one deprecated + `superseded_by` + valid-to (in-bundle chain). (iii) An in-file `x-animamesh-history` list of prior values with intervals.
- Should the engine distinguish change from correction (an `x-animamesh-refuted` / retired-reason), and should claims on a refuted fact flag harder than claims on a superseded one?
- Where should 'built on a superseded fact' surface: a validate warning (and so the edit hook), `okf trust` / a bundle-wide `okf lineage --flagged`, the agents' Knowledge trust section, or a gate that blocks outward outputs? Should an immutable decision built on a since-superseded fact get an informational flag?
- Should age-by-date freshness (like focus.ts's 30-day fallback) extend to facts, which departs from OKF's SHOULD that staleness comes only from `stale_after`? Or must every time-sensitive fact carry an explicit `stale_after`?
- Should 'when a source was read' (access time) be recorded separately from 'which version was read', for example by ledgering context-source reads with a citable id?

**Demo idea from this reader:** "A fact changes on stage." Run `okf lineage` on the sample client note: the clean chain from note to claims to the founder-boundary fact. Then the founder's boundary changes: the old fact is deprecated with `superseded_by` and a valid-to date, and a new dated fact is written. On v3.1.0, re-running lineage shows nothing, and the audience sees the silence. On v3.2, one red edge appears, '[source superseded on 2026-12-01 -> /facts/...]', only on the claim that rests on it. Then `okf lineage --as-of 2026-07-17` replays what the brain believed when the outline was sent. Pair it with a two-bar timeline graphic (valid time vs recorded time) for the fact.


## Lineage and claim tiers (proposal 5.1), checked against anima-mesh v3.1.0 (HEAD ebaa397)

**Size:** L. It reverses a documented design stance. It needs a new claim parser and model, conformance, scaffold and test changes together (invariant 5), and a CLI exit and JSON contract for lineage. The PROV export (M on its own) and the sample-brain rework need a new CI test, and per-claim trust runs into the file-level `generated.at` rule.

### What exists

- Lineage is one key on each `sources` entry, `x-animamesh-role`, with four values (intent, evidence, prior, guidance). The engine warns when the key is put on a concept instead of an entry. (`src/okf/trust.ts:69-71, 348-351, 364-366`)
- `upstream()` builds the typed edges. It compares the source's `generated.at` with the edge's `last_modified` snapshot and falls back to the derived concept's own `generated.at`. Deprecated or `immutable` concepts, and edges to deprecated sources, never flag. (`src/okf/lineage.ts:94-117`)
- A source with no readable `generated.at` never flags "upstream changed", and `brain://` and external edges are never checked for drift. (`src/okf/lineage.ts:104,113; docs/okf-v0.3.md:286, 292-293`)
- Downstream edges are computed by scanning and never stored. The tree is cycle-safe, and the text output marks "upstream changed since", "described, not a path" and "outside the bundle". (`src/okf/lineage.ts:119-182`)
- `okf lineage <path> [--depth n]` always exits 0 and has no JSON output. The module says it gates nothing and is only a reading aid. (`src/cli.ts:156, 559-567; src/okf/lineage.ts:42`)
- Path resolution drops `#fragment` and `?query`. A value with whitespace is a descriptor and a value with a scheme is external. So `claims.md#c1` already validates, but it resolves to the whole file. (`src/okf/lineage.ts:78-87; src/okf/conformance.ts:227`)
- Trust tiers (unverified, machine-confirmed, human-reviewed) are derived, never stored. Only verifications whose `at` is at or after `generated.at` count, and only a `human:` actor reaches human-reviewed. (`src/okf/trust.ts:44, 172-190; test/okf-v03.test.ts:70-85`)
- `verified` and `generated` are per file: one `generated.by` actor and a list of `{by, at}` events for the whole concept. Nothing below the file can carry a check. (`src/okf/trust.ts:147-162, 250-256`)
- Trust is advisory only: the gatekeeper does not read tiers, and agents get a "Knowledge trust" section in their context with no gate behind it. Lineage flags are not passed to agents at all. (`src/okf/trust.ts:23-25; src/harness/run-core.ts:614-650`)
- Claim-level citation already exists as a convention: a body footnote `[^label]` is the join key to `sources[].id`. A label with no matching id warns, but only when the file declares at least one id. (`src/okf/trust.ts:270, 355-362; docs/okf-v0.3.md:125-126; src/init/scaffold.ts:488; test/okf-v03.test.ts:142`)
- `sources[].author` (a human source is `author: human:<id>`) is only checked for actor shape. `LineageEdge` does not carry `author`, so lineage cannot tell a source a person stated from any other source. (`src/okf/trust.ts:342-344; src/okf/lineage.ts:47-58; docs/okf-v0.3.md:124`)
- Every OKF family check is a warning by design (SPEC §11). Hard errors exist only in the animamesh profile, for example `animamesh/untyped-md`. (`src/okf/trust.ts:272-278; src/okf/conformance.ts:211-214; docs/okf-v0.3.md:40-51`)
- upgrade-check fails when verification history is rewritten (U5) and when a tier rises with no new verification (U7). It warns on any new `human:` verification and asks for confirmation that the check really happened. It cannot prove who wrote the entry. (`src/okf/upgrade-check.ts:190-216, 252-269; test/upgrade-check.test.ts:48-100`)
- `substance()` treats `resource`, `last_modified` and `x-animamesh-role` on sources as non-content. Any other new key on a source entry, such as a tier, counts as a content change. (`src/okf/upgrade-check.ts:79-99`)
- The docs choose "medium" lineage on purpose and reject per-claim derivation graphs and content hashes as too costly for agents to keep true. (`docs/okf-v0.3.md:245-251; docs/lineage.md:143-145; CHANGELOG.md:143-144`)
- The sample brain has a three-bucket chain. The claims file (`type: claims`, written by claude-code) holds four numbered claims, each footnoted to source ids. The output cites the claims once with `[^claims]`, glossed as "claims 1 to 4". (`docs/sample-brain/bundle/crm/engagements/2026-harborlight-content-audit/2026-07-29-audit-claims.md:1-38; .../2026-07-30-follow-up-draft.md:8-33`)
- `type: claims` is a sample-brain convention only: no engine code knows about claims. (`grep of src/ finds only src/init/scaffold.ts:488`)
- The v3.1.0 edit hook re-validates only the file just written after each Claude Code edit, which is a natural place for a claim coverage check. (`src/okf/edit-hook.ts:65-121; docs/okf-v0.3.md:190-232`)
- The drafts prompt tells cloud agents to put `sources` with roles on drafts. This is a prompt rule only. (`src/harness/drafts.ts:183-184`)
- Run live on v3.1.0, the sample brain validates with 0 warnings. `okf trust` reports 0 human-reviewed, 1 machine-confirmed and 31 unverified concepts, plus 16 unattributed (no `sources` and no `generated`). (`pnpm cli validate docs/sample-brain; pnpm cli okf trust --instance docs/sample-brain`)

### Gaps

- The engine has no claim model: nothing parses, counts or addresses an individual claim, and the sample's `type: claims` is a house type only.
- The footnote check works in one direction only. It never flags a sentence with no footnote, a source no footnote cites, or a footnote whose edge is not `evidence` (trust.ts:355-362).
- An output cannot point at one claim in a claims file as data: `#anchor` is dropped (lineage.ts:79), so the "sentence to claim 1" trace in docs/lineage.md:99-101 and lineage-map.png exists only in prose and images.
- `x-animamesh-tier` or anything like it does not exist, so there is nowhere to record stated, sourced or inferred.
- There is no machine-readable lineage output (no `--json`), no PROV or other standard export, and no nonzero exit for missing evidence or upstream drift (cli.ts:559-567).
- There is no per-claim verification. `verified` lives on the file, and any rewrite of the file voids every check on it (trust.ts:172-177).
- Lineage flags never reach agents at run time; only the trust digest does (run-core.ts:622-650).
- Sources of truth do not have to be dated. In the sample, the org record, the boundary and the engagement carry only the house key `date:` with no `generated`, so they can never flag. Validity windows and a `refuted` event are deferred upstream (docs/okf-v0.3.md:366-367).
- No test loads docs/sample-brain (a grep of test/ and src/ finds nothing), so acceptance criteria written as "in the sample brain" have no CI.
- Inputs for the git-blame attribution sidecar are thin. No engine write adds commit trailers, the GitHub store commits as one configured identity (store-github.ts:315), and v3.0.2/v3.0.3 brains can run without git.
- Claim-level drift could be derived today without new storage: a claim's footnote label is a `sources[].id`, and that edge already has `upstreamChanged`. No code does this join yet.

### Proposal corrections

- The proposal presents per-claim lineage as missing, but it was rejected on purpose ("Tight ... Not adopted", docs/okf-v0.3.md:251; lineage.md:145; CHANGELOG.md:143). Section 5.1 reverses a documented decision, and the proposal should say so.
- "Credit stops at the file" overstates the gap. Footnotes keyed to `sources[].id` already join claims to sources, conformance warns on a label with no matching id (trust.ts:355-362), and the sample claims file footnotes every claim. What is missing is checking coverage and role, and addressing a single claim from an output.
- The `attribute` skill's "footnoted evidence edges" is the existing footnote convention (okf-v0.3.md:125-126), not a new format.
- "sources become qualified wasDerivedFrom with the role as prov:hadRole": as I read PROV-DM Table 4 (please confirm), prov:role is allowed on Usage, Generation, Invalidation, Start, End and Association, not on Derivation. The role has to sit on a qualified Usage of a generating Activity, or be encoded as prov:type or a namespaced attribute.
- The acceptance test "okf lineage --claims fails on a draft with an unsourced sentence" would already fail the shipped sample. The output's five sentences share one paragraph-end `[^claims]` (follow-up-draft.md:19-23), including "Happy to walk through it whenever suits you."
- Claim 4 in the sample cites only `[^boundary]`, which is a `guidance` edge (audit-claims.md:13, 31-32), and claim 2's `[^call]` is also guidance (line 12). An "every claim has an evidence edge" rule fails the proposal's own worked chain.
- "An agent that marks its own inference as stated fails validate, because the claim has no human author" checks a label, not an identity. `author` is free text with only its shape checked (trust.ts:342), and the agent-written claims file (generated.by claude-code, audit-claims.md:6) already carries `author: human:casey` (line 8). It can only be enforced once 5.2 signing exists.
- "No agent can promote a claim" is a prompt rule today. Nothing stops an agent from writing `verified: {by: human:x}`; the only response is an upgrade-check WARN (upgrade-check.ts:201-203). That conflicts with invariant 1, "Safety in code, never prompts".
- Promotion via "a verified { by: human:<id> } record" assumes claim-level verification. `verified` is per file (trust.ts:147-190), so it cannot attach to one footnoted claim, and editing any other claim in the file moves `generated.at` and voids it.
- "validate fails one that cites none" conflicts with the warnings-only family checks (trust.ts:272-278, SPEC §11). It would need an animamesh-profile error, and invariant 5 then requires matching changes to `init/scaffold.ts` and the tests.
- "Absent means unknown, which reads as inferred", together with flagging outward outputs, would flag every existing output in every brain. That contradicts "nothing is back-filled" (lineage.md:151-152).
- "Flagged for review before it leaves" assumes a gate that does not exist. Lineage gates nothing (lineage.ts:42) and the gatekeeper does not read trust (trust.ts:23-25), so gating outward actions on tier is new gatekeeper work.
- "Inferred ... names the agent in generated.by" assumes per-claim authorship, but `generated.by` is one actor per file (trust.ts:250-256). A claims file that mixes stated and inferred claims cannot name an author for each claim.
- "Writing an output never upgrades the claims under it" is already true by construction: edges point backward only and nothing writes upstream (lineage.ts:28-31; okf-v0.3.md:255-259). It needs no new work.
- "Sourced: ... or another concept" lets a claim that cites an inferred concept as evidence read as sourced, which launders an inference. The proposal applies the weakest-tier rule only to outputs; claims need it too, computed through the graph.

### Hard parts

- Grain mismatch: trust and freshness are per file (`generated.at` and `verified`) while claims are per footnote. Per-claim confirmation that survives edits to neighbouring claims needs per-claim timestamps or hashes, the "tight" level the docs reject, or one claim per concept file.
- Defining a claim deterministically in markdown. Sample outputs mix the outgoing text (a blockquote) with commentary such as "## Lineage" sections and "Sent by Casey...", so the check needs a scope marker or it flags commentary.
- "Stated" mixes up who said something with who recorded it. In the sample, Sam (a client, not a member) said it on a call, and Casey is the `author` (audit-outline-sent.md:11).
- Without commit signing (5.2), `human:` on `author` and `verified` can be forged. Any rule that rests on them is only advisory until signing exists.
- Tier through the graph: the weakest tier has to be computed across concept-to-concept evidence chains. `lineageTree` is already cycle-safe (lineage.ts:137-158), but tiers for intermediate concepts have no definition yet.
- PROV mapping fidelity. Descriptor sources ("founder direction in chat, 2026-07-28") have no IRI and need minted ids. `intent` has no PROV term short of a qualified association or actedOnBehalfOf. Verification events become Activities. Snapshots become qualified usage times.
- Keeping invariant 7: claim and PROV logic has to be pure `*-core` code if agents or the web Worker will ever read it, and it must import nothing from node.
- Backward compatibility: a claims check has to be opt-in or scoped by type, or every brain lights up on upgrade.

### Decisions it raised

- Reverse the documented "medium, not tight" lineage stance (okf-v0.3.md:251)? Options: (a) keep medium and add only an advisory footnote coverage report; (b) add an opt-in claim layer for `type: claims` and outward types only; (c) adopt claim-level lineage brain-wide.
- What is the claim unit? (a) a footnoted statement, which is the existing convention, already used by the sample, and gets drift for free through the id join; (b) one claim per concept file, which reuses verified, trust and lineage unchanged but is heavy for agents; (c) a sentence, which needs segmentation and fails the sample's pleasantries.
- Should the tier be stored or derived? (a) derived in code from the cited entries (human `author` gives stated, an evidence record gives sourced, otherwise inferred), the same way `trustTier` is never stored; (b) a stored `x-animamesh-tier` in a frontmatter claim list keyed by footnote id; (c) an inline marker in the body.
- Does human confirmation change the claim's origin, or add a separate axis? (a) inferred becomes stated, as proposed; (b) the claim stays inferred and gains human-reviewed through the existing trust tier, which keeps the fact that an agent originated it.
- Which roles count as support for a claim? (a) evidence only, under which the sample's claim 4 fails; (b) evidence or guidance; (c) per-type configuration.
- How strong is enforcement? (a) a report from `okf lineage --claims` with exit 1 and no gate; (b) an animamesh-profile `validate` error; (c) a gatekeeper check before outward actions, which is new safety code and needs a behavioral test.
- What does a missing tier read as? (a) unknown, not flagged; (b) inferred and flagged, which lights up every existing output.
- Should the system accept a forgeable "stated" tier before 5.2 signing, or ship tiers as advisory and say so?
- PROV shape and format: (a) put the role in prov:type (prior as prov:Revision) plus an `animamesh:role` attribute; (b) one Activity per write, with qualified Usage carrying prov:role. Separately, choose PROV-JSON or PROV-O Turtle. Neither needs a new runtime dependency.
- Must sources of truth be dated? For example, warn when an `evidence` target has no `generated.at`, so drift can fire, or let `date:` stand in.

**Demo idea from this reader:** Live in the terminal on the sample brain: run `okf lineage --claims` on the Harborlight follow-up draft. Each sentence of the note prints with a colored tier: stated by Casey, sourced from the org record, inferred by the agent, and the one inferred sentence is flagged. The presenter confirms that sentence as the human and re-runs; the flag clears and the check records who confirmed it and when. Then rewrite the org record (adding `generated`) and show only claim 1, and the one sentence built on it, turn \"upstream changed\". Finish with `okf prov export` rendered as a graph image. The existing lineage-trace.gif shows only the file-level trace, and the earlier AI Tinkerers talk page (docs/sample-brain/2026-08-04-ai-tinkerers-talk.md) never mentions lineage or claims, so per-sentence tiers plus a human confirmation is new to that audience.


## Memory layers, budgets and dreaming (proposal 5.3 and 5.4), mapped against the engine at tag v3.1.0

**Size:** L overall. `okf size` (wrapping the prompt renderer and the caps) and `okf dream check` (reusing gates U4-U11 plus new checks for successors, prior and evidence coverage, markings, dates and size) are about M together. The size jumps to L if dreams write from the heartbeat, which needs a new gated bundle-write surface with behavioral tests and Workers-safe code, or if declared reads and the trust section change.

### What exists

- `memory-layer` (working or episodic) is only a documented, optional producer field on supporting material, kept as a house key that is never renamed. No code in src/ or test/ reads or checks it. (`docs/memory-layout.md:104-110; docs/okf-v0.3.md:180-183; `grep -rn memory-layer src test` returns nothing`)
- A brain can already enforce a closed `memory-layer` vocabulary per type, with no engine change, by declaring a `concept-type` schema (enum, required, strict). (`src/okf/schema.ts:6-27; wired into validate at src/okf/conformance.ts:260`)
- Prompt inlining has hard caps in code: 5 newest events at 3000 chars each, declared reads at 6000 chars per file and 20 files per directory, 4 focus records at 3000 chars, and read-requests of 4 files at 12k each, 32k in total. Truncation and omissions are marked. (`src/harness/run-core.ts:611,658,726-727,786-797; src/harness/focus.ts:93-94; src/harness/read-requests.ts:38-40`)
- The root index.md, ops/calendar.md, ops/watch-list.md and ops/nags.md are inlined whole, with no clipping, into every agent's prompt on every run. (`src/harness/run-core.ts:693-696`)
- A directory in `reads:` is listed recursively and sorted lexically, and the first 20 names are inlined. In year folders with dated names that means the OLDEST records win the slots. (`src/instance/store-fs.ts:52-58; src/harness/run-core.ts:780-782`)
- `declaredReadsContext` inlines raw text with no lifecycle or layer filter, so deprecated fragments still take read slots and characters. (`src/harness/run-core.ts:758-800`)
- Per-agent inline cost can already be measured. `anima-mesh prompt <agent>` renders the exact prompt offline with a fake model, and every `run-completed` ledger entry carries the run's summed input and output tokens. (`src/cli.ts:136-137,819-859; src/harness/run-core.ts:300-312`)
- A deterministic way to signal the hub already exists: `conflictNotes` is computed from bundle paths and passed to the hub as `beatNotes`, so the brief raises it with the principal. (`src/harness/heartbeat-core.ts:160,244,262-267; src/harness/run-core.ts:474-475`)
- Lifecycle is `status: deprecated` plus a single-string `superseded_by`. A list value or a value without `deprecated` gets the `okf/superseded-by` warning. A partial supersession is recorded in `supersedes:` prose. (`src/okf/trust.ts:213-215,293-299; docs/okf-v0.3.md:148-157`)
- Every agent's prompt gets a Knowledge trust section that lists up to 12 deprecated concepts, each with its resolved replacement, plus stale and draft concepts. (`src/harness/run-core.ts:621-655`)
- `okf lineage` follows backward `sources` edges, 3 levels by default. Edges from a deprecated or immutable concept, and edges to a deprecated source, never flag "upstream changed". (`src/okf/lineage.ts:94-117,138-158; src/cli.ts:565`)
- Most of what `dream check` needs already exists as before-and-after gates in `checkUpgrade`: U4 (no concept lost), U5 (verification history kept), U6 (`generated` moves only with content), U8 (frozen records untouched), U9 (`superseded_by` resolves) and U11 (the log only grows). U0 refuses a baseline that already declares v0.3, so the function can't be reused as is. (`src/okf/upgrade-check.ts:126-139,179-319`)
- Trust restarts on rewrite automatically: only verifications at or after `generated.at` count, so a new dreamed page is unverified until someone checks it. (`src/okf/trust.ts:172-185`)
- The draft gate writes only under the instance `drafts/` directory. Drafts are never bundle concepts and never validated, are capped at 48 KB and 4 per run, and use category `reversible` with no approvalId, which means L3 plus a `draft-write` whitelist entry and no human review. No command promotes a draft into the bundle. (`src/harness/drafts.ts:26-28,37-38,99-107,170-185; `grep -rn promot src` finds no draft promotion`)
- The L2 `draft` ladder category has no caller anywhere in src. (`src/autonomy/ladder.ts:15-24; `grep -rn '"draft"' src``)
- The librarian template is L1 with `whitelist: []` and a weekly heartbeat, and its job is document-store intake that flags contradictions. Its line "at L2 your drafts land for approval" does not match the code, where drafts need L3. (`templates/agents/librarian.md:5,8-9,15-36`)
- The harness writes only two bundle files: ops/schedule.md and ops/focus.md. The docs say cloud agents never write concepts. (`src/harness/schedule.ts:107; src/harness/focus.ts:296; docs/okf-v0.3.md:221`)
- Schedule cadence is daily, weekly, monthly or quarterly. A whitelisted agent can wake another agent with a gated `schedule-request`. (`src/harness/schedule.ts:8-25,113-129`)
- Every log writer goes through `addLogEntry`, which inserts newest first and never rewrites an old entry. (`src/okf/log.ts:82-101`)
- Precedents for deterministic bundle rewrites outside the run path: `okf iso-dates --write` renames files and rewrites exact links (never the ledger), and `okf migrate --write` does mechanical v0.3 rewrites. (`src/okf/iso-dates.ts:1-13; src/cli.ts:690-711`)
- Detection that exists today: broken links (R4), unresolved path fields (R7), sync conflict copies (A7, the only dedupe) and `stale_after`. Index reachability is required in the docs but nothing checks it, and no code regenerates an index. (`src/okf/conformance.ts:190-257,331-338; src/okf/trust.ts:222-226; docs/memory-layout.md:68,146`)
- `markings` restrict sharing (mandatory and conjunctive) and `share` grants it (deny by default). The exporter's markings decide what leaves the brain. (`src/brains/core.ts:20-36,268-281`)
- The code already reads invariant 2 as: choosing files is judgment and belongs to the model, while code validates, serves and ledgers. (`src/harness/read-requests.ts:16-20; src/harness/run-core.ts:40-42`)
- Lineage policy rules out tight per-claim graphs and back-filling old records with edges. (`docs/okf-v0.3.md:251; docs/lineage.md:144-152`)
- The sample brain has 50 bundle concepts, no `memory-layer` files and one deprecated concept (the audit outline draft). (`docs/sample-brain/bundle (find | wc -l); docs/sample-brain/bundle/crm/engagements/2026-harborlight-content-audit/2026-07-15-audit-outline-draft.md`)

### Gaps

- Nothing in the engine checks `memory-layer` across types, there is no `semantic` value, and absent has no type-derived meaning (events and decisions are episodic by nature).
- There is no size report: no per-area or per-layer counts, no warning for a file over the 6000-char read cap or a declared directory over 20 files, and no budget key in config (src/instance/config-core.ts has none).
- No agent has a gated path to write or deprecate a bundle concept, and no command promotes a draft into the bundle. A dream that runs on the heartbeat has nowhere to land.
- Declared reads neither skip deprecated concepts nor prefer newer ones, so compaction alone may not shrink prompts or change which files get the 20 directory slots.
- No field records a retirement reason, and nothing gives a plural successor for a true split.
- No check flags a live concept whose evidence edge points at a deprecated source with a successor, so drift on that edge goes dark without anyone seeing it.
- No rule requires evidence edges to be dated: `last_modified` is optional, and descriptor sources are dated in words by convention only.
- [invariant 2] `okf size` is a reading aid like `okf trust`, and `okf dream check` is a verifier (before/after, exit 1). Both fit cleanly. An over-budget signal fits as a beat note to the hub, like conflictNotes.
- [invariant 2] `okf dream plan` fits only as a threshold report of candidates (age, layer, over cap). Deciding what merges into what is judgment (read-requests.ts:16-20), so the model should propose the plan and code should check it.
- [deterministic pass] Code alone can: size and cap report, exact-duplicate bodies by hash plus conflict copies, broken-link and renamed-path repair (iso-dates precedent), a list of concepts not reachable from the root index, stale and age candidates, and `dream check` gates.
- [deterministic pass, lineage] Code can compute the evidence closure of the absorbed notes and report originals the new page does not cite directly. It can also list downstream concepts that still cite an absorbed note, and flag evidence edges with no date. All of these are reports, never written edges.
- [deterministic pass, lineage] The only mechanical writes that keep trust (U6 treats them as trivial): refreshing a `last_modified` snapshot and repointing a `resource` to an exact rename. Adding a `sources` entry counts as a content edit.
- [agentic pass] The model groups notes by topic and writes the semantic page under its own `generated.by`. It cites each absorbed note as `prior` and re-reads the originals so it can cite documents and transcripts directly as `evidence`, with `last_modified` snapshots. It also footnotes claims and writes retirement reasons.
- [agentic pass, amplify] A dream can leave lineage stronger than before. It can turn word-only descriptor sources into resolvable store URIs, add the missing dates, keep contradictory dated facts as dated history rather than overwrite them, and surface contradictions the librarian is already asked to flag.

### Proposal corrections

- "writes the compact page through the draft gate (so a human can review before it applies), and marks absorbed concepts": the draft gate is L3 `reversible` with no approval. It writes outside the bundle and never validates drafts as concepts, has no promote step, and cannot touch bundle files, so it can't deprecate anything (drafts.ts:26-28,99-107).
- "run by the existing librarian agent template on a schedule": the librarian is L1 with an empty whitelist, and its job is document-store intake. Running a dream needs a new job, L3 and `draft-write`, and its L2 promise is already out of step with the code (librarian.md:5,9,34-35).
- "Default semantic when absent": `memory-layer` is documented only as a producer hint on `type: reference`. The harness already treats `events/` as a stream (run-core.ts:698-718), so a semantic default would mislabel every event and decision.
- "no size budget or signal that it's time to compact": hard caps already exist, with truncation markers, named omissions, an exact prompt renderer (`anima-mesh prompt`) and per-run tokens in the ledger. What is missing is a report and a threshold, not measurement.
- "No compaction operation; no way to record a split": a dream is many-to-one, which a single `superseded_by` on each absorbed note already records. Partial supersession has `supersedes:` prose (okf-v0.3.md:156-157), so the plural field is only for a true one-to-many split.
- `okf dream check` is described as new. Most of its rules exist as `checkUpgrade` gates U4, U5, U6, U8, U9 and U11, and "no verified until a check after generated.at" is already automatic through `currentVerifications`.
- "`okf lineage` on that page reaches every original": it reaches them only within the default depth of 3, and repeated dreams make chains deeper. Edges through deprecated notes are quiet (lineage.ts:96,106), so an original that changes no longer flags unless the page cites it directly.
- "A budget in config ... turns into a nag": code never writes ops/nags.md, which the principal maintains. The existing deterministic route to the principal is beatNotes to the hub (heartbeat-core.ts:262-267).
- "`okf dream plan` ... Writes a plan concept": a plan concept must itself be typed or it fails A9 (`animamesh/untyped-md`). Writing it from the heartbeat would be a new bundle write path, and choosing what to merge is judgment under the engine's own reading of invariant 2.

### Hard parts

- Drift goes dark. After a dream, the page's `prior` edges to deprecated notes, and every edge out of those notes, stop flagging. Unless the page cites the originals directly, a changed source of truth no longer shows up anywhere (lineage.ts:96,106).
- Compaction can grow the prompt. Each absorbed note joins the Deprecated list that every agent's trust section carries every run (up to 12 entries plus "and N more", run-core.ts:638-651), and declared reads still inline deprecated files.
- Densification is limited by the engine's own rules. `substance()` counts a new `sources` entry as content (upgrade-check.ts:85-90), so adding edges to an existing verified concept means moving `generated.at` and voiding its checks. Roles are judgment, and lineage.md:152 says nothing is back-filled.
- Merging has to respect markings, as a code rule with a behavioral test (invariants 1 and 6). The new page must carry the union of its inputs' `markings` and no wider `share` than their intersection, or a merge leaks a marked note across a link (brains/core.ts:24-28).
- A semantic page over 6000 characters (about 1000 words) is truncated whenever an agent declares it in `reads:` (run-core.ts:726,755-756). Dreaming therefore needs a target size, not just fewer files.
- Facts change over time. Merging dated notes can collapse "was X as of date A, is Y as of date B" into one undated statement. Code can require a date on every evidence edge, but only the model can decide which fact is current.
- Frozen records conflict. U8 fails on any change to an `immutable: true` record (upgrade-check.ts:101-104,271-280), while okf-v0.3.md:151-155 allows deprecating a decision. A dream has to exclude frozen records or settle the rule.
- For reuse, `checkUpgrade` has to be split: U0-U3 are upgrade-specific. If `dream check` ever runs as a post-run verifier in the cloud tier, it must live in a Workers-safe `*-core.ts` (invariant 7), and a synced brain needs the `--baseline <folder>` form.
- Dreaming is a new feature line, so under the versioning policy it is a minor (v3.2.0), agreed with the operator before work starts.

### Decisions it raised

- Where does the dreamed page get written? (a) In a local interactive session: a dream skill plus the v3.1.0 edit hook, with `okf dream check` before commit and no new write path. (b) On the heartbeat, through a new gated `concept-request` propose/dispose block approved through the gate store. (c) As a draft only, which a human promotes by hand.
- Should declared reads and the trust section treat deprecated concepts that have a successor differently? (a) Skip them and follow the successor. (b) Keep them, but sort directory reads newest first and collapse deprecated concepts that have a successor into one count. (c) Leave both unchanged and accept that prompts may not shrink.
- What may a dream absorb? (a) Only notes tagged `memory-layer: working` or `episodic`. (b) Those notes plus events, but never decisions, immutable records or the constitution. (c) Anything not frozen, as long as it gets a successor or a retirement reason.
- May the deterministic pass write? (a) Reports only: size, candidates, missing evidence edges, the drift-dark list and undated edges. (b) Also the mechanical edits that keep trust: snapshot refresh, exact-rename link repair, adding missing index lines. (c) Also adding lifted evidence edges, but only to the new dream page, which is unverified anyway.

**Demo idea from this reader:** Use a 10-note workspace in the public sample brain. Run `okf size` first: the agent that reads the workspace loses notes to the 20-file cap and the 6000-char truncation. A dream skill then writes one semantic page live in Claude Code, and `okf dream check` FAILs on a planted mistake, such as a note marked `markings: [finance]` merged into an unmarked shared page, or a note left without `superseded_by`. Fix it, rerun to PASS, and show `okf lineage --depth 4` reaching every original. Close with a side-by-side: edit one original and \"upstream changed\" fires on the page that cites originals directly (evidence edges lifted onto the page), but stays silent on the page that only cites the notes it absorbed. That gap is the pitch for keeping lineage through a dream.


## Multiplayer attribution and identity (proposal 5.2, plus the 5.1 attribution sidecar it depends on)

**Size:** M overall: the member-aware actor check in brainIssues, plus `okf credit` (LineageEdge.author, footnote counts, recursive walk), is S-M and fully deterministic. Signing-based strict mode and a blame sidecar are L, and they are partly blocked by synced storage, by laptop commits the engine does not make, and by the single batched cloud identity.

### What exists

- Actors are parsed by shape only: `<scheme>:<id>` (human, process, any other scheme such as team) or `<producer>/<version>` for agents. Only `human:` reaches the human-reviewed tier. (`src/okf/trust.ts:73-99, 189`)
- `generated.by`, `verified[].by` and `sources[].author` are already checked as actors. A malformed value gets an `okf/actor` warning. Nothing checks a well-formed actor against members. (`src/okf/trust.ts:303-308, 318-321, 342-344`)
- Per-input attribution already exists at the edge level: each `sources` entry can carry `author` (an actor), and `verified` is a list of actors. (`src/okf/trust.ts:229-236, 145-161`)
- Docs already set the convention `human:<member-id>` (member ids from animamesh.config.json) and list `process:` and `team:` as valid. The convention is written down but not enforced. (`docs/okf-v0.3.md:104-108, 124, 142`)
- MemberConfig has only id (slug), name, email, role (owner/approver/contributor/viewer) and brain. It has no GitHub login, chat-channel id or signing key. (`src/instance/config-core.ts:69-84, 99-106`)
- Members are validated: unique slug ids, a known role, at least one owner. In a brain with no members block, effectiveMembers derives one owner by slugifying the principal's name. (`src/brains/core.ts:162-187, 206-219`)
- The only member check in code is `gate approve|deny --by`. The handle is self-asserted on the command line and matched by id or email. Only its role is checked; the caller is not authenticated. (`src/cli.ts:319-334; src/brains/core.ts:222-244`)
- Approval records store `decidedBy` as a bare member id (`ada`), not as an OKF actor (`human:ada`). (`src/gates/approvals.ts:20, 53-60; src/cli.ts:332`)
- brainIssues(bundle, config) is the existing config-aware check. It already runs in both `validate` and the v3.1.0 edit hook, so an actor-membership rule added there would be checked as files are written, at no extra cost. (`src/brains/core.ts:303; src/cli.ts:251-255; src/okf/edit-hook.ts:86`)
- Harness verifiers run conformance without config, so the cloud tier never runs brainIssues. (`src/harness/verifiers-core.ts:26-29; src/harness/direction-core.ts:272-277`)
- The cloud store commits under one fixed identity, `animamesh-cloud` (author = committer), through the git data API. The message is a single subject line with no trailers. (`src/instance/store-github.ts:32-35, 283-317`)
- All engine commit messages are one-line subjects: `beat(<agent>): run <id8>`, `beat: wake consumed (...)`, `direction(<agent>): <channel> <id8>`, `beat(cloud): <date> - N run(s)...`, `direction: N processed...`. (`src/harness/run-core.ts:399; src/harness/heartbeat-core.ts:309; src/harness/direction-core.ts:290; workers/heartbeat/src/beat.ts:61-63; workers/heartbeat/src/direction-do.ts:330-332`)
- The cloud makes one commit per beat or per drain (flushPolicy: caller), so a single commit covers several agents' runs. (`workers/heartbeat/src/beat.ts:52, 61; workers/heartbeat/src/direction-do.ts:290, 330`)
- On the laptop tier the engine never commits: FsInstanceStore.flush is a no-op. Commits come from the operator's or the session's own git client. (`src/instance/store-fs.ts:112-115`)
- The engine never uses git blame or git log. Its only git calls are rev-parse, archive and check-ignore, used for upgrade-check and the hook. (`src/cli.ts:656-678, 963`)
- The GitHub store reads one tarball at the ref head and keeps no history. (`src/instance/store-github.ts:9-17, 113-123`)
- Synced storage has no git at all. History there is the drive's version history plus log.md and the ledger. (`src/instance/config-core.ts:121-131; src/init/scaffold.ts:446-448`)
- The cloud writes only two bundle concepts: ops/focus.md (sets generated.by) and the schedule concept (sets no generated). Drafts land outside the bundle, and their frontmatter, written by the model, is not checked. (`src/harness/focus.ts:295-296; src/harness/schedule.ts:91-107; src/harness/drafts.ts:142-143; src/okf/edit-hook.ts:24-25`)
- A focus change that a human asks for is attributed to the agent: generated.by is `<provider>/<model>`. The human appears only as a channel-native `sender` in the ledger and in the direction report. (`src/harness/direction-core.ts:151, 216-231, 246; src/harness/focus.ts:235-236, 295-304`)
- Direction senders are channel-native ids (Slack user id, email) checked against Worker allowlists and `direction.focusEditors`. They are never mapped to members. Deriving allowlists from member roles is on the roadmap. (`src/harness/direction-core.ts:55-56, 216-218; src/instance/config-core.ts:188-194; docs/layered-brains.md:228-233, 403-404`)
- Ledger entries carry `agent` (the agent name, or `channel-edge`) but no human or requester actor field. (`src/ledger/ledger.ts:9-21; workers/heartbeat/src/direction-do.ts:272-280`)
- The engine writes its own non-human actors: `anima-mesh/<tag>` at scaffold and `process:anima-mesh-brains-sync`. (`src/init/scaffold.ts:103; src/brains/inspect.ts:244`)
- LineageEdge drops `author`, so the lineage output cannot roll up by contributor yet. A regex for footnote references keyed to sources[].id already exists. (`src/okf/lineage.ts:47-58, 94-117; src/okf/trust.ts:265, 351-358`)
- `okf trust` loads the instance but ignores both the config and git. It reports tiers, lifecycle and unattributed concepts only. (`src/cli.ts:556-588`)

### Gaps

- No check of any actor against configured members: generated.by, verified[].by and sources[].author all pass as long as the shape is right.
- No registry of allowed agent or process actors exists in config. A 'declared agent' has nothing to be declared against.
- MemberConfig has no fields that link a member to a commit author, signing key, GitHub login or Slack/Discord id. The four namespaces (member id, channel sender, git author, OKF actor) are not connected.
- The engine writes no commit trailers (no run id, agent, Co-authored-by or requester), and cloud commits batch several runs under one identity.
- No git blame anywhere, and the GitHub store keeps no history. GitHub GraphQL does offer Commit.blame(path) and Commit.authors (which parses Co-authored-by trailers), but the store has no GraphQL client and calls REST only.
- No `okf credit`, no `.animamesh/` sidecar convention, and LineageEdge does not carry `author`.
- No human or requester field in the ledger. A direction-caused bundle write records the agent as generated.by and the human only as a raw channel id.
- The cloud tier never runs config-aware checks, so a cloud write naming a non-member would not be caught there.

### Proposal corrections

- Section 2 says `generated.by` is free text. It is not: it is parsed as an actor and malformed values warn `okf/actor` (src/okf/trust.ts:303-308). What is missing is the membership check, not the format check.
- Section 2 says 'one actor per file'. That holds only for `generated`. `verified` is already a list of actors, and every `sources` entry can carry `author` (src/okf/trust.ts:229-236, 342-344). The proposal never mentions sources[].author, which is the existing field `okf credit` should roll up.
- 5.2's 'declared agent `<harness>/<model>` pattern' assumes a declaration that does not exist. Actors seen in practice include interactive harnesses that are not roster agents (the sample brain uses `codex/gpt-6` and `codex/model-undisclosed`), engine actors (`anima-mesh/<tag>`, `process:anima-mesh-brains-sync`) and OKF `team:` (docs/okf-v0.3.md:104-108).
- 5.1's sidecar assumes commit trailers ('author and a worker footer'). The engine writes none; every flush message is a single subject line. The 'worker footer' comes from an operator's personal commit skill, not from the engine. On the laptop tier the engine makes no commits at all (src/instance/store-fs.ts:112-115).
- 5.2's strict mode assumes it can map keys to actors. MemberConfig has no key or login field, and `okf trust` reads neither config nor git today (src/cli.ts:569-588).
- 5.2's acceptance test ('agent writes human:<someone> without a matching signed commit is flagged') does not hold on the laptop. A Claude Code or Codex session commits with the operator's own git identity and key, so an agent claiming to be the operator passes. Only a claim to be a different member would be caught.
- Section 1 implies the cloud worker writes concepts alongside other writers. In fact the cloud writes only ops/focus.md and the schedule concept into the bundle. Most concept authorship happens in laptop sessions the engine does not commit for.
- The default-on idea collides with the engine's own sample. With no members block, the derived id for 'Casey Lund' is `casey-lund` (src/brains/core.ts:192-219), but the sample brain and docs use `human:casey` (docs/sample-brain/bundle/crm/engagements/2026-harborlight-content-audit/2026-07-17-audit-outline-sent.md:7; docs/okf-v0.3.md:324). A check switched on by default would flag the engine's own sample brain.

### Hard parts

- Git cannot tell an agent from its operator. Signing proves which key or machine made a commit, not whether a human or an agent typed the line, so strict mode authenticates commits, not actors.
- Cloud attribution through git blame resolves to `animamesh-cloud` and one batched commit per beat or drain. The ledger (runId, agent, path) is the better source there. A sidecar written in the same commit cannot cite its own SHA, so it would have to key on the runId.
- Blame is impossible in synced-storage brains (no git). Mechanical rewrites (okf migrate, iso-dates, path fixes) also reassign blame unless an ignore-revs list is kept.
- Blame answers 'who typed the line', not 'whose idea survived'. When an agent merges several inputs, blame names the agent. Credit has to come from evidence edges, which the agent writes itself: code can check that edges exist and that authors are members, but not that a paraphrase is faithful.
- Mapping a cloud direction to `human:<member-id>` needs a new member-to-channel-id link. Today's allowlists are Worker secrets and `focusEditors`, separate from members.
- OKF SPEC §11 says families never reject a concept. Any error-level actor check must stay in AnimaMesh's config-aware layer (brainIssues already has error-level rules), not in OKF conformance.
- Existing brains: turning the check on will flag legacy `human:<firstname>` ids. That needs an alias or a migration path (findMember already accepts id or email, src/brains/core.ts:222-225).

### Decisions it raised

- Actor check default: (a) warn by default, (b) off until opted in, or (c) warn by default with an `identity.strictActors` switch that makes it an error inside AnimaMesh's checks only, never OKF conformance?
- What counts as a valid non-human actor: (a) any well-formed `<producer>/<version>` (today), (b) only harness names in the provider registry, (c) only roster agents' harness/model, or (d) a new config allowlist such as `identity.agents: ["claude-code/*", "codex/*"]` plus always-allowed `anima-mesh/*` and `process:anima-mesh-*`?
- The single-player principal's human id: (a) the slugified name (`casey-lund`, current behavior), (b) a new explicit `principal.id`, or (c) accept the principal's email or any alias listed on the member?
- Identity bridge: add `github`, `chat` (Slack/Discord ids) and `signingKeys` fields to MemberConfig so commits and direction senders map to `human:<id>`, or keep those as separate allowlists and keep attribution at OKF level only?
- Strict signing mode: (a) drop it, (b) defer it, or (c) ship it scoped to 'human: actors on git-storage brains only', accepting and documenting that it cannot tell an agent session from its operator?
- Attribution sidecar source: (a) laptop git blame (git storage only), (b) ledger-based records written by the harness (works in Workers and synced brains), or (c) no sidecar, with `okf credit` built purely from evidence edges and footnotes?
- Should the cloud store write trailers (`AnimaMesh-Run`, `AnimaMesh-Agent`, `Co-authored-by`) and/or move to one commit per run instead of per beat? This changes flush policy and commit volume.
- When a human's direction causes a bundle write (focus.md today), should generated.by stay the agent with the human added as an `intent` source `author: human:<id>`, or should the human become generated.by?

**Demo idea from this reader:** Live in Claude Code, ask the agent to write a concept with `generated.by: human:bo` where bo is not a member. The edit hook from v3.1.0 already runs brainIssues and rejects the write on the spot ('human:bo is not a member of this brain'). Then add bo as a contributor, have two people and an agent feed one merged page, and run `okf credit` on it to print a per-contributor bar of surviving footnoted claims (human:casey 4, human:bo 2, claude-code/... 1 inferred).


## Human-to-brain provenance (proposal 5.5): directions, ledger ids, automatic intent edges

**Size:** M - the deterministic core (focus edge, a `(runId, action)` resolver in `okf lineage --instance`, member channel ids, runId in the direction prompt) is small. The proposal's full acceptance needs a draft-lineage check, a ledger-aware `why` path and cross-link redaction decisions.

### What exists

- A direction is one agentic run with a fresh `runId = crypto.randomUUID()` (or one supplied by the caller). It ledgers exactly three actions, `direction-started`, `direction-report-written` and `direction-completed`, and the ledger-completeness verifier checks all three. (`src/harness/direction-core.ts:111, 139, 145-152, 265-280, 286`)
- The `direction-started` entry records only `{ channel, sender, messageId }`. The message text is not in the ledger on success; it is only in the direction report. (`src/harness/direction-core.ts:145-152`)
- The direction report `reports/<date>-<agent>.direction-<runId8>.md` is written by the harness. Its frontmatter carries runId, channel, sender and date, and its body holds the verbatim message ('## Direction received'). (`src/harness/direction-core.ts:237-264`)
- The report already links forward from the direction to what it caused: it lists 'Drafts written this run' and 'Focus updated this run'. Those write entries (`draft-written`, `focus-updated`) also share the direction's runId in the ledger. (`src/harness/direction-core.ts:260-262; src/harness/drafts.ts:144-151; src/harness/focus.ts:297-304`)
- `LedgerEntry` has no id field, only ts, runId, agent, action, type, detail, gated and approvalId. The ledger is append-only, so existing entries can never gain a stored id. (`src/ledger/ledger.ts:9-21, 52-56; CHANGELOG.md (upgrade note: never migrate the ledger)`)
- With several files (synced shards or conflict copies), ledger reads drop exact-duplicate lines and re-sort all entries by ts. Ordinal positions are therefore a property of the read, not of the data. The GitHub store keeps pending appends in memory until flush. (`src/ledger/ledger.ts:72-88; src/instance/store-github.ts:235-252`)
- `(runId, action)` already works as a de facto key: the laptop Slack listener dedups on ledger `detail.messageId` for direction-started, direction-failed and direction-denied. It is unique only for once-per-run actions; `draft-written` repeats within a run. (`src/harness/slack-listen.ts:53, 80-86; src/harness/drafts.ts:123-154`)
- A failed cloud direction leaves no report. The ledger `direction-failed` entry is the only record and keeps the text truncated to 1000 characters. Denied knocks are ledgered under agent `channel-edge`, each with a fresh random runId. (`workers/heartbeat/src/direction-do.ts:271-280, 308-321`)
- Cloud directions are batched: `flushPolicy: "caller"` and one commit per drain with the message 'direction: N processed', with no runIds. Laptop per-run flushes put runId8 in the commit message. (`workers/heartbeat/src/direction-do.ts:297, 330-332; src/harness/direction-core.ts:289-291`)
- The sender is a channel-native id: Slack `event.user`, the Discord user id, or an email address. Slack's messageId is `event.ts`, and the Slack channel id stays in the DO queue item, never in the ledger. (`src/harness/direction-core.ts:52-62; workers/heartbeat/src/slack-events.ts:127-147; workers/heartbeat/src/interactions.ts:97-126`)
- `MemberConfig` has id, name, email, role and brain, but no Slack or Discord id. `direction.focusEditors` is a separate list of channel-native ids, so nothing maps a direction sender to `human:<member-id>`. (`src/instance/config-core.ts:76-84, 184-194`)
- Any user in SLACK_ALLOWED_USER_IDS gets `audience: direct` in a DM and is treated as the principal for focus edits. With `*` and pinned channels, any channel member can direct the persona, so the sender need not be a configured member. (`src/channels/slack.ts:230-240; src/harness/direction-core.ts:217-218`)
- A direction run writes only three kinds of files: the report (outside the bundle), drafts under `drafts/` (outside the bundle), and `bundle/ops/focus.md`. The only bundle concept a direction can write is the focus file, through a `focus-update` block. (`src/harness/direction-core.ts:191-264; src/harness/focus.ts:251, 296`)
- The focus write is the one concept write where the harness builds the frontmatter itself: type, date, stale_after, and `generated: { by: <harness>/<model>, at }`. It merges the existing frontmatter but records no sources and no sender. (`src/harness/focus.ts:282-296`)
- Drafts take model-authored content written verbatim (full replace). They are never validated as concepts and sit outside the bundle. The draft capability prompt already asks drafts meant for promotion to carry `sources:` with `x-animamesh-role`. (`src/harness/drafts.ts:26-28, 142-143, 170-185`)
- No engine path promotes a draft into the bundle. Promotion is a human or local-session act, and the only engine promotion command is `defect file` (defect drafts to GitHub issues). (`src/defects/file.ts:16; docs/local-agents.md:134-140`)
- The shipped hub template has `whitelist: []`, so `draft-write` and `focus-update` are opt-in grants. On a fresh instance a direction writes only its report. (`templates/agents/chief-of-staff.md:9, 52`)
- The CHANGELOG line 'Cloud agents write reports and drafts, never concepts' is looser than the code. In the cloud the harness writes two bundle concepts: `ops/focus.md` in direction runs and `ops/schedule.md` in beat runs (schedule-request and wake consumption). The model never authors a bundle concept there. (`CHANGELOG.md:73-74; src/harness/focus.ts:296; src/harness/schedule.ts:86-109; src/harness/run-core.ts:319-336; src/harness/heartbeat-core.ts:298`)
- An intent edge to a person's ask is already a documented convention: a descriptor resource with `author: human:<id>` and `x-animamesh-role: intent`. The sample brain uses it, and `okf lineage` prints it as '[described, not a path]'. (`docs/okf-v0.3.md:110-121; docs/lineage.md:50, 82, 91, 106; docs/sample-brain/bundle/crm/engagements/2026-harborlight-content-audit/2026-07-30-follow-up-draft.md:9`)
- Lineage resolves only bundle paths. Any `<scheme>:` value is external, `#fragment` is stripped, and `../` above the bundle root resolves to null. Reports, drafts and the ledger are siblings of `bundle/` by default, so a concept cannot cite them as resolvable edges. (`src/okf/lineage.ts:45, 60-70, 78-87, 166-170; src/instance/config-core.ts:206-211`)
- `okf lineage` loads only the bundle, even with `--instance`. It never reads the ledger or reports. (`src/cli.ts:552-567`)
- `sources[].author` accepts any `<scheme>:<id>` actor, so `slack:U123` validates but reads as non-human. Only `human:` reaches the human tier. (`src/okf/trust.ts:83-98, 342-344`)
- The direction prompt shows channel, from and received, but not runId or the report path. A model cannot cite the direction precisely even when asked to. (`src/harness/direction-core.ts:312-320, 360-367`)
- Agents' read-requests may read only bundle, reports and declared sources, not the ledger. Later beat runs see the 3 newest reports, which can include direction reports. (`src/harness/read-requests.ts:119; src/harness/run-core.ts:808-831`)
- Shared concepts cross brain links as raw file content, so any `sources` entry (author, sender id, run reference) travels with them. (`src/brains/core.ts:495-501`)

### Gaps

- Written files carry no backward intent edge to the direction that caused them. The only links are forward: the report body lists what was written, and the ledger joins on runId.
- No stored id on ledger entries, and there is no `ledger:` (or `report:`) scheme that `okf lineage` can resolve.
- No sender-to-member mapping for Slack or Discord, so an automatic edge cannot say `author: human:<id>` except possibly for gmail by email match.
- The direction prompt does not expose runId or the report path, so even agentic citation of the exact direction is impossible today.
- No check that a draft (or a promoted concept) carries an intent source. Drafts are never validated, and promotion has no engine step that preserves lineage.
- The ledger does not keep the Slack channel id for a direction, so the original Slack message cannot be rebuilt from brain data alone.
- No ledger read path for agents, so a cloud-side `why` answer cannot walk the ledger. Reports are readable.
- Indirect causation is untracked. A direction disposed as 'flag for a scheduled run' influences a later beat only because its report sits in the latest-3 reports context, with no deterministic link.

### Proposal corrections

- Section 2 says 'The direction that caused a write isn't linked into that concept's lineage'. The intent-with-`author: human:<id>` convention is documented and in the sample brain, and the draft prompt asks for roled sources. What is missing is automation and a resolvable reference, not the link concept.
- Section 3 says `actedOnBehalfOf` has no OKF equivalent. An `intent` source with `author: human:<id>` already records 'the agent did this because this member asked' as data (docs/okf-v0.3.md:121). The gap is that the author is unchecked and the resource does not resolve.
- The 5.5 acceptance 'A Slack direction that causes a concept edit shows up as that concept's intent source' is reachable in the cloud only for `ops/focus.md`, and only with an opt-in `focus-update` grant. Drafts are not concepts and `okf lineage` cannot see them.
- 'Adds the direction's ledger entry as an intent source' points at the weaker target. `direction-started` holds no message text (direction-core.ts:145-152); the words are in the direction report, which is also outside the bundle and unresolvable.
- The proposed id `ledger:<run>#<n>` uses an ordinal that is a read-order artifact: multi-file reads re-sort by ts (ledger.ts:86). `(runId, action)` is already unique for `direction-started` and needs no ledger change.
- 'The harness adds ... automatically' assumes the harness owns the written file's frontmatter. It does only for focus (focus.ts:282-296). Drafts are model-authored and written verbatim (drafts.ts:143), and interactive Claude Code edits never pass through the harness.
- Phase 3 says direction-to-intent 'touches the worker'. The change lives in Workers-safe shared core (direction-core.ts, focus.ts), and the worker only passes DirectionMessage through. It does need a Worker redeploy, and the worker changes only if the Slack channel id is added.

### Hard parts

- Choosing the citation target. The report has the words but lives outside the bundle; the ledger has the who and when but not the words. Either one needs a new scheme plus a resolver in `okf lineage`, whose core (lineage.ts) is pure and takes only a Bundle.
- Stamping drafts would mean the harness parses and rewrites model-authored frontmatter. That breaks the 'written verbatim, full replace' contract, and the stamp is invisible to lineage until a human promotes the draft.
- Identity: a channel id is not a member. Wildcard Slack senders and allowlisted teammates in DMs are currently treated as the principal, so an automatic `author: human:<id>` could misattribute unless members gain channel ids.
- Leakage: an automatic edge on a shared concept carries the sender id and run reference across brain links, because computeExport ships raw content. Markings do not cover individual frontmatter fields.
- Append-only history: any id scheme must also work for entries written before it, which favors a derived `(runId, action)` key over a new stored field.
- Batched cloud commits (one per drain) mean git-blame attribution from 5.1 cannot separate directions. Provenance has to come from frontmatter plus the ledger, not commits.
- Focus semantics: each update rewrites the whole body, so the intent edge should be replaced per version, with history left to git and the ledger. The merge at focus.ts:286 would otherwise carry stale sources forward.
- Interactive sessions and cross-run (direction then beat) causation are not harness-mediated. They stay agentic (prompt plus an edit-check or validate rule) and cannot be guaranteed in code.

### Decisions it raised

- What should an automatic intent edge cite: (a) the direction report via a new scheme (e.g. `report:<name>`), (b) the ledger via `ledger:<runId>`, (c) both, or (d) keep today's descriptor in words?
- Ledger ids: derive `(runId, action)` with no schema change, or add a stored `id` to new entries only, leaving old entries id-less forever?
- Scope of 'automatic': stamp only harness-built concept writes (focus) and verify drafts agentically plus with a check, or let the harness rewrite draft frontmatter?
- Sender identity: add channel ids to members (e.g. members[].slack, members[].discord) so author becomes `human:<id>`, and for non-members record `slack:<U-id>` (valid, never human) or nothing?
- Should the CHANGELOG invariant be reworded to match the code ('models never author bundle concepts in the cloud; the harness writes ops/focus.md and ops/schedule.md'), or should the harness writes move out of the bundle?
- Should auto intent edges travel across brain links as written, be redacted in computeExport, or be kept off shared concepts?
- Pull the small focus-plus-report-citation slice into phase 1 for the talk, or keep all of 5.5 in phase 3?

**Demo idea from this reader:** In the public sample brain, post a Slack DM to the hub ('make the Harborlight follow-up top of mind'). Show `ops/focus.md` change in the commit, then run `anima-mesh okf lineage ops/focus.md --instance docs/sample-brain`: the new top line reads `<- intent: ledger:<runId>#direction-started (slack direction from human:casey, <date>)` and resolves to the direction report with Casey's exact words. Finish by asking the hub 'why is Harborlight top of mind?' and getting the message, sender and run back, which is a who-asked trail no other system shows.


## Brain-to-brain both ways (proposal 5.6): links, share/markings, computeExport, brain:// references, read-request, request flows, cross-link lineage, marking propagation

**Size:** M for the pull design: it reuses link, export, gate and draft code, and adds a request schema, an inbox section in sources/brains.ts, an async cross-link lineage resolver, a frontmatter brain:// check, a static markings rule and a second sample brain. L if push transport, cross-owner auth or an agent bundle-write path is in scope.

### What exists

- A link is live only when both configs declare inverse relations. The reader opens the exporter, runs computeExport on the exporter's own config, then rejects any identity or relation mismatch and reads nothing. (`src/brains/core.ts:45-51, src/sources/brains.ts:81-112`)
- `share:` grants are deny-by-default and resolved from the exporter's relation to the reader: an id, an audience word (members/groups/parent/children/peers) or `linked`. (`src/brains/core.ts:59-67, 249-266`)
- `markings:` are mandatory and conjunctive. A concept crosses only if the link's `grants.markings` clears every marking, whatever `share:` says. (`src/brains/core.ts:268-281, 493-494`)
- computeExport is pure and the exporter decides. It returns raw file content (frontmatter plus body) for admitted concepts, capped at 60 and sorted by path, plus the total concept count, an optional brief and constitutions for a child. (`src/brains/core.ts:454, 467-537`)
- A linked brain is opened through a read-only facade whose writeReport, appendLedger, writeFile and flush all throw, so cross-brain writes are impossible in code. (`src/brains/core.ts:397-419; test/brains.test.ts:289-290`)
- Two transports, tried in order: a local sibling checkout (Node only, working tree, no token) and the GitHub repo at link.ref (default main), using only BRAIN_LINK_<ID>_TOKEN or tokenEnv, never GITHUB_TOKEN. Local mode refuses the repo transport. (`src/sources/brains.ts:37-67; src/brains/local.ts:17-24`)
- The `brains` context source inlines each link's view with fixed budgets (6K per concept, 30K per link) and cites concepts as brain://<id>/<path>. It tells the agent it cannot write to a linked brain and should put needs in its report as a proposal. (`src/sources/brains.ts:33-35, 118-194`)
- `read-request` with `brains: [<id>/<path>]` serves one shared concept with no export cap. 'Not shared' and 'does not exist' give the same error on purpose, so it is never an existence oracle. (`src/sources/brains.ts:196-218; src/harness/read-requests.ts:185-186`)
- `anima-mesh brains` shows who can see what in both directions, checks mutuality, and resolves brain:// references, but it scans concept BODIES only. The ontology view counts body refs only too. (`src/brains/inspect.ts:33, 143-172; src/okf/ontology.ts:53, 95`)
- There is already one cross-brain freshness check. `brains sync` materializes parent constitutions with source-sha256, a `brain://<from>/constitution.md` source and a generated record, and `brains` flags a stale copy. (`src/brains/inspect.ts:125-139, 193-277`)
- `okf lineage` treats any URI scheme, brain:// included, as external: target null, printed as 'outside the bundle', never drift-checked. The OKF v0.3 doc says brain:// edges are never drift-checked by the engine. (`src/okf/lineage.ts:45, 78-87, 169; docs/okf-v0.3.md:292-293`)
- The `okf lineage` CLI loads only the bundle. It builds no SourceContext, env or local-brain opener, so it has no way to open a link. (`src/cli.ts:556-566`)
- Org-to-person 'asks' already happen by pull, informally. The person hub template merges each org's asks (shared nags, deadlines, brief) from the linked-brains section, and the test fixture shares ops/nags.md with `share: [me]`. (`templates/agents/person/chief-of-staff.md:43-46; test/brains.test.ts:73`)
- Member roles exist, and approval decisions are role-checked in code (owner or approver only when members are declared). Approval records carry actionType and summary only, no payload. (`src/brains/core.ts:41-43, 233-244; src/gates/approvals.ts:13-23`)
- Brief grant: a link with grants.brief exports the hub's newest report, with no markings check. Only a person brain granting its brief gets a validate warning. (`src/brains/core.ts:361-371, 514-518`)
- Marking propagation is not implemented. It appears only as roadmap text, and brainIssues has no rule tying a concept's markings to its sources' markings. (`docs/layered-brains.md:398-399; docs/ontology.md:120; src/brains/core.ts:303-388`)
- The A2A agent card is served, but the Worker has no inbound brain route. Its routes are healthz, interactions, slack/events, beat, graph/check, docs/check and agent-card. DirectionDO's queue only takes human directions. (`workers/heartbeat/src/index.ts:52, 57, 63, 69, 76, 101, 125; src/harness/direction-core.ts:52-56`)
- Slack drops every bot-authored message by design, so two brains' apps cannot talk to each other through Slack. (`workers/heartbeat/src/slack-events.ts:18-19, 99`)

### Gaps

- No typed request primitive or queue between brains exists. No `brain-request` type, no inbox, no answer tracking, no dedup (grep for brain-request/contribute finds nothing in src or workers).
- There is no harness path for an agent to write a bundle concept except ops/schedule.md and ops/focus.md. Drafts are non-bundle and never validated as concepts, so neither an outgoing shared request nor an incoming contribution can be written by a no-tool agent run (src/harness/schedule.ts:107, src/harness/focus.ts:296, src/harness/drafts.ts:26-28).
- There is no draft-to-bundle promotion command, and draft-write is an L3 whitelist action with no approver (src/harness/drafts.ts:96-107; CLI commands in src/cli.ts:71-105).
- Cross-link lineage: brain:// sources get no reachability check, no last_modified snapshot comparison and no upstream-changed flag (src/okf/lineage.ts:80, 105-113).
- Reproduced on a scratch fixture: a concept whose frontmatter `sources` held brain://acme/ops/plan.md (changed after its last_modified) and an unshared brain://acme/facts/revenue.md drew no warning from `brains` and no flag from `okf lineage`. The scan is body-only (src/brains/inspect.ts:146).
- Inferred, not run: schema `link` fields holding brain:// are skipped by schema.ts as 'checked elsewhere (brains)', and docs/ontology.md:37 says the same, but the brains scan never reads frontmatter, so nobody checks them (src/okf/schema.ts:203).
- Reproduced on a scratch fixture: computeExport ships raw files (src/brains/core.ts:500-502). A shared concept derived from a [finance]-marked concept carried no markings and exported its source entry, including the marked concept's path and title, to the reader.
- The ledger records read counts, not read paths (src/harness/read-requests.ts:253-255). Read-based marking taint has no recorded read-set to work from.
- Sender authenticity is only link consistency: the brain id in the exporter's own config must equal link.id (src/sources/brains.ts:93-95). The actor inside a brain is free-text generated.by. Nothing is signed.
- The sample brain declares no brain identity, links or members (docs/sample-brain/animamesh.config.json). A second linked brain is needed before any 5.6 acceptance test can be shown.

### Proposal corrections

- The table says there is 'no way for one brain to offer knowledge to another', but `share:` plus the `brains` source plus `read-request` is exactly an offer by publication (src/brains/core.ts:467-537, src/sources/brains.ts:168-218). What is missing is a typed request, answer tracking and receiver-side adoption with lineage.
- Company-to-person 'ask' is framed as new, but the person hub template already merges each org's asks from shared nags across the link (templates/agents/person/chief-of-staff.md:43-46). It is untyped and has no answer-back path.
- 'Lineage stops at a brain:// reference' is right for okf lineage. It misses that `brains` already resolves body brain:// refs for reachability (src/brains/inspect.ts:143-172), and that `brains sync` already does a hash-based cross-brain staleness check for inherited constitutions (src/brains/inspect.ts:125-139).
- 'A brain may send a typed request' assumes a push transport that does not exist. No Worker route accepts brain traffic (workers/heartbeat/src/index.ts:52-125), Slack drops bot messages (slack-events.ts:99), and linked stores throw on write (core.ts:397-419).
- 'A draft in the company brain ... for its approver' assumes a review flow. Drafts are non-bundle L3 whitelist writes with no approval record and no promote command (src/harness/drafts.ts:26-28, 96-107). Approval records carry no payload to apply (src/gates/approvals.ts:13-23).
- 'A task in the person brain' names a primitive the engine lacks. There is no task type (open asks live in ops/nags.md), and the harness cannot write a bundle concept beyond schedule and focus.
- Marking propagation is stated for concepts. The roadmap entry is about reports (docs/layered-brains.md:398-399), and the larger existing hole, the brief grant crossing with no markings check (src/brains/core.ts:514-518), goes unmentioned. 'Unless a decision clears them' has no mechanism anywhere.
- 'A request never carries marked content across a link' is only partly true even after the change. Markings already gate the request concept itself (core.ts:494), but raw frontmatter of shared concepts already exposes the paths and titles of marked sources (core.ts:500-502).
- Acceptance 'a shared concept changed in the source brain shows as upstream changed' assumes the reading concept's edge is checked. Only frontmatter `sources` entries carry last_modified, and no code reads frontmatter brain:// at all today.
- Phase 3 says this work 'touches the worker and the link model'. A pull design touches neither: no Worker route, no link-model change. Only a push or cross-owner endpoint design needs the Worker.

### Hard parts

- Smallest design (pull, publish-to-own-bundle): the sender writes a `brain-request` concept (kind, from, to, targets, wanted, due) in its OWN bundle with `share: [<receiver>]`. The receiver's `brains` source lists requests addressed to it, and the receiver's model proposes a draft behind its own gate. No new transport or credential, the link check is the sender check, and markings already gate the request.
- Answer tracking without cross-writes has to be computed. A request is answered when a receiver concept cites brain://sender/<request> as `x-animamesh-role: intent`, and the sender sees that only if the receiver shares the answer back. Dedup needs a receiver ledger key of the form brain://id/path plus generated.at.
- Invariant 2 tension: deterministic code turning an inbound request into a task is scripted business logic. Code should only list, dedup and check intent edges, and the model proposes the disposition.
- Agents on no-tool harnesses cannot write bundle concepts. Both the outbox request and the adopted contribution need a new gated bundle-write action, or must stay human or local-session authored in v1.
- Cross-link lineage must be async and injected: lineage.ts is pure and sync over one Bundle. The resolver needs a *-core module taking SourceContext (Workers-safe per invariant 7), cached once per link the way inspect.ts:149-158 does, and the CLI must load env and localBrainOpener.
- Transport changes the verdict. A local checkout sees uncommitted working-tree edits, while GitHub sees only what is pushed at link.ref. The cloud tier has only the token path, so lineage output must name `via`.
- No-oracle rule versus deeper lineage: unshared and missing upstreams must read identically (src/sources/brains.ts:196-217). Yet one hop already exposes private upstream paths and titles in raw frontmatter, so multi-hop walks amplify the leak unless the exporter redacts them.
- The 60-concept export cap sorts by path (src/brains/core.ts:454, 496), so requests compete with every other shared concept in the ambient view. They need their own section or uncapped listing, like readBrainPath (brains.ts:213).
- The engine's own synthesized source brain://<parent>/constitution.md (inspect.ts:245) crosses through `constitutions`, not `concepts`. A naive resolver would report it as not shared, so it needs special handling or frozen treatment.
- Read-based marking taint is unsound for tool-using harnesses, which can read any file (docs/layered-brains.md:386-389). It is also too coarse for hubs, which inline index, calendar, nags and events every run. A static lineage rule (markings must cover the in-bundle sources' markings) is checkable and pure.
- Cross-owner pull means the receiver holds a read credential to the sender's whole repo (docs/layered-brains.md:375-393). Person-to-org contribution read by an org's cloud Worker conflicts with 'grant up the trust gradient' until the export endpoint exists.

### Decisions it raised

- Transport: pull (each brain publishes requests to its own bundle and the receiver reads over the existing link) or push (an authenticated inbound route on the receiver's Worker, which effectively needs the planned export endpoint first)?
- Block shape: add a fifth hard-coded fenced block (`brain-request`), or start the roadmap's generic `action-request` / action-types-as-concepts (docs/ontology.md, layered-brains.md:400-402)?
- Where an accepted contribution lands: drafts/ (non-bundle, L3 whitelist, no approver, exists today), or a bundle concept with `status: draft` through a new gated action decided by owner or approver via assertMayDecide?
- Is `notify` a message kind, or derived for free from cross-brain lineage drift (the reader pulls and sees upstream changed)? Derived needs no new transport.
- Marking propagation model: a static lineage rule (validate error when a concept's markings do not cover its sources' markings, and computeExport refuses such a concept), or read-based taint from the run's inlined paths? Does a brief grant get a markings ceiling?
- Should computeExport redact `sources` entries that point at non-shared concepts? That changes what crosses today and affects every existing shared concept.
- Cross-owner: allow pull across owners (the reader holds a whole-repo read token), or restrict v3.2 requests to same-owner links and shared group brains until the export endpoint lands?
- Who authors outbound requests in v3.2: humans and local Claude Code sessions with file tools, or a new harness bundle-write path so cloud agents can emit them?

**Demo idea from this reader:** Two sibling checkouts on one laptop (a fictional person brain and group brain, localPath links, no tokens). Run `anima-mesh brains` in each to show who can see what in both directions. The group publishes an ask shared to the member; the person hub's run lists it; the person answers with a concept citing brain://group/asks/... as intent; the group hub picks it up and drafts. Then `okf lineage` in the group brain walks across the boundary and back: draft <- evidence brain://person/... <- intent brain://group/asks/.... Edit the person's concept live: lineage flips to 'upstream changed (via local checkout)'. Add `markings: [family]` to it: the same edge now reads 'not shared (or does not exist)', so the audience watches deny-by-default cut a lineage chain.


## Critic: cross-cutting decisions, risks and invariants

(1) Cross-cutting decisions the maps imply but do not name

a. One join key. Claims, tiers, credit, drift and dream coverage all depend on the footnote label matching `sources[].id` (trust.ts:270, 355-362). Decide once that the claim unit is the footnoted statement. Tier, drift and credit are then derived and never stored, the same way trustTier is. resolvePathField strips `#anchor` (lineage.ts:79), so tracing an output sentence to claim 1 needs either anchor resolution or one footnote per claim.

b. One resolver. `#claim`, `ledger:`/`report:` and `brain://` all need resolving, but lineage.ts is pure, sync and reads one Bundle. Build a single async resolver in a *-core module and pass it in.

c. One quiet rule. lineage.ts:106 silences every edge to a deprecated source. Superseded facts, notes absorbed by a dream and replaced cross-brain concepts all go silent there. Narrow the rule by role (stay quiet only for `prior`) before dreaming ships. This changes test/okf-lineage.test.ts:60-68.

d. Where dates live. substance() (upgrade-check.ts:80-91) treats an edge's `last_modified` as trivial, so dating a descriptor source keeps the citing concept's checks. Adding `generated.at` to a fact voids its older verifications. Adding `author` or a tier to an entry counts as a content edit.

e. Where each rule runs. checkFamilies only warns (SPEC §11). The cloud verifier runs conformance without config and fails on errors only (verifiers-core.ts:26, conformance.ts:442). brainIssues runs only in validate and the edit hook. The hook exits 2 on warnings too (edit-hook.ts:89-91), so "warn by default" still interrupts writes.

f. One agent write path into the bundle would serve dreaming, accepted contributions and outgoing requests. Today the harness writes only focus and schedule.

g. Identity first. The stated tier, credit, direction intent and contributions all read `human:<id>`. The sample principal's derived id is `casey-lund` (brains/core.ts:194-219), but the files say `human:casey`. Aliases have to exist before any member check.

h. Every demo depends on the sample brain. No test loads it, and it has no members, no second brain and no dates on its sources of truth.

(2) Riskiest assumptions
- That `human:` means a human. The claims file an agent wrote already carries `author: human:casey`. Nothing is signed, and laptop agents commit as the operator.
- That agents will keep per-claim lineage true. okf-v0.3.md:251 rejected "tight" lineage for exactly that reason, and 5.1 reverses it without saying so.
- That the draft gate gives human review. It is L3 reversible with no approval, writes outside the bundle and has no promote step (drafts.ts:26-28, 98-107).
- That compaction shrinks prompts. Declared reads never filter out deprecated files (run-core.ts:758-800), and absorbed notes join the deprecated list in every prompt.
- That brains can push to each other. Linked stores throw on write, and no Worker route accepts brain traffic.
- PROV (checked against PROV-O, not code): the domain of hadRole is Association or InstantaneousEvent. Derivation is neither, so the role belongs on a qualified Usage.

(3) Cut line for v3.2.0 (a recommendation, since minors are agreed up front)
Ship locally, with no Worker and no new write path:
- Time (the proposal has no time section; add one): the narrowed quiet rule plus a "source superseded" flag, a warning when an evidence edge has no date, and `okf lineage --json` with a bundle-wide `--flagged`.
- Claims: derived, advisory tiers and footnote coverage for `type: claims` and outward types, plus claim-level drift through the id join.
- Identity: a member-aware actor warning with aliases, so the hook catches `human:bo` live, plus `okf credit`.
- Dreaming: a local dream skill, `okf dream check` (split out checkUpgrade U4-U11, then add checks for successors, lifted evidence and the union of markings) and `okf size`.
- Brain to brain: resolve `brain://` in frontmatter and check drift over sibling checkouts, plus a static rule that a concept's markings cover its sources' markings.
- Sample brain: dated sources, members, a linked second brain and a CI test. PROV-JSON export is optional.

Wait: stored tiers, per-claim verification, signing, the blame sidecar, dreams on the heartbeat, a transport for brain requests, cross-owner links, ledger ids and `why`, bitemporal keys and export redaction.

One demo thread: a fact changes on stage, the claim built on it flags, a dream keeps the flag, and the flag crosses into the linked brain.

(4) Conflicts with the invariants
- 1, safety in code: four promises exist only in the proposal's text, with no code enforcing them. They are "no agent can promote", "flagged before it leaves" (the gatekeeper reads no trust), "reviewed through the draft gate" and "requests never carry marked content" (computeExport ships raw frontmatter, brains/core.ts:499-501).
- 2, deterministic code limited to four jobs: three proposals put scripted logic between wake-up and gate. They are `dream plan` choosing merges on a schedule, a budget nag written by code (no code writes nags.md today) and a gate that turns requests into tasks. CLI reports and checks are fine.
- 4, append-only ledger: `ledger:<run>#<n>` ordinals shift, because reads across several files re-sort by ts (ledger.ts:86). Use the `(runId, action)` pair as the key instead.
- 5, conformance is the contract: "default semantic", "absent tier reads as inferred" and the new validate failures need conformance, scaffold and tests changed together, in the animamesh profile only.
- 7, pure Web Worker: the cross-brain resolver, and any dream check that runs in the cloud, must live in *-core modules with no node imports.
