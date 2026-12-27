# OKF v0.3 in AnimaMesh - how a brain records what it knows

Since **v3.0.0** every AnimaMesh brain is an
[Open Knowledge Format v0.3](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md)
bundle. OKF moved from `GoogleCloudPlatform/open-knowledge-format` (marked
deprecated on 2026-11-18) to its own organization,
[open-knowledge-format/open-knowledge-format](https://github.com/open-knowledge-format/open-knowledge-format),
which also ships two agent skills, `okf-generate` and `okf-consume`.

This page is the writing guide: the conventions an AI session or agent
follows when it creates or edits a memory file, including how a brain
records **lineage**. Instances point their `CLAUDE.md` / `AGENTS.md` here
rather than restating the rules. To move an existing brain from v0.2, read
[upgrading-to-okf-v0.3.md](upgrading-to-okf-v0.3.md).

## What v0.3 changes for a brain

v0.2 (engine v2.2) gave a brain fields code can read: `sources` for
provenance, `verified` for trust, `status` and `stale_after` for lifecycle
and freshness. v0.3 keeps all of them and makes them precise:

| v0.3 rule | What it means in a brain |
|---|---|
| A verification counts only if its `at` is at or after `generated.at` (§5.3) | Rewriting a fact after someone checked it drops it to a lower tier until it is checked again. The tier can only go down. |
| A path field without a leading `/` resolves from its file's folder (§6.2) | `resource: ../facts/x.md` and `resource: /facts/x.md` both work; a bare `facts/x.md` written from the root no longer does. |
| `superseded_by` on a deprecated concept (§5.4) | A replaced concept names its replacement; readers follow it. |
| Extension keys at any level, named `x-<producer>-<name>` (§4.1) | AnimaMesh's new keys are `x-animamesh-*`. Writers keep keys they do not know. |
| The root `index.md` may carry `title`, `description`, `license` (§8.1) | A brain says what it is in one sentence an agent can use to pick it. |
| A date alone is a valid timestamp: the start of that day in UTC (§5) | Old date-only values stay valid. New `generated.at` / `verified[].at` still use a date-time with an offset, because they are compared. |
| An unknown `status` is not `stable` (§5.4) | Filters to current knowledge drop it. Domain state belongs in `stage:`. |
| Any `<scheme>:<id>` actor is valid; only `human:` is human (§7) | `team:finance` can author a source or confirm a fact; it reaches machine-confirmed, never human-reviewed. |

Typed relationships and `derived_from` are still deferred upstream (§12.2).
The spec says to use links, path fields and extension keys until the
community agrees on one form. AnimaMesh's answer for lineage is
[below](#lineage-medium-and-opinionated).

## What the engine does (v3.0.0)

- **Conformance** (`anima-mesh validate`): the `okf` profile is SPEC §11.
  Every family is a **warning** (`okf/status`, `okf/actor`, `okf/datetime`,
  `okf/datetime-precision`, `okf/sources`, `okf/superseded-by`,
  `okf/footnote-source`, `okf/path-field`, `okf/path-field-root`,
  `okf/index-frontmatter`, `okf/version`, `okf/log-*`, the legacy rules).
  A `.md` without frontmatter or `type` is not a concept (`okf/frontmatter-missing`,
  `okf/type-required`, warnings). The `animamesh` profile adds errors and
  warnings the engine needs: every Markdown file in `bundle/` is a concept
  (`animamesh/untyped-md`, error; a bare `README.md`, `AGENTS.md`,
  `CLAUDE.md`, `SKILL.md` or `CONTRIBUTING.md` may stay), and document-store
  paths need a scheme (`animamesh/store-path`, warning, when the validator
  can look at the disk to tell an asset from a store path).
- **Trust** (`anima-mesh okf trust`): tiers from current verifications
  only, lifecycle counts with an `unknown` bucket, stale concepts, and the
  concepts "verified only before their last change". Agents see the same
  digest in their *Knowledge trust* context section, with each deprecated
  concept's replacement.
- **Lineage** (`anima-mesh okf lineage <path>`): what a concept was made
  from, by role, what was built on it, and which inputs changed since.
- **Migration** (`anima-mesh okf migrate [--write | --check]`): v0.1 and
  v0.2 bundles to v0.3 in one pass, mechanical changes only. See the
  [upgrade guide](upgrading-to-okf-v0.3.md).
- **Proof** (v3.0.1): `anima-mesh okf upgrade-check --since <rev>` runs the
  upgrade's gates against a baseline commit; `anima-mesh prompt <agent>`
  shows the exact prompt an agent reads, offline and without writing.
- **Writers** keep extension keys: `brains sync` keeps `x-*` keys on a
  materialized constitution; focus and schedule updates spread the existing
  frontmatter. `init` writes `okf_version: "0.3"` plus a `title` and
  `description` on the root index.
- **Edit check** (v3.1.0): `anima-mesh okf hook install` runs the
  validator after each Edit or Write in a Claude Code session and hands the
  problems in the file just written back to the session. See
  [Checked as you write](#checked-as-you-write-v310).

## Writing a memory file - the conventions

These rules are for any AI session or agent that creates or edits a bundle
concept. Humans may follow them too; the validator holds everyone to the
same warnings.

### 1. Frontmatter skeleton

```yaml
---
type: fact                      # REQUIRED. Lower-case house types (fact, decision, event, ...)
title: "Corporate identity"     # recommended
description: One sentence; index entries and search snippets use it.   # recommended
date: 2026-10-11                # AnimaMesh: the concept's domain date (decisions/events require it)
generated: { by: claude-code/claude-opus-5-5, at: 2026-10-11T14:05:00-04:00 }
sources:
  - { id: ein-letter, resource: "onedrive:Legal/irs-ein/CP575.pdf", title: IRS CP575 notice, x-animamesh-role: evidence }
  - { id: founder-report, resource: "founder report, 2026-10-11", author: human:ada, x-animamesh-role: intent }
# verified:      only when a check actually happened (see 3)
# status:        only draft or deprecated (see 4); superseded_by with deprecated
# stale_after:   when the fact has a known shelf life (see 5)
---
```

### 2. Provenance: `sources` and `generated`

- **`generated: { by, at }` on every meaningful write.** `by` is YOU as an
  actor, `at` is now, as a date-time with an offset. A trivial edit (format,
  whitespace, link repair, a lifecycle flag) does **not** move `generated.at`:
  moving it voids every verification on the file.
- **Actors** (SPEC §7): `human:<member-id>` for a person (the member ids in
  `animamesh.config.json`, e.g. `human:ada`); `<producer>/<version>` for an
  AI, the harness plus model, e.g. `claude-code/claude-opus-5-5`; any other
  `<scheme>:<id>` for everything else, e.g. `process:anima-mesh-brains-sync`,
  `team:finance`. Never write a free-text name.
- **`sources:` lists what the content was derived from**, one
  `{ id, resource, title?, author? }` entry each. `resource` is one of:
  - a bundle path: `/facts/x.md` from the bundle root, or `x.md` /
    `../facts/x.md` from this file's folder;
  - a URL (`https://...`) or another brain (`brain://<id>/<path>`);
  - a document-store file with the store's scheme (see
    [Document-store paths](#document-store-paths));
  - a short descriptor in words when there is nothing to follow
    (`"founder report, 2026-10-11"`). Any value with whitespace reads as a
    descriptor, never a path.
- **Another brain as a source, only upward** (v3.2.3). A person's brain
  may cite the brains it is linked to. A shared brain (org, team, group)
  never lists a member's own brain as a source: its readers cannot be
  assumed to open it. Write what the shared brain relies on INTO it, with
  the contributor as `author` and evidence every reader can open
  ([lineage.md](lineage.md#which-way-a-source-may-point)).
- **Files in another repository** (a sibling repo, a path written from the
  repository root such as `bundle/facts/x.md`, a home folder `~/...`) are
  not bundle paths. Cite another repository by URL
  (`https://github.com/<owner>/<repo>/blob/main/<path>`) or in words
  (`"other-repo: notes/list.md"`), and a file in this bundle as `/facts/x.md`.
- What the principal told you is a source with `author: human:<id>`.
- **Cite claims with footnotes keyed to `sources[].id`**:
  `EIN issued 2025-07-09.[^ein-letter]` plus `[^ein-letter]: IRS CP575 notice`.
- **In a claims file, one section per claim** (v3.2.4). The heading is the
  claim after an id that never changes (`## C1. The claim`); under it,
  `Evidence:` (footnoted), `Argument:` (why the evidence supports it),
  `Limits:` (how far it goes, optional) and `Serves:` (which part of the
  ask or which rule it answers). An output that cites the claims file
  names the claims it took: `x-animamesh-claims: [C1, C2]` on that source
  entry ([lineage.md](lineage.md#a-claim-as-its-own-section-v324)). When
  the request behind the work numbers its points, `Serves:` names them by
  number, and a point a person leaves out is recorded on the entry that
  cites the request (`x-animamesh-left-out`,
  [lineage.md](lineage.md#did-we-answer-what-was-asked-v33)).

### 3. Trust: `verified` is a record of a check, never a hope

```yaml
verified:
  - { by: claude-code/claude-opus-5-5, at: 2026-10-11T14:05:00-04:00, note: read the signed original }
  - { by: human:ada, at: 2026-10-11T15:00:00-04:00, note: confirmed in session }
```

- Add an entry only when someone actually **checked the content against a
  source or the resource itself**. `note:` (optional) says what the check was.
- **A check covers the text as it was.** v0.3 counts an event only when its
  `at` is at or after `generated.at`. When you rewrite a verified concept,
  the old events stay as history and no longer count; record a new event
  only after a new check.
- `human:` entries only when the person themself confirmed. Never forge
  one, and never move `generated.at` back to keep an old check counting.
- An event needs both `by` and `at`; one without them is ignored.
- One verifier can be a bare mapping (`verified: { by, at }`).

### 4. Lifecycle: `status` and `superseded_by`

- Omit `status` for the normal case: absent means `stable`.
- `status: draft` means not yet reviewed or possibly incomplete.
- `status: deprecated` means kept for links and history, no longer current.
  When a newer concept **fully** replaces this one, add
  `superseded_by: <path to it>`. Setting both is a lifecycle change, not a
  content change: it does not move `generated.at`. It is the one edit the
  house rules allow on an otherwise immutable record (a decision).
- A partial supersession ("only its model choice") leaves the old concept
  `stable` and is described in the new one's `supersedes:` prose.
- Any other value is **not stable** in v0.3. Domain workflow state is never
  `status`: a talk is `stage: confirmed`, a document `extraction: cataloged`,
  a CRM record `stage: sent`.

### 5. Freshness: `stale_after`

An absolute instant after which the content should be re-verified before
anyone relies on it: `stale_after: 2027-03-01T00:00:00-05:00`. A date alone
means midnight UTC. A value that does not parse counts as stale.

### 6. Reserved files

- **`index.md`** below the root: no frontmatter. The **bundle root**
  `index.md` carries `okf_version: "0.3"` and may carry `title`,
  `description` (one sentence on what the brain holds and when to use it),
  `license`, and `x-*` keys. Anything that regenerates an index keeps them.
- **`log.md`**: no frontmatter, `# Bundle log`, `## YYYY-MM-DD` groups
  newest first. Never rewrite an old entry.

### 7. Extension keys and house keys

New AnimaMesh keys are `x-animamesh-<name>`; v0.3 promises no future OKF
key starts with `x-`. The existing house keys (`date`, `markings`, `share`,
`stage`, `immutable`, `supersedes`, `mirror-of`, `context-sources`,
`extraction`, `memory-layer`, `reads`, `verified[].note`, ...) are **not
renamed**: the spec says SHOULD, consumers must keep unknown keys, and
renaming every brain buys nothing today. If OKF ever defines one of those
names with another meaning, that is a planned major release.

v3.2.0 adds these extension keys (dated facts and dream-safe lineage,
[lineage.md](lineage.md)):

| Key | Where | Meaning |
|---|---|---|
| `x-animamesh-okf-profile` | bundle-root `index.md` | `"3.2"`: the brain opted into the v3.2 rules (`okf migrate --to 3.2 --write`, or `init`) |
| `x-animamesh-history` | a concept | the values a fact had before, oldest first: `{ as_of, was, sources?, recorded? }` |
| `x-animamesh-date-inferred` | a concept | `true`: migration guessed the `date`; a person who confirms it deletes the key |
| `x-animamesh-as-of` | a `sources` entry | the cited concept's as-of (`date`) the citing file relied on, `YYYY-MM-DD` |
| `x-animamesh-read-at` | a `sources` entry | when an external record was read |
| `x-animamesh-points` | a request | the ids of all its points, in quotes: what `okf claims answers` counts ([lineage.md](lineage.md#did-we-answer-what-was-asked-v33)) |
| `x-animamesh-superseded-by` | a deprecated concept | one path or a list: its successors, for a split |
| `x-animamesh-retired-reason` | a deprecated concept | why it has no successor |

The house key `date` doubles as a concept's **as-of**: when the fact was
true or observed (`generated.at` stays the recorded time).

`reads:` on an agent is an engine key, not an OKF path field: its entries
resolve from the bundle root, then the instance root.

## Checked as you write (v3.1.0)

A session learns these conventions from its instructions, usually as a
short form with a link here; the validator is what holds everyone to them.
Since v3.1.0 the validator also runs while a Claude Code session writes.
`okf hook install` adds a `PostToolUse` hook to the brain's
`.claude/settings.local.json`. After every Edit or Write it checks the
bundle, and when the file just written has problems it hands them to the
session: the rule, the message and a pointer to this page. The session
fixes the file while it still has it in hand. A clean file, a file outside
the bundle and anything else get no message.

```bash
pnpm cli okf hook install --instance ../my-brain   # from the engine checkout; ends with a smoke test
pnpm cli okf hook remove --instance ../my-brain
```

- **Per machine.** The command names this machine's node and this engine
  checkout by absolute path, so it lives in `settings.local.json` (keep it
  git-ignored; never commit it) and does not depend on the PATH a desktop
  app gives its hooks. Install it on each machine that edits the brain with
  Claude Code, and again after you move the engine or change node versions:
  install replaces its own entry and leaves the rest of the file alone. In
  a synced folder the file syncs with the brain; on a machine where those
  paths do not exist the hook fails as a non-blocking error until you run
  install there (the last install wins) or remove it.
- **Only the file just written.** Problems elsewhere in the bundle, such as
  another writer's work in progress, are not reported. `validate` before
  you commit is still the gate.
- **v3.2 rules wait for the opt-in.** The hook runs the engine checkout it
  was installed from, so a new engine rule would reach the brain before
  its pin moves. In a brain whose root `index.md` does not carry
  `x-animamesh-okf-profile: "3.2"`, the hook drops every v3.2 rule
  (dated sources of truth, history and edge dates, claims coverage, the
  actor check); `validate` still shows them as warnings. After `okf migrate --to 3.2 --write` the hook reports
  them, and an undated source of truth is an error.
- **What it does not see.** Edits made through a shell (`sed`, a script,
  `okf migrate`) and other tools' sessions (the engine wires no Codex
  equivalent). Cloud agents never write concepts, so they never need it.
- **Exit codes.** 2 with the findings when the file just written has
  problems (Claude Code shows them to the model), 0 otherwise, and 1 when
  the check itself cannot run, which Claude Code reports as a non-blocking
  hook error and never as a finding. An engine checkout older than v3.1.0
  has no `okf-hook` entry, so a hook pointing at one fails the same
  non-blocking way.
- **Cost.** One bundle load and validation per edit: about 0.2 to 0.5
  seconds for a brain of a few hundred concepts.
- **Windows.** The command is written for both shells Claude Code uses
  there, Git Bash and PowerShell (`node` from PATH, single-quoted
  forward-slash paths); the smoke test runs only on macOS and Linux.

## Lineage: medium, and opinionated

Why it matters, and the shape that works (sources of truth, then claims,
then the output): [lineage.md](lineage.md). The rules are here.

A brain is written by agents over weeks. A reader needs to answer: *what
was this made from, what did the principal actually ask for, which earlier
version did it replace, and did any of that change since?* OKF v0.3 has no
lineage field. It says a `sources` entry that points at another concept is
already a derivation edge (§5.1, §6.4), and leaves typing to extension keys.

AnimaMesh picks a **medium** level:

| Level | What it records | Verdict |
|---|---|---|
| Loose | Prose: "based on the call notes" | Not enough. No code can follow it; an agent rediscovers it by luck. |
| **Medium** | **Typed backward edges on `sources`, a snapshot per edge, `superseded_by` for replacements** | **The convention.** Four role words and one optional timestamp per edge. |
| Tight | Per-claim derivation graphs, content hashes, pinned commit SHAs, mandatory lineage on every file | Not adopted. Too costly for agents to keep true, and git already has the exact history. |

v3.2 stays at medium. It adds coverage checks on the footnote convention a
brain already uses (a footnote that names no source, a source no footnote
cites, a claim that cites only the ask), all warnings, and only on claims
files, outward outputs and files that already use footnotes. Claim tiers
(stated, sourced, inferred) are derived from those footnotes when asked
for, never stored. There is still no per-claim derivation graph:
[lineage.md](lineage.md#claims-tiers-and-credit-v32).

### The rules

1. **Edges live on `sources`, and point backward.** A derived concept lists
   what it was made from. Nothing writes a forward pointer ("used by"), so a
   decision or event never has to be edited because something was later
   built on it. What was built on a concept is computed by scanning
   (`okf lineage` does).
2. **Type the edge with `x-animamesh-role`** on the `sources` entry. Four
   values, one per entry:

   | Role | Use it for | Not this |
   |---|---|---|
   | `intent` | The ask for **this piece of work**: what it is for, what was requested | A standing rule the principal once wrote is `guidance`; a fact the principal reports is `evidence` |
   | `evidence` | Facts and documents the claims rest on, whoever reported them (a call, a record, a letter) | An earlier version of the same work is `prior` |
   | `prior` | An earlier version this one was made from (a draft, last year's filing) | A different work it reused facts from is `evidence` |
   | `guidance` | Rules, standards, templates, requirements it had to meet (a posting's criteria, a house rule, a boundary) | The ask itself is `intent` |

   The role belongs to the **edge**, not to the cited concept: the same
   decision can be `intent` for one deliverable and `guidance` for another.
   It means nothing on a concept itself (a warning says so). When one
   source plays two roles, pick the one the work depends on most, or cite
   it twice with two ids. An entry without a role is an ordinary, untyped
   source. An unknown role is a warning (`animamesh/lineage-role`), never
   an error.
3. **Record when you read an in-bundle source.** Optionally, set the entry's
   `last_modified` (an OKF key, §5.1) to the source concept's `generated.at`
   at the time you read it, e.g.
   `{ id: brief, resource: brief.md, x-animamesh-role: intent, last_modified: 2026-07-14T09:00:00-04:00 }`.
   `okf lineage` then flags the edge "upstream changed" when the source is
   meaningfully rewritten later.
   - Re-reading the source and finding nothing to change means updating the
     snapshot only. That is a trivial edit: do not move your own
     `generated.at`.
   - A source with no `generated.at` gets no snapshot; it never flags.
   - Without a snapshot the edge is compared with the derived concept's own
     `generated.at`. So when you rewrite a concept's content, re-read the
     sources `okf lineage` flags first: your new `generated.at` clears
     every edge without a snapshot.
   - On an external source (a URL, a store file) `last_modified` keeps its
     spec meaning, when that source last changed. External edges are never
     drift-checked by the engine. A `brain://` edge is, from v3.2.3,
     against what the linked brain shares
     ([lineage.md](lineage.md#across-brains-v323)).
4. **Replacements use `superseded_by`.** When a final replaces a draft, the
   draft becomes `status: deprecated` with `superseded_by: <final>`, and the
   final lists the draft as a `prior` source. The draft keeps its own
   `sources` untouched. `sources` stays the authoritative derivation record;
   `superseded_by` is lifecycle only.
   Quiet edges never flag (v3.2): a `prior` edge, every edge of a citing
   concept that is deprecated or `immutable: true`, and an edge into a
   deprecated concept with no live successor ("retired"). An edge into a
   deprecated concept that has a successor follows it: "absorbed into
   <successor>", and it flags "upstream changed via <successor>" when the
   successor's own edges flag; a flag it had into the note itself, before
   the note was absorbed, stays ([lineage.md](lineage.md#after-a-dream)).
5. **Where to use it.** Type the edges on anything that leaves the brain or
   commits the principal: deliverables (an application, a proposal, an
   outreach message, a filing, whatever `type` the brain gives them) and
   `decision` concepts. This is a convention the engine does not enforce;
   elsewhere it is optional and untyped sources are fine.
6. **Workflow state stays in `stage:`.** "Drafted", "sent", "submitted" are
   domain stages, not lineage and not `status`.

### A worked chain

The sample brain carries one: the
[Harborlight audit outline](sample-brain/bundle/crm/engagements/2026-harborlight-content-audit/2026-07-17-audit-outline-sent.md),
sent by the founder, made from her ask (`intent`, a descriptor with
`author: human:casey`), the engagement record and the client call
(`evidence`), the boundary screen (`guidance`), and the agent's draft
(`prior`, now deprecated with `superseded_by`).

```yaml
---
type: crm-outreach
title: "Harborlight audit outline - as sent"
date: 2026-07-17
stage: sent
generated: { by: human:casey, at: 2026-07-17T16:40:00-04:00 }
sources:
  - { id: ask, resource: "founder direction in chat, 2026-07-14", author: human:casey, x-animamesh-role: intent }
  - { id: engagement, resource: ../2026-harborlight-content-audit.md, x-animamesh-role: evidence }
  - { id: boundary, resource: /facts/founder-boundary.md, x-animamesh-role: guidance }
  - { id: draft, resource: 2026-07-15-audit-outline-draft.md, x-animamesh-role: prior, last_modified: 2026-07-15T10:20:00-04:00 }
---
```

```text
$ anima-mesh okf lineage crm/engagements/2026-harborlight-content-audit/2026-07-17-audit-outline-sent.md --instance docs/sample-brain
```

## Document-store paths

Brains often cite files that live in a document store (OneDrive, Google
Drive, Dropbox), never copied into the repo. v0.2 brains wrote them as bare
paths, `Legal/irs-ein/CP575.pdf`. Under v0.3 a value without a scheme
resolves from the file's folder, so that now reads as a missing file
inside the bundle. Write the store as a **URI scheme**, named like the
store in `context-sources:` / the storage provider:

```yaml
sources:
  - { id: letter, resource: "onedrive:Legal/irs-ein/CP575.pdf", title: IRS CP575 notice }
  - { id: deck, resource: "google-drive:Sales/2026/pitch-deck.pdf" }
```

- A scheme reads the same in every path field and to every OKF consumer,
  and it is what `brain://` already does.
- Percent-encode spaces in a store path (`My%20Folder/file.pdf`), or keep a
  descriptor in words instead (`"Google Drive: Sales/My Folder/file.pdf"`):
  any value with whitespace reads as a descriptor, never a path.
- The `animamesh` profile warns on scheme-less, extension-bearing paths that
  resolve to nothing in the bundle (`animamesh/store-path`; it needs the
  disk to tell them from assets, so `anima-mesh validate` checks and a
  remote validation does not). `okf migrate` lists them; it never guesses
  which store a file is in.

## Not adopted (yet)

**Attested Computations** (SPEC §10) are recognized by the validator but
not executed. **Validity windows, source drift signals and a `refuted`
verification event** are deferred upstream (§12.2); the lineage snapshot
above is AnimaMesh's local, advisory drift signal until OKF settles one.
