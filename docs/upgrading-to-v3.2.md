# Upgrading a brain to v3.2

v3.2.0 "traceable memory" adds dated facts that can change, dreaming
(compaction that keeps lineage), claims you can trace and credit, and
traces as files. A plain pin bump changes nothing a brain relies on: the
new rules wait until the brain opts in, and the edit hook of a brain that
has not opted in says exactly what it said under v3.1.0. This page is the
whole procedure, in order. Each step says what it changes and how to check
it.

What is new, and where it is explained:

| Feature | Read |
|---|---|
| Dated sources of truth, facts changed in place with history, "fact changed since cited" | [lineage.md](lineage.md#dated-facts-v32) |
| Dreaming: `okf dream plan`, the `dream` skill, `okf dream check` | [dreaming.md](dreaming.md) |
| Claims coverage, claim tiers, `okf credit`, the actor check | [lineage.md](lineage.md#claims-tiers-and-credit-v32) |
| Engine skills in every brain (`export-local`) | [local-agents.md](local-agents.md#engine-skills-in-every-brain-v32) |
| Lineage across linked brains (v3.2.3): `okf lineage` follows `brain://` sources | [lineage.md](lineage.md#across-brains-v323) |
| All of v3.2 on one page, with pictures (open in a browser) | [lineage-explained.html](lineage-explained.html) |
| A claim as its own section with its argument (v3.2.4): the `claims` skill, `okf claims plan` and `okf claims check` | [lineage.md](lineage.md#a-claim-as-its-own-section-v324) |
| Traces as files (opt-in) | [telemetry.md](telemetry.md) |

## 1. Move the pin

Point the brain at the latest v3.2.x tag, `"engine": { "ref": "v3.2.4" }` in
`animamesh.config.json` (and check out `v3.2.4` in the engine checkout the
brain runs from). Nothing changes yet. `anima-mesh validate <brain>` may
now show new **warnings** (claims coverage, dated sources of truth); they
are advice, and the edit hook does not report them until step 2.

## 2. Opt in: `okf migrate --to 3.2`

```bash
anima-mesh okf migrate --to 3.2 --instance <brain>            # dry run: what it would change
anima-mesh okf migrate --to 3.2 --instance <brain> --write
anima-mesh validate <brain>
anima-mesh okf upgrade-check --since HEAD --instance <brain>   # in a git brain
```

The migration is mechanical and never guesses:

- An undated source of truth (a non-layered `fact`, `reference`, `event` or
  `decision`, or anything cited as `evidence`) gets a `date` from the ISO
  date at the start of its file name, else from the date part of its
  `generated.at`, marked `x-animamesh-date-inferred: true` until a person
  confirms it.
- An edge to a dated concept gets `x-animamesh-as-of`: the date the citing
  file relied on.
- The root index gets the marker `x-animamesh-okf-profile: "3.2"`. From
  here the v3.2 rules apply: the edit hook reports them, and an undated
  source of truth is an error.
- It never edits `verified`, `generated`, or a frozen file (immutable
  records, the constitution, mirrors). What only a person can date is
  listed, and the marker is **held** until that is done; upgrade-check U0
  then says why.

Check: `validate` shows 0 errors; the plain profile
(`validate <brain>/bundle --profile okf`) shows nothing new;
`okf upgrade-check` has no FAIL. Commit the migration on its own.

The claims warnings (`animamesh/uncited-source`,
`animamesh/intent-only-claim`) can be many on a brain that already uses
footnotes. Once the brain is marked, the edit hook reports a file's
warnings when a session edits that file. Fix them as files come up: add
the footnote, or give a source that only shaped the file
`x-animamesh-role: guidance`. Never drop a source to quiet a warning.

## 3. The conventions, in the brain's CLAUDE.md

New brains get these from `init`. An existing brain adds them to its
conventions list:

```markdown
- Sources of truth carry `date`, their as-of (facts, references, events, decisions, and
  anything cited as `evidence`); `generated.at` is when it was written down.
- A fact that changes is edited in place: move `date` to the new as-of and keep the old
  value, `x-animamesh-history: [{ as_of: <old date>, was: "<old value>" }]`. Make a new
  file only when one fact splits into two subjects. A changed course is still a decision.
- An edge to a dated fact records the `date` you relied on: `x-animamesh-as-of` on its
  `sources` entry; an external record, when you read it: `x-animamesh-read-at`. Then
  `okf lineage --flagged` shows every claim whose fact changed since it was cited.
- A sentence that states a fact carries a footnote `[^id]` keyed to a `sources[].id`, and
  every `evidence` source is cited by one; the ask (`intent`) is never the support.
- Drafts, prep and running notes carry `memory-layer: working` (`episodic` for records of
  what happened). The `dream` skill folds them into one page per topic and retires them,
  keeping lineage; `okf dream check` gates the result. Never delete a note: retire it.
```

## 4. The skills: `export-local`

```bash
anima-mesh export-local --instance <brain>
```

It installs the engine's skills (the `dream` skill first) into
`.claude/skills/`, stamped with the engine version, and links
`.agents/skills` for Codex when that path is free. A same-named skill the
brain wrote itself is never touched. Commit the installed files with the
brain, so the skill is there wherever the brain runs. Optionally set
`"engine": { "localPath": "../anima-mesh" }` (relative to the brain) so
the skill's scripts find the engine; `ANIMA_MESH_ENGINE` works too.

## 5. Refresh the edit hook

```bash
anima-mesh okf hook install --instance <brain>
```

The hook runs the engine checkout it was installed from; reinstalling
writes the current paths. With the marker set, it now reports the v3.2
rules on the file just written.

## 6. Redeploy the cloud tier (if the brain has one)

The heartbeat Worker builds from the engine working tree, so deploy it only
from a **clean checkout at the tag** (`git status` empty, `git describe`
says `v3.2.4`). Then confirm the next beat in the ledger. Cloud runs write
no traces; the ledger stays their record.

## 7. Before the first dream: tag the supporting notes

`anima-mesh okf dream plan --instance <brain>` lists what a dream may
fold: notes tagged `memory-layer: working` or `episodic`. A brain whose
notes carry no tag has nothing to dream. Tag them first, in a commit of
their own: `working` for drafts, research, prep and running notes,
`episodic` for records of what happened (meeting notes, retros). Never tag
an original (a document, a transcript, a fact, a decision, an event), the
constitution or `log.md`. The tag is the only edit.

## 8. The first dream

In a local session in the brain, ask for it ("dream the working notes in
`<folder>`"); the `dream` skill runs the eight steps in
[dreaming.md](dreaming.md#how-to-run-one). Exclude notes that carry a
marking from the first pass if you want to see one first. It ends with:

```bash
anima-mesh okf dream check --instance <brain>                      # a git brain: since HEAD
anima-mesh okf dream check --instance <brain> --baseline <the plan's copy>   # without git
```

Commit only when it says PASS. Then `okf lineage --flagged` shows the
same flags as before, now on the pages.

## 9. Optional: traces as files

```json
"telemetry": { "traces": "files" }
```

Runs and the local heartbeat write their spans, and the edit hook one span
per edit, to `traces/` next to the ledger. Nothing leaves the machine
([telemetry.md](telemetry.md)).

## A brain on a locked-down laptop

Where nothing new may run (no scripts, maybe no engine checkout):

- Steps 1 to 4 can be done on another machine that has the engine, and
  the result synced or committed; the installed skill is plain files.
- The `dream` skill works without its scripts: the agent follows its
  references, which hold every rule `okf dream check` enforces.
- Run `okf dream check` wherever the engine runs for that brain (another
  machine reading the same synced folder, or a checkout of the same repo)
  before anything is committed or synced back.
- Telemetry stays off unless the brain sets it; local mode makes no
  network call either way.
