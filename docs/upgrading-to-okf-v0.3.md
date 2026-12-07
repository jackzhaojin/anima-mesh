# Upgrading a brain to OKF v0.3 (engine v3.0)

This is the runbook for moving an existing brain, built on OKF v0.2 under
engine v2.x, to OKF v0.3 under engine v3.0.1 or later. It is written for a deep,
long-lived brain: hundreds of concepts, several writers committing on the
same day, records that are immutable by house rule, and trust that people
rely on. The conventions themselves are in [okf-v0.3.md](okf-v0.3.md).
A brain in a synced folder (OneDrive, SharePoint, Google Drive, Dropbox)
with no git takes the same steps in its own order, with engine v3.0.2 or
later: see [Brains in a synced folder](#brains-in-a-synced-folder-no-git).

The upgrade never rewrites what a brain knows. The engine reads v0.2
bundles best-effort, `okf migrate` changes only what has one right answer,
and everything else comes back to you as a list. Since v3.0.1 the proof is
built in too: `okf upgrade-check` runs the validation gates against the
commit before the upgrade (since v3.0.2, or against a copy of the folder
taken before it), and `prompt` shows what an agent will read, with no
model and no writes. An AI session can run the whole upgrade and prove it
without anyone relaying results back: see
[Running it with an AI agent](#running-it-with-an-ai-agent).

## What changes for an existing brain

| Change | What you will see | What to do |
|---|---|---|
| Trust counts only verifications at or after `generated.at` | Some concepts drop a tier (`okf trust` lists them as "verified only before the last change") | Re-check them, or accept the lower tier. Never move a timestamp. |
| Bare path fields resolve from the file's folder | `okf/path-field-root` warnings while the bundle still declares 0.2 | `okf migrate` adds the `/`; ambiguous ones come back to you |
| Paths into other repositories or written from the repo root | `okf/path-field` warnings (`../other-repo/x.md`, `bundle/facts/x.md`, `~/...`) | Cite another repository by URL or in words; a bundle file as `/area/x.md` |
| Document-store paths need a scheme | `animamesh/store-path` warnings on `sources` like `Legal/letter.pdf` | Write `onedrive:Legal/letter.pdf` (or a descriptor in words) |
| Every `.md` in `bundle/` is a concept | `animamesh/untyped-md` errors on files without frontmatter or `type` | Add frontmatter, or move the file out of `bundle/` |
| Root index may carry `title`, `description`, `license` | Nothing breaks; `okf migrate` keeps them | Add a one-sentence `description` |
| Unknown `status` is not stable | The *Knowledge trust* section lists them | Move domain state to `stage:` |
| `okf_version: "0.2"` | One `okf/version` warning | `okf migrate --write` sets "0.3" once paths are settled |

## Before you start

1. **Run the engine at v3.0.1 or later** (v3.0.2 or later for a brain
   without git; v3.1.0 or later to check concepts as they are written
   afterwards). Check out the engine tag, or download its source archive
   from GitHub, outside the brain's folder; run `pnpm install` and
   `pnpm verify`. v3.0.0 lacks `okf upgrade-check` and `prompt`; v3.0.1
   compares only with a git commit.
2. **Know every writer.** A brain has more than one: a cloud Worker, a
   laptop beat, interactive sessions, other tools. The upgrade bumps the
   brain's `engine.ref` (Step 3), and each writer should follow it soon
   after. Until a writer is redeployed it runs the old engine against a
   v0.3 bundle: it only warns on the new root-index keys, which is safe,
   but never run an older engine's `okf migrate` on the upgraded bundle.
   Redeploying a cloud tier is its owner's call (Step 4).
3. **Start from a clean, current `main`.** Pull (rebase) first. Do the
   upgrade in one sitting. If the remote moves while you work (cloud
   writers commit on their own), pull with rebase and run the Step 4
   gates again before you push, with the commit you rebased onto as the
   baseline (`git merge-base HEAD origin/main`): against the old one,
   the other writers' changes read as part of the upgrade.
   A brain in a synced folder has no `main`; it replaces items 3 and 4
   with [its own](#brains-in-a-synced-folder-no-git).
4. **Take the baseline.** Write down the brain's commit before you change
   anything (`git -C ../my-brain rev-parse HEAD`). It goes in the upgrade
   record before any commit, because `okf upgrade-check --since <it>` needs
   it at the end; `--since HEAD` after committing compares the upgrade with
   itself, and the check fails on purpose. Keep these outputs with the
   upgrade record (they are evidence; keep them out of public places):

   ```bash
   pnpm cli validate ../my-brain
   pnpm cli okf trust --instance ../my-brain
   pnpm cli okf migrate --instance ../my-brain
   ```

## Step 1 - dry run

```bash
pnpm cli okf migrate --instance ../my-brain
```

The dry run prints what it would change and a **needs judgment** list.
Nothing is written. `--check` does the same and exits 1 while anything is
pending, for a CI gate or a script.

What it changes, mechanically:

- the root `index.md` declares `okf_version: "0.3"` and keeps `title`,
  `description`, `license` and `x-*` keys (legacy keys such as `type:` go);
- a bare path field (`resource`, `sources[].resource`, `superseded_by`,
  `computation`) that resolves **only** from the bundle root gains a leading
  `/`, because v0.3 reads it from the file's folder;
- the v0.1 steps, for a brain that skipped v2.2: index and log frontmatter,
  newest-first logs, agent `sources:` to `context-sources:`, dropping
  `status: active` / `unverified`.

What it never does: edit `verified`, `generated` or any timestamp; edit a
constitution, an inherited constitution, an `immutable: true` record or a
`mirror-of:` file (it reports what it would have changed, as `frozen`);
turn `supersedes:` prose into `superseded_by`; guess which document store a
file is in. It keeps YAML comments, key order, a byte-order mark and CRLF
line endings. A path rewrite is checked by re-reading the result: if
anything but the intended values would change (a path-like line in a
prose block, a value folded onto the next line), the file is left alone
and the path comes back to you.

## Step 2 - work the needs-judgment list

Each leftover names its rule. Work them in this order.

### `path-ambiguous`

A bare path resolves from the file's folder **and** from the bundle root,
to different files. v0.3 silently retargets it to the folder. Decide which
was meant and write it explicitly: `./x.md` (this folder) or `/area/x.md`
(the root). While any of these remain, `okf migrate` **holds the version
at 0.2** (`version-held`), so the v0.2 root fallback keeps every path
working in the meantime.

### `path-root`

A root-only path migrate could not rewrite: inside a frozen file
(immutable, constitution, mirrored), or in a spot it cannot edit safely.
Fix it by hand where that file's rules allow a link repair (a mirrored
pair: edit both twins together); the version stays held until it is
settled.

### `path-outside`

A path that names nothing in the bundle under either reading: a file in a
sibling repository (`../other-repo/notes/list.md`), a path written from the
repository root (`bundle/facts/x.md`; the leftover names the `/` form when
the file exists), or a home folder (`~/...`). Cite another repository by
URL (`https://github.com/<owner>/<repo>/blob/main/<path>`) or in words.
If the brain's own instructions tell sessions to write paths from the
repository root, change that instruction too, or the warnings come back.

### `store-path`

A `sources` resource like `Finance/2026/statement.pdf` that names a file in
a document store. Rewrite each as the store's scheme, `onedrive:...`,
`google-drive:...`, `dropbox:...`, percent-encoding spaces, or turn it into
a descriptor in words (`"Google Drive: Finance/2026/statement.pdf"`). If
one brain cites more than one store, this is the step that tells them
apart; the engine cannot. A link fix like this is a trivial edit: do not
move `generated.at`.

### `verified-before-change`

The concept was verified, then meaningfully rewritten. v0.3 no longer
counts the old check. For each one, decide:

- **Re-check it.** Read the source again; if the content holds, add a new
  `verified` event dated now. The old one stays as history.
- **Accept the lower tier.** It is honest: nobody has checked this text.
- **The rewrite was not meaningful** (a link repair, a layout move, a
  rename sweep that bumped `generated.at` when it should not have): that is
  a judgment about history, and it belongs to the person who owns the
  brain. If they decide so, record the decision; never edit timestamps
  quietly to restore a tier.

### `frozen`

Something the v0.1 steps would change (a `status: active`, an agent's
`sources:`) sits in a frozen file. Change it by hand only if that file's
rules allow it.

### `descriptor-path` (optional)

A source written in words that looks like a store path
(`"Google Drive: Area/My Folder/file.pdf"`). It is valid v0.3 and raises
no warning; giving it a scheme (`google-drive:Area/My%20Folder/file.pdf`)
lets a reader follow it. Do it when you are sure of the store, or leave it.

### `status`, `superseded-by`, the rest

An unknown `status` moves to `stage:` (or another domain key). A
deprecated concept with a known replacement gets `superseded_by`. The v0.1
leftovers (`provenance`, `sources-shape`, `timestamp`, `citations`) follow
the table in the appendix.

## Step 3 - write, then validate

```bash
pnpm cli okf migrate --instance ../my-brain --write
pnpm cli validate ../my-brain
pnpm cli okf trust --instance ../my-brain
```

Set `animamesh.config.json` `engine.ref` to the engine tag you run.
Repeat Step 1 to 3 until `migrate --check` exits 0 and `validate` passes
with the warnings you have decided to live with (ideally none). `--check`
blocks only on pending rewrites and unsettled paths; trust and lifecycle
leftovers (`verified-before-change`, `superseded-by`, `status`) stay on the
list as judgments you have made, without failing the gate. Then:

- add the root `description`, one sentence an agent can use to pick this
  brain among several;
- update the brain's own `CLAUDE.md` / `AGENTS.md` wherever they teach
  v0.2 rules (root index frontmatter, `okf_version: "0.2"`, path forms),
  or the next session writes v0.2 again;
- record the upgrade in `bundle/log.md`, newest first: the engine version,
  what migrate changed, how many tier drops you accepted or re-checked.
  The full upgrade record (baseline, judgments, proof) goes in a decision
  that adopts v0.3, never as a file in `bundle/events/`: see
  [Lessons](#lessons-from-the-first-upgrades).

## Step 4 - prove it

Do not ship on "validate passed". Run the gates, read what agents will see,
and have someone who did not do the upgrade check it.

### The gates, in one command

```bash
pnpm cli okf upgrade-check --since <baseline commit> --instance ../my-brain
# a brain without git (v3.0.2): the copy of the folder taken before the upgrade
pnpm cli okf upgrade-check --baseline "<the copy>" --instance "<the brain>"
```

It compares the bundle now with the bundle at the baseline (read from git,
or from the copy; the brain is not touched) and exits 1 on any FAIL:

| Check | FAIL when | WARN when |
|---|---|---|
| U0 baseline | the baseline already declares 0.3 (it is not the commit before the upgrade) | |
| U1 version | the root index does not declare `0.3` | |
| U2 migrate | a rewrite or a path leftover is still pending | |
| U3 validate | any error | any warning (fix it, or record why it stays) |
| U4 nothing lost | a concept at the baseline is gone | |
| U5 trust history | a `verified` event was changed or removed | `stale_after` or `date` moved; any new `verified` event; a new concept that carries verification |
| U6 `generated` | it moved backward, was removed, or moved on an edit that touched only paths, lineage or lifecycle | content changed and `generated` did not |
| U7 tiers | a tier went up with no new verification | a tier went down (the baseline is read by its own version's rule, so v0.3 drops show) |
| U8 frozen | a constitution or `immutable: true` record changed | a `mirror-of:` record changed (change its twin too) |
| U9 replacements | a `superseded_by` does not resolve | a newly deprecated concept names no replacement |
| U10 lineage | | a new decision has no typed source |
| U11 log | | a line of `bundle/log.md` changed or disappeared |

PASS with warnings is normal: each WARN is a judgment you make once and
write down (in the log entry or the upgrade record). A new `verified`
event is always listed: confirm the check happened, and that a `human:`
entry was made by that person. The gates cover concepts and the root log;
sub-indexes, assets and files without a `type` are not compared, so look
at those in the diff yourself.

### What agents will read

```bash
pnpm cli prompt <agent> --instance ../my-brain --section "Knowledge trust"
```

renders the agent's exact prompt with a fake model, no credentials and no
network, and writes nothing (drop `--section` for the whole prompt). It is
not a trust check (the counts come from the same code as `okf trust`); it
shows what agents will read. Check that each deprecated concept shows its
replacement as a bundle path, that nothing listed as stale, draft or of
unknown status surprises you, and (whole prompt) that the operating rules
mention `x-animamesh-role`, which proves the rendering engine is v3.0.1 or
later. Capability lines describe the fake harness, not the agent's real
one.

### An independent review

Before you commit, have a second reviewer that did not do the upgrade (a
person, or a separate read-only AI session) check it. Give it only the
diff, the baseline outputs, the `upgrade-check` output and this runbook,
and ask it to:

- re-run `upgrade-check` and `validate` itself;
- read at least five changed concepts in full;
- confirm each `store-path` and `path-outside` decision points at a file
  that exists (the store, the repository and ref it names);
- confirm no `verified`, `generated` or timestamp line moved on a link
  repair;
- report what is wrong, ranked.

Fix what it finds and run the gates again. If no separate reviewer can be
started, do not ship: record the upgrade as unreviewed and leave the
commit for the owner.

### Ship, then watch one real run

Commit and push as one change. Then each cloud tier follows the new pin
and is redeployed by whoever owns it (your deploy runbook; record it where
you record infrastructure changes). An unattended session does not deploy:
it records the redeploy as left for the owner. After the next scheduled beat: it ran with no
failures, its commit and reports look normal, and the agents' *Knowledge
trust* section reads as `prompt` showed. A brain in a synced folder ships
by resuming its sync client instead:
[see below](#brains-in-a-synced-folder-no-git).

On engine v3.1.0 or later, install the edit check on each machine that
edits the brain with Claude Code, so a session hears about a broken
concept right after the edit that broke it:
`pnpm cli okf hook install --instance ../my-brain`. It writes the brain's
`.claude/settings.local.json` (keep it git-ignored) and ends with a smoke
test, which must say OK. See
[okf-v0.3.md](okf-v0.3.md#checked-as-you-write-v310).

## Step 5 - adopt lineage where it pays

Nothing forces lineage onto old records, and no migration adds it. Start
with what leaves the brain or commits its principal: the next deliverable
(an application, a proposal, a filing) and the next decision. Type their
`sources` with `x-animamesh-role` (`intent`, `evidence`, `prior`,
`guidance`), replace drafts with `status: deprecated` + `superseded_by`,
and read the result with `okf lineage <path>`. See
[okf-v0.3.md#lineage-medium-and-opinionated](okf-v0.3.md#lineage-medium-and-opinionated).

For a deep brain the useful order is: a principal's open deliverables
first, then decisions as they are made, then evergreen facts when they are
next edited for content anyway.

## Brains in a synced folder (no git)

A brain in OneDrive, SharePoint, Google Drive or Dropbox
(`"storage": { "kind": "synced" }` in `animamesh.config.json`, see
[storage.md](storage.md)) takes Steps 1 to 5 and the same gates, with
engine v3.0.2 or later. Three things differ: there is no commit to hold
the work back until it is proved, the baseline is a copy of the folder,
and there is usually no cloud tier or scheduled runner to redeploy or
watch. Every save reaches every machine as it is written, so the order
changes:

1. **Hold the other writers.** Close the brain on every other machine
   (assistant sessions, editors) and wait until the sync client shows the
   folder up to date. Then pause syncing on this machine for the length
   of the upgrade (OneDrive, Google Drive for desktop and Dropbox each
   have *Pause syncing*): your edits stay on this machine until they are
   proved. If the client or your organization does not allow a pause,
   keep the other machines closed until you finish; the copy is your way
   back. Do the whole upgrade on one machine.
2. **Check the folder.** `pnpm cli doctor --instance "<the brain>"`: no
   conflict copy, every file readable (the folder kept on this device).
3. **Take the baseline: copy the whole brain folder** to a folder of its
   own beside it, named so nobody mistakes it for the brain
   (`my-brain - before OKF v0.3`). Never inside the brain's folder, and
   never outside the drive your organization approves: the copy holds
   everything the brain holds. Write its path into the upgrade record.
4. **Steps 1 to 3** as above. A path outside the bundle gets the store's
   scheme (`onedrive:Legal/letter.pdf`) or words, not a repository URL.
5. **Prove it (Step 4)** against the copy:

   ```bash
   pnpm cli okf upgrade-check --baseline "<the copy>" --instance "<the brain>"
   pnpm cli prompt <hub agent> --instance "<the brain>" --section "Knowledge trust"
   ```

   The independent reviewer gets no diff: give it the brain, the copy,
   the gate output and the list of files you changed.
6. **Resume syncing** only when the gates pass and the review is done.
   Wait until the client shows the folder up to date, then run `doctor`
   again: no conflict copy may appear.
7. **If anything fails before you resume,** copy back what the upgrade
   changed (see [Rolling back](#rolling-back)), then resume: nothing else
   has seen the change. After you resume, the drive's version history
   restores a file at a time. Delete the copy once the upgrade is
   accepted.
8. **Install the edit check** (engine v3.1.0 or later) once `doctor` is
   clean after resuming, if the brain is edited with Claude Code:

   ```bash
   pnpm cli okf hook install --instance "<the brain>"
   ```

   It writes `.claude/settings.local.json` inside the brain folder with
   this machine's node and engine paths, then runs a smoke test that must
   say OK. The file syncs like the rest of the brain: on another machine
   whose paths differ, the hook fails as a non-blocking error until you
   run install there too (the last install wins). See
   [okf-v0.3.md](okf-v0.3.md#checked-as-you-write-v310).

There is no pull request and no commit message, so the upgrade record (in
the decision that adopts v0.3) carries what they would: the copy's path
and time, the gate results, each WARN and what you decided, the
reviewer's findings.

With no cloud tier and no scheduled runner there is nothing to redeploy
and no beat to watch. Watch the next real use instead: the next agent run
or assistant session reads the *Knowledge trust* section `prompt` showed.
For such a brain most of the upgrade's value is Step 5: its work is
interactive (proposals, applications, documents), and typed sources are
how a reader follows each piece back to what it rests on.

## Lessons from the first upgrades

- **The upgrade record is not an event.** Every agent prompt carries the
  five newest files under `bundle/events/` (up to 3,000 characters each),
  so an upgrade record there pushes real news out of what agents read.
  Put it in a decision that adopts v0.3; if the brain recorded its v0.2
  conventions as a decision, the new one replaces it (mark the old one
  `status: deprecated` with `superseded_by`). Keep raw command output out
  of the bundle: summarize it in the record, and keep the output with the
  pull request or beside the baseline copy.
- **"Decisions are never edited" needs one exception.** Deprecating the
  old decision, and repairing a path in its `sources`, are lifecycle and
  link edits that leave `generated.at` where it was. Say so in the
  brain's own instructions in the same change.
- **Words can hide an old path.** A source with a space in it is a
  descriptor, so `validate` does not check
  `"../other-repo/notes.md, section 3"`, yet a reader following it still
  lands nowhere. Repair the path inside and keep the words; new sources
  put the path in `resource` and the words in `title`.
- **A file that left its repository** is cited at the last commit that
  had it (`https://github.com/<owner>/<repo>/blob/<commit>/<path>`), not
  at `main`.
- **Write `generated.at` from the real clock.** A time ahead of the clock
  makes the next real check of that text look older than the text.
- **Proving a redeploy.** The agent card's `version` is the brain's
  `engine.ref`, not the code a Worker runs: check the Worker's new version
  id. An authenticated `POST /beat` on a day the agents already ran is a
  safe smoke test (they are skipped; nothing is committed or delivered);
  after midnight in the beat's time zone it runs them for real.

## Running it with an AI agent

The runbook is written so an AI coding session can do the whole upgrade
and prove it, including on a machine where nobody can relay its results
back. Paste this into a session opened in the brain, after replacing the
three placeholders `<brain path>`, `<engine path>` and `<owner>`:

```text
Upgrade this AnimaMesh brain (<brain path>) from OKF v0.2 / engine v2.x to
OKF v0.3 / engine v3.0.2 or later. The engine checkout is <engine path>.
Read the brain's own CLAUDE.md / AGENTS.md first and follow its rules on
commits, pushes, privacy and approvals; they win over this prompt.

Follow the engine's docs/upgrading-to-okf-v0.3.md exactly: "Before you
start", then Steps 1 to 4 (Step 5, adopting lineage, is not part of this
task). Use docs/okf-v0.3.md for the conventions. If animamesh.config.json
has "storage": { "kind": "synced" }, the brain is a synced folder with no
git: follow "Brains in a synced folder (no git)" for the order, and skip
every line below that starts "In git". Rules:
- Before any change, take the BASELINE and write it into an upgrade record
  in the brain. In git: the brain's current commit (never HEAD after you
  commit). In a synced folder: ask <owner> to close the brain on every
  other machine and pause syncing, then copy the whole brain folder to a
  folder of its own beside it; the BASELINE is that copy's path.
- Never move generated.at, a verified entry or any timestamp to keep or
  restore a trust tier; never add a verified entry for a check you did not
  make, and never a human: one. Never edit a constitution, an immutable
  record or one side of a mirror-of pair; list what they need.
- Never guess which document store a file is in: list it for <owner>.
- Do not back-fill lineage onto old records, and do not write the upgrade
  record as a file in bundle/events/.
- In git: if the remote moves, pull with rebase and run the gates again
  with the commit you rebased onto as the BASELINE.
Prove it before you commit (in a synced folder: before syncing resumes):
- okf migrate --check exits 0; validate passes with 0 errors, and every
  warning is fixed or explained;
- okf upgrade-check exits 0 (in git: --since BASELINE; in a synced folder:
  --baseline BASELINE), and every WARN is explained in the upgrade record;
- prompt <the hub agent named by deliverAgent in animamesh.config.json>
  --section "Knowledge trust" shows each deprecated concept's replacement
  as a bundle path;
- a separate read-only reviewer (an agent that did not do the work)
  re-runs those commands, reads at least five changed concepts and
  reports; fix what it finds and repeat. If you cannot start a separate
  reviewer, stop before you commit (or before syncing resumes) and say so
  in the record.
In git: commit (one change) and push per the brain's rules. In a synced
folder: tell <owner> it is safe to resume syncing, and once the client
shows the folder up to date, run doctor and confirm no conflict copy
appeared. Then, if the engine is v3.1.0 or later, install the edit check
(okf hook install --instance <brain path>) and confirm its smoke test says
OK; in git, confirm .claude/settings.local.json is git-ignored and never
commit it. Do not deploy any cloud tier: record the redeploy as left for
<owner>. The upgrade record (baseline, gate outputs, each WARN and its
decision, the reviewer's findings, what is left for <owner>) must stand on
its own without this conversation.
```

## Rolling back

Engine v3.0.0 reads a v0.2 bundle best-effort, so you can upgrade the
engine and leave the bundle at 0.2 for as long as you need. To undo a
migrated bundle, revert the migrate commit; to undo the engine, move
`engine.ref` back to the last v2.4 tag. Neither touches the ledger. In a
synced folder, before syncing resumes, replace the brain's `bundle/`
folder with the baseline copy's (delete it, then copy the copy's in, so
files the upgrade added go too), and copy back `animamesh.config.json`
and the brain's `CLAUDE.md` and `AGENTS.md`. After syncing resumes, the
drive's version history restores a file at a time. Leave the ledger as it
is. The edit check comes off with
`pnpm cli okf hook remove --instance <the brain>`, which takes out only
its own entry in `.claude/settings.local.json`.

## Appendix: v0.1-era mappings (for a brain that skipped v2.2)

| v0.1-era AnimaMesh | v0.2 / v0.3 |
|---|---|
| `status: verified` + `verified-by: "session read of original, <date>"` | `verified: { by: <harness>/<model that did it>, at: <date-time>, note: ... }` |
| `status: verified` after a principal-witnessed check | `verified: { by: human:<id>, at, note }` |
| `status: founder-reported` / `reported-by:` | drop; `sources: [{ id: founder-report, resource: "founder report, <date>", author: human:<id> }]` |
| `source: "<path>"` (singular) | `sources: [{ id: original, resource: "<store>:<path>", title }]` |
| bare-string `sources:` entries | `{ id, resource, title? }` entries |
| `status: immutable` / `decided` / `made` on decisions | drop (immutability is a house rule, not a lifecycle) |
| `status: cataloged` / `extracted` on documents | `extraction: cataloged` / `extracted` |
| domain `status:` in a `concept-type` | rename the property (`stage:`) in the schema and its concepts |
| `timestamp:` | `generated: { by, at }` when the writer is known; otherwise leave it (readers fall back) |

Never guess a `verified` entry. Leaving one out understates trust;
inventing one forges it.
