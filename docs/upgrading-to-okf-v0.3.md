# Upgrading a brain to OKF v0.3 (engine v3.0.0)

This is the runbook for moving an existing brain, built on OKF v0.2 under
engine v2.x, to OKF v0.3 under engine v3.0.0. It is written for a deep,
long-lived brain: hundreds of concepts, several writers committing on the
same day, records that are immutable by house rule, and trust that people
rely on. The conventions themselves are in [okf-v0.3.md](okf-v0.3.md).

The upgrade never rewrites what a brain knows. The engine reads v0.2
bundles best-effort, `okf migrate` changes only what has one right answer,
and everything else comes back to you as a list.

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

1. **Pin every writer first.** A brain has more than one writer: a cloud
   Worker, a laptop beat, interactive sessions, other tools. An older
   engine warns on the new root-index keys and its `okf migrate` would
   rewrite the root frontmatter. Move every `engine.ref` (instance config,
   cloud deploy, laptop checkout) to `v3.0.0` before you migrate the
   bundle, and redeploy the Workers ([deploying-cloud.md](deploying-cloud.md)).
2. **Start from a clean, current `main`.** Pull (rebase) first. Do the
   upgrade in one sitting so no writer lands half-way through.
3. **Take the baseline.** Save the output of both commands; you compare
   against them at the end.

   ```bash
   pnpm cli validate ../my-brain > /tmp/before-validate.txt
   pnpm cli okf trust --instance ../my-brain > /tmp/before-trust.txt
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

Repeat Step 1 to 3 until `migrate --check` exits 0 and `validate` passes
with the warnings you have decided to live with (ideally none). `--check`
blocks only on pending rewrites and unsettled paths; trust and lifecycle
leftovers (`verified-before-change`, `superseded-by`, `status`) stay on the
list as judgments you have made, without failing the gate. Then:

- add the root `description`, one sentence an agent can use to pick this
  brain among several;
- compare `okf trust` with the baseline: every tier change should be one
  you saw in `verified-before-change`;
- record the upgrade in `bundle/log.md`, newest first: the engine version,
  what migrate changed, how many tier drops you accepted or re-checked;
- commit and push as one change, then let the next scheduled beat run and
  read its *Knowledge trust* section.

## Step 4 - adopt lineage where it pays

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

## Rolling back

Engine v3.0.0 reads a v0.2 bundle best-effort, so you can upgrade the
engine and leave the bundle at 0.2 for as long as you need. To undo a
migrated bundle, revert the migrate commit; to undo the engine, move
`engine.ref` back to the last v2.4 tag. Neither touches the ledger.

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
