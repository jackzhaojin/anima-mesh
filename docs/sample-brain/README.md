# sample-brain — a scrubbed production instance

> 🎤 **Here for the AI Tinkerers talk?**
> [2026-08-04-ai-tinkerers-talk.md](2026-08-04-ai-tinkerers-talk.md) is the
> talk itself — diagram → code, six stops, all links public.

This folder is a complete AnimaMesh **instance** ("brain"), scrubbed from a
real one that runs a real one-person company every day. The structure, file
shapes, agent roster, and working rhythms are production-real; **every name,
number, date, and entity is fictional**. Copperline Labs, Casey Lund, Mira
Solen, Harborlight Media — none of them exist; emails use the reserved
`.example` domain. Nothing here identifies the production instance.

Two reasons it exists:

1. **Setting up your own brain.** The templates in [templates/](../../templates/)
   show empty shapes; this shows the shapes *filled in and working together* —
   what a nag looks like after three weeks, what the hub's daily brief
   actually contains, how a decision supersedes another. Copy shapes freely.
2. **Demos.** It validates and runs. You can show a full heartbeat on a
   recorded screen with zero credentials and zero private data.

## Start at the index

The sample uses the [two-tier memory layout](../memory-layout.md): topical
areas split by topic (`bundle/organization/identity/`, `ownership/`,
`documents/`, and CRM's `orgs/`, `people/`, `engagements/`), and dated
areas split by calendar year (`bundle/decisions/2026/`, `bundle/events/2026/`),
with a short root map and indexes at each populated directory. Governance and runtime anchors keep their established
paths, including the founder-boundary concept referenced by the constitution.
Existing historical filenames and recorded facts are retained.

**[bundle/index.md](bundle/index.md)** is the map — it explains how every
piece ties into the daily loop. Read it first; everything else is texture.

## Run it

From the repo root:

```bash
pnpm cli validate docs/sample-brain          # OKF + animamesh conformance: PASS
pnpm cli run chief-of-staff --instance docs/sample-brain
pnpm cli report --instance docs/sample-brain
pnpm cli heartbeat --instance docs/sample-brain   # every due agent, then the brief
```

Nothing here needs an account: no Slack, Discord, Drive, Gmail or cloud.
The brief goes to the console as the three-line digest; read sources the
agents declare (OneDrive, the docs repo) show as honest "not configured"
sections.

No credentials needed: the sample's config maps every declared harness to
the engine's offline `fake` provider via `cognition.overrides` — the same
knob a real brain uses to reroute around a vendor outage (declared vs
effective cognition; the run's report records both). The full loop still
runs: prompt assembly, report write, ledger append, verifiers. Delete the
`cognition` block to run on real providers and their credentials. Note a
run **writes real files** here (`reports/`, `ledger/`);
`git checkout -- docs/sample-brain` restores the curated state afterward.

## Engine issue filing is a core brain capability

The sample already demonstrates an authorized hub: L3 with
`defect-report` on its whitelist, backed by the
[issue-first decision](bundle/decisions/2026/2026-06-08-defects-file-as-issues.md).
Its required [engine-feedback runbook](bundle/ops/engine-feedback.md) is
also included by `init` in every new brain, and both personal and
organizational hub templates read it on every run.

To enable filing in your own brain, record the principal's narrow grant,
promote the hub to L3 with `defect-report`, check `engine.repo`, and install
`GITHUB_DEFECTS_TOKEN` on the runtime that will file (local environment and
heartbeat/direction Worker as needed). The automatic path does not reuse
the brain-store token or GitHub App credential. See the runbook for secret
loader wiring, the fenced report format, privacy review, and evidence.

The same harness path handles heartbeat and chat-direction reports. A
direct GitHub tool is not required. Engine bugs, missing capabilities, and
principal-requested engine enhancements can be reported with synthetic
examples; private brain data stays out. A filed URL is backed by
`defect-filed`; unavailable filing produces a private fallback draft;
level or whitelist denials produce neither an issue nor a draft.

This offline sample carries no filing credential, and the `fake` provider
does not generate report blocks. Its normal demo run opens no public issue.
The regression suite exercises filing with a mocked GitHub API.

## What to notice

- **The bundle is the only state.** Agents hold nothing between runs; any
  machine with the repo resumes the company. That is what makes the cloud
  tier possible at all.
- **Trust is code, judgment is model.** Routing and prioritization are the
  model's; gates, whitelists, the ledger, and the leak guard are
  deterministic harness code. Compare [bundle/constitution.md](bundle/constitution.md)
  (what may never happen) with [bundle/agents/chief-of-staff.md](bundle/agents/chief-of-staff.md)
  (what judgment is for).
- **Everything auditable is append-only** — [bundle/log.md](bundle/log.md),
  `bundle/events/`, `ledger/actions.jsonl`. History is never rewritten;
  corrections are new entries.
- **Facts say where they came from and who checked them** (OKF v0.3).
  [bundle/organization/identity/corporate-identity.md](bundle/organization/identity/corporate-identity.md)
  cites its cabinet original under `sources:` and records the librarian's
  read of it under `verified:`. A fact without `verified:` is a lead.
  `pnpm cli okf trust docs/sample-brain` rolls this up
  ([docs/okf-v0.3.md](../okf-v0.3.md)). Two cabinet facts show the v0.3
  rule that a check covers only the text it saw: a later session rewrote
  them, so they read as unverified until the librarian re-checks.
- **Deliverables carry their lineage.** The
  [Harborlight audit outline](bundle/crm/engagements/2026-harborlight-content-audit/2026-07-17-audit-outline-sent.md)
  types each source with `x-animamesh-role`: the founder's ask (`intent`),
  the engagement and the call (`evidence`), the boundary (`guidance`), and
  the deprecated first draft (`prior`, with `superseded_by` pointing back).
  `pnpm cli okf lineage crm/engagements/2026-harborlight-content-audit/2026-07-17-audit-outline-sent.md --instance docs/sample-brain`
  draws it. The
  [follow-up draft](bundle/crm/engagements/2026-harborlight-content-audit/2026-07-30-follow-up-draft.md)
  shows the three buckets: it is written only from the
  [audit claims](bundle/crm/engagements/2026-harborlight-content-audit/2026-07-29-audit-claims.md)
  (`type: claims`), and each claim cites the records about both sides
  ([docs/lineage.md](../lineage.md)).
- **Most of it is a log, and that is enough.** The
  [ops files](bundle/ops/index.md), the [events](bundle/events/index.md) and
  the [decisions](bundle/decisions/index.md) are plain evidence: what is so,
  when, and where it came from. A claims file appears only where something
  was produced, the audit for a client and the
  [proof points](bundle/crm/proof-points.md) for introducing the company
  ([producing, not logging](../lineage.md#when-it-is-worth-it-producing-not-logging)).
- **Facts carry dates, and change in place (v3.2).** The bundle carries
  the 3.2 marker. The
  [advisory day rate](bundle/facts/advisory-day-rate.md) went from 1,200
  to 1,400 on 2026-08-15, the old value kept in `x-animamesh-history`.
  Claim H5 of the audit claims cites it as of 2026-07-01, so
  `pnpm cli okf lineage --flagged --instance docs/sample-brain` shows it
  as "fact changed since cited", with the old value, and lists the
  follow-up draft built on it.
- **A dreamed workspace (v3.2).** Four prep notes in the Harborlight
  workspace were folded into
  [one page](bundle/crm/engagements/2026-harborlight-content-audit/audit-prep.md)
  (`memory-layer: semantic`); each note is retired with
  `superseded_by` and stays in place. Every sentence on the page cites a
  note (`prior`) or a record (`evidence`); the log has the dream's entry
  with words before and after ([docs/dreaming.md](../dreaming.md)).
- **Claim tiers and credit (v3.2).** The
  [readout agenda](bundle/crm/engagements/2026-harborlight-content-audit/2026-08-20-readout-agenda-draft.md)
  has one stated claim (Dana logged Sam's email), one sourced (records in
  the brain) and one inferred that Casey confirmed:
  `pnpm cli okf lineage --claims <that file> --instance docs/sample-brain`.
  `pnpm cli okf credit <that file> --instance docs/sample-brain` shows two
  people and two agents. The config declares both members (with aliases)
  and the agent patterns the actor check allows.
- **A linked pair (v3.2.3).** This brain has an identity (`copperline`,
  an org) and a link to [sample-brain-person](../sample-brain-person/README.md),
  the founder's own brain. The day rate, the founder's talks, nags and the
  calendar carry `share: [casey]`; nothing else crosses, and Casey's brain
  cites the rate across the link. This brain cites nothing in Casey's: a
  shared brain rests only on what every member can open. Casey's talk is
  kept here as [a fact](bundle/facts/founder-talks.md) that Casey
  contributed and Dana wrote down, with the public event page beside it,
  and [the proof points](bundle/crm/proof-points.md) are claims on top of
  it, one section each (v3.2.4): the claim, its evidence, its argument,
  its limits and what it serves. A
  [note for Harborlight's managing editor](bundle/crm/engagements/2026-harborlight-content-audit/2026-08-07-note-for-the-editor-draft.md)
  is written only from those claims: an email that began in one member's
  own brain, with a chain every member can follow.
  `pnpm cli okf lineage crm/proof-points.md --instance docs/sample-brain`
  ([docs/lineage.md](../lineage.md#across-brains-v323)).
- **Claims as sections (v3.2.4).** Both claims files,
  [the audit claims](bundle/crm/engagements/2026-harborlight-content-audit/2026-07-29-audit-claims.md)
  and [the proof points](bundle/crm/proof-points.md), have one section
  per claim, and each output names the claims it took
  (`x-animamesh-claims`). `pnpm cli okf lineage --claims crm/proof-points.md
  --instance docs/sample-brain` prints each claim with its tier,
  argument, limits, what it serves and who used it;
  `pnpm cli okf claims plan --instance docs/sample-brain` lists the files
  by shape; `pnpm cli okf claims check crm/proof-points.md --instance
  docs/sample-brain --since v3.2.3` shows the conversion lost nothing.
  The fifth audit claim (the price) is true and unused: no output names
  it ([docs/lineage.md](../lineage.md#a-claim-as-its-own-section-v324)).
  For claims that rest on several people's facts, a second agent's
  review and each person's sign-off, see the
  [household sample](../sample-brain-household/README.md). For a team
  where each person's agent writes its own claims file, see the
  [proposal sample](../sample-brain-proposal/README.md).
- **Traces as files (v3.2).** Telemetry is on (`"telemetry": { "traces":
  "files" }`): [ledger/traces/](ledger/traces/) holds the July runs and
  the session that wrote the agenda. `pnpm cli okf trace 5f0c --instance
  docs/sample-brain` prints it, and `okf lineage` on the agenda says
  "written in session ..." ([docs/telemetry.md](../telemetry.md)).
- **Writes are propose → dispose.** An L3 agent ends its report with a fenced
  request block; the harness applies it through a whitelist gate and ledgers
  it. See the end of
  [reports/2026-07-21-chief-of-staff-3f8a2c1d.md](reports/2026-07-21-chief-of-staff-3f8a2c1d.md).
- **Capability truth.** Each run is told what its runtime actually grants
  (file reads, web search budget) *after* its job description, and the
  runtime statement wins — an agent never has to guess whether a tool is
  missing or broken.
- **The nag discipline.** [bundle/ops/nags.md](bundle/ops/nags.md) is the
  founder saying "bug me daily until this is done" — and
  [drafts/nag-prep/](drafts/nag-prep/) is the hub keeping a ready-to-work
  prep pack per nag so the founder's next session starts warm.
- **The filing cabinet stays where the company's files already live.**
  Originals sit in SharePoint/OneDrive; the engine's sources seam reads the
  library over Microsoft Graph (read-only, delegated consent) and inlines
  the listing into prompts each beat. The bundle holds only extracted
  knowledge — see [bundle/organization/documents/2025-09-22-ein-letter.md](bundle/organization/documents/2025-09-22-ein-letter.md)
  for the pattern at its sharpest.
- **The mesh reaches across repos.** The cloud tier runs the brain straight
  from its GitHub-hosted copy (`github:owner/repo#ref` works on the CLI
  too), reads sibling repos as sources (`github-docs`), commits its beats
  back as its own identity, and files de-identified defect issues on this
  public engine repo — one brain, actions across many repos, every write
  gated and ledgered.
- **Commercial capability is dual-gated.**
  [bundle/agents/sales-qualification.md](bundle/agents/sales-qualification.md)
  is designed capable but cannot activate until the boundary map is verified
  AND a trigger or waiver is on file — capability never outruns permission.

## Make your own

Don't copy this folder to start yours — scaffold fresh and pull shapes from
here as you need them:

```bash
pnpm cli init ../my-brain          # interactive; add --harness fake to try it credential-free
pnpm cli init ../work-brain --name "My work" --principal "Ada" --local
                                   # proprietary knowledge: never leaves the machine
```

Every new brain gets a `CLAUDE.md`/`AGENTS.md` working agreement (focus
first, OKF v0.3, the layout, the log), so an assistant session in it keeps
the same standards as this sample. See [local mode](../local-only.md).

[docs/starting-a-company.md](../starting-a-company.md) walks the full path.
