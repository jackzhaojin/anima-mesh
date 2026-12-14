# Bundle log

Grouped by date, newest first (OKF §9). New entries go at the top of
today's group; history is never rewritten, and corrections are new entries.
This file is the story of the company's operating system.

## 2026-12-13

### Claims as sections, each with its argument

Both claims files now have one section per claim (engine v3.2.4): the
[audit claims](crm/engagements/2026-harborlight-content-audit/2026-07-29-audit-claims.md)
(H1 to H5) and the [proof points](crm/proof-points.md) (C1, C2). Each
claim's words, sources, footnotes, dates and numbers are as they were;
the Argument, Limits and Serves lines are new. The
[follow-up draft](crm/engagements/2026-harborlight-content-audit/2026-07-30-follow-up-draft.md)
names H1 to H4 and the
[note for the editor](crm/engagements/2026-harborlight-content-audit/2026-08-07-note-for-the-editor-draft.md)
names C1 and C2 (`x-animamesh-claims`). `okf claims check` passes on both
files against the version before.

### An email built from a contributed copy

New, fictional: a [note for Harborlight's managing editor](crm/engagements/2026-harborlight-content-audit/2026-08-07-note-for-the-editor-draft.md)
(2026-08-07, stage drafted), drafted by the mesh at Dana's ask and written
only from the [proof points](crm/proof-points.md). Its chain runs output,
claims with their arguments, then the [founder's talks](facts/founder-talks.md)
that Casey contributed: an output that began in one member's own brain,
with nothing in it that needs that brain to follow.

### The pair, reshaped: a shared brain keeps copies

A correction to the entry below, the same day. The proof points no longer
cite Casey's brain: not every member of a shared brain can open a member's
own brain, so nothing here may rest on one. Casey's talk is now
[a fact in this brain](facts/founder-talks.md), written down by Dana from
Casey's account, with the public event page as evidence anyone can open;
the old `facts/proof-points.md` is gone, and
[the proof points](crm/proof-points.md) are a claims file in `crm/`, each
claim with its argument, resting on that fact. `validate` warns
(`animamesh/source-not-open`) if a file here ever cites a member's brain.

### A linked pair (engine v3.2.3)

This brain gets an identity (`copperline`, an org) and a link to the
founder's own brain, the second sample next to this one (`casey`, a
person; `has-member`, role owner). Four records carry `share: [casey]`:
the [advisory day rate](facts/advisory-day-rate.md), the new
proof points (`facts/proof-points.md`, since removed), [nags](ops/nags.md) and the
[calendar](ops/calendar.md); the link also grants the hub's latest brief.
The proof points, written by Dana on 2026-08-06, cite a talk record in
Casey's brain as `brain://casey/...`, so `okf lineage` on them crosses
the link. All fictional.

## 2026-12-12

### Dream: Harborlight audit prep

Folded the 4 prep notes (`2026-*-prep-*`) in
`crm/engagements/2026-harborlight-content-audit/` into
[Harborlight audit - prep](crm/engagements/2026-harborlight-content-audit/audit-prep.md),
dreamed 2026-08-19 by codex/gpt-6.
Before: 4 files, 306 words. After: 1 file, 200 words.
Kept: every number, name and plan in the notes; no history or markings to
carry; no flagged edges. Open: whether the managing editor joins the
readout, and where the backlog sits.

### Dated facts, claims and traces (engine v3.2.0)

The bundle now carries the 3.2 marker (`okf migrate --to 3.2 --write`:
edge as-of dates on six files, nothing to date by hand). New, all
fictional: the advisory day rate changed in place on 2026-08-15 (1,200 to
1,400, the old value in `x-animamesh-history`), so claim 5 of the audit
claims reads "fact changed since cited" and the follow-up draft built on
it is listed under it; a readout agenda whose three claims are stated,
sourced and inferred (the inference confirmed by Casey); members with
aliases and agent patterns in the config; and trace files in
`ledger/traces/` for the July runs and the session that wrote the agenda.

## 2026-12-06

### A three-bucket chain for the Harborlight follow-up

Two records join the Harborlight workspace to show work that leaves the
brain in three layers: the audit claims (2026-07-29, `type: claims`), each
citing the records about Copperline and about Harborlight, and the
follow-up draft (2026-07-30, stage drafted) written only from them. Nothing
already sent changed; `okf lineage` on the draft shows the layers.

### OKF v0.3 (engine v3.0.0)

The bundle now declares OKF v0.3, after `anima-mesh okf migrate --write`,
which changed only this index's version; its title, description and
license were added by hand. Two documents in `organization/` drop from machine-confirmed to
unverified: the librarian read them on 2026-03-18 and a later session
rewrote them, so the check no longer covers the current text. The founder
accepted the lower tier; the librarian re-checks both against the
originals on its next pass rather than anyone moving a timestamp. The
Harborlight audit outline went out on 2026-07-17 and is recorded with typed
lineage in the [engagement workspace](crm/engagements/2026-harborlight-content-audit/index.md).

## 2026-11-08

### Dated names to ISO 8601

6 file(s) renamed from `yyyymmdd-slug` to `yyyy-mm-dd-slug` by `anima-mesh
okf iso-dates`, so names read like the `date:` metadata and these headings.
13 reference(s) in 7 file(s) followed, including links in older entries of
this log: a mechanical link fix, not a change to what they record.

## 2026-10-30

### Constitution: one brain per boundary

The founder added a standing rule: this is the one brain for the company,
every project and side effort is a folder here, and big files stay in the
company drive. A new brain is for a new boundary only (a different person,
organization, or group of people). See the
[decision](decisions/2026/2026-10-30-one-brain-per-boundary.md).

## 2026-10-27

### A focus file, and a brief the founder can read in three lines

Added [the focus](ops/focus.md): the 1120 and its reconciliation lead,
business development is quiet (nag #2 moved to `## Snoozed` with a wake
condition), and the lease renewal is hands-off. Mira's whitelist gains
`focus-update` so the founder can move the dial from chat. The brief now
goes out as three lines with a short Also list in the thread.

### Dated records move into calendar-year folders

Decisions and events moved to `decisions/2026/` and `events/2026/` and took
`YYYYMMDD-slug.md` names, per the updated layout: an area, then a year
(dated memory) or a topic (evergreen memory), then at most one more level.
Area indexes now list years; year indexes list records. Links repaired; no
record contents, dates or verification changed.

## 2026-10-26

### Organize subject memory into two tiers with local indexes

Moved organization identity, ownership and document concepts under
`organization/<topic>/`. The root index now maps areas; local indexes list
immediate children with descriptions. Governance/runtime anchors retain
their established paths, including the constitutional boundary pointer.
Updated functional links and required-reading declarations; no fictional
business facts, approvals or historical report contents were changed.
New subject memory defaults to area/topic/concept, with stable evergreen
names and YYYYMMDD names for future dated records. Existing dated names
remain valid. Recorded by `codex/gpt-6`.

## 2026-10-18

### Core engine feedback made explicit in the reference brain

Added the shared [engine-feedback runbook](ops/engine-feedback.md) and made
it required reading for the hub. The sample already had its L3
`defect-report` grant; the runbook now explains the target repository,
dedicated credential on each runtime, privacy review, and the distinction
between denied, drafted, and filed reports. The offline sample remains
credential-free; this documentation update makes no live filing claim.

## 2026-06-08

### Defect loop live; capability truth in every prompt

Two trust expansions in one entry. Mira's whitelist gained `draft-write`
(nag prep packs under `drafts/nag-prep/`) and `defect-report` — when the
ENGINE misbehaves, her run ends with a defect block and the harness files
a leak-scanned public issue on the engine repo; a draft is kept only when
filing can't happen. And every run's prompt now states what its runtime
actually grants (file reads, web search budget) after the job description
— an agent never again reports a missing tool as a broken one.

## 2026-05-11

### Hub promoted to L3; first wake consumed

Mira promoted L1 → L3 with a whitelist of exactly `schedule-update`
(frontmatter edit in `agents/chief-of-staff.md`, per the ladder). Same
week she used it: her brief ended with a `schedule-request` block waking
compliance-ops ahead of its cadence for a filing-deadline check. The
harness applied it through the whitelist gate, ledgered it, and the wake
was consumed at the next beat. Propose → dispose, working as designed.

## 2026-04-02

### Cloud tier becomes the default runtime

The daily heartbeat moved from the founder's laptop to a scheduled worker
running against the hosted copy of this repo (decision
`decisions/2026-04-02-runtime-posture-cloud-default.md`). Nothing about the
agents changed — the bundle is the only state, so the same brain runs
wherever the repo is. The laptop stays as the interim net.

## 2026-03-18

### Librarian first pass

The filing cabinet cataloged: one concept per key document under
`cabinet/`, originals staying in cloud storage. First correction landed the
way corrections are supposed to: `facts/corporate-identity.md` had the
authorized-share count from a session's recall (10,000,000); the
certificate says **8,000,000**. The fact now cites the cabinet concept and
carries `status: verified`. Recall is not a source.

## 2026-03-10

### Program start

Repos created: this private instance and the public engine it pins
(`animamesh.config.json` → `engine.ref`). Bundle scaffolded; constitution
adopted; agent roster instantiated — all five agents at L1 (report-only)
per the autonomy ladder. The two-repo rule is the founding constraint:
everything naming Copperline or its people lives here; everything generic
lives in the engine and must never reference this firm.
