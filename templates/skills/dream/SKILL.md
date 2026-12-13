---
name: dream
description: Dream an AnimaMesh brain's raw memory into fewer, better pages without losing lineage. Folds working and episodic notes (drafts, call notes, feedback, prep and running notes) into one memory-layer semantic page per topic, retires the notes with a pointer forward, keeps every date, history entry, marking and footnote, and passes `okf dream check` before the commit. Use this whenever someone asks to dream, compact, consolidate, tidy or summarize working notes, says a folder has too many notes or drafts, wants agents to read less, asks to fold a workspace into a page, or asks what is ready to dream - even if they never say "dream".
---

# Dream: compaction that keeps lineage

A dream rereads a brain's raw memory (notes tagged `memory-layer: working`
or `episodic`) and rewrites it into fewer, better pages, one per topic, so
agents read less and know more. In AnimaMesh it must also keep lineage,
and where it can, add to it: every sentence on a dreamed page still traces,
through a footnote, to the notes it absorbed and to the original documents
under them. Nothing is deleted; absorbed notes are retired with a pointer
forward, and lineage follows that pointer.

You do the reading, grouping and writing. Code guides you before
(`okf dream plan`) and checks you after (`okf dream check`). The check is
deterministic and strict: it is how a person trusts a dream they did not
watch.

## The eight steps

1. **Plan.** Run `node <this skill>/scripts/plan.mjs` from inside the
   brain (or `pnpm cli okf dream plan --instance <brain>` from an engine
   checkout). Read all of it: candidates by folder, which are cited as
   evidence, what is never offered, undated sources of truth, flagged
   edges, marked notes, sizes. Write down the baseline path it prints; a
   brain without git needs it in step 8. Each folder's line says when its
   topic settled; dream only what "When to dream" below allows. No
   candidates because nothing is tagged? Read `references/playbook.md`
   (tagging a brain) first.
2. **Group** the candidates by topic. That is your call; a topic may draw
   from several folders, and unrelated topics never share a page
   (`references/playbook.md`, `references/split-rule.md`).
3. **Read** every note in a group, and the sources of truth they cite.
4. **Write** one page per topic, about half the words of its notes or
   less: each fact once, the result rather than the process, every
   number, date, name, decision and reason kept.
   `references/page-shape.md` for the frontmatter, body and length,
   `references/citing.md` for footnotes and roles,
   `references/dates-and-history.md` for as-of dates and history,
   `references/markings.md` for markings.
5. **Retire** each absorbed note (`references/retiring.md`). Edit only the
   lifecycle keys, and leave its dependents alone.
6. **Amplify**: add missing `evidence` edges on the page where the original
   is in the brain and really says what the sentence says
   (`references/amplify.md`).
7. **Log**: one entry in `log.md` with files and words before and after
   (`references/log-entry.md`).
8. **Check**: `node <this skill>/scripts/check.mjs` (a git brain: since
   HEAD; without git: `--baseline <the path from step 1>`). Fix what it
   names and rerun until it passes. Then commit (and push, in a git
   brain). Never commit a dream that fails the check.

## When to dream

A dream page is final: a later dream never adds to it. So a topic dreams
once, after it settles. The plan labels each folder of candidates:

- **finished** (it settled at least 30 days ago, or the brain's
  `dream.settleDays`) and **old** (over a year ago): ready to dream.
- **recent**: it settled inside that window, its event is still ahead,
  or focus, nags, the watch list or a calendar row dated today or later
  still links it. It waits.
- **undated**: no date to go by; judge from what its notes say.

Two exceptions, each named with its reason in the log entry: the person
asked you to dream this topic (their ask beats the label), or a recent
topic is clearly over (the event happened and nothing in it is still
moving). Hold back a finished topic whose notes say it continues, and say
so in your closing message. Asked for "whatever is ready", dream the
finished and old topics and list the recent ones you held.

`references/worked-example.md` walks all eight on a small fictional
workspace. `references/failure-modes.md` lists what goes wrong and which
rule catches it; read it before step 4 the first time.

## Rules that are never bent

- **Never delete a file.** Retire it: `status: deprecated` with a
  successor.
- **Never invent.** Every claim on a page is in an absorbed note or an
  original, with a footnote to the source that states it. A number, date,
  name or decision you cannot find stays out.
- **Never touch what the plan excludes** (decisions, immutable records, the
  constitution, sources of truth by type, dream pages, `log.md` entries),
  **the originals the notes cite, or anything built on a note you absorb**:
  cite them, never retire or edit them. The one allowed edit is dating an
  undated original you cite as evidence with
  `x-animamesh-date-inferred: true` (`references/dates-and-history.md`).
  Retire only the working and episodic notes you absorb, and change only
  their lifecycle keys.
- **Keep every flag.** An edge whose fact changed since it was cited keeps
  its old as-of on the page; a dream never clears "fact changed since
  cited" (`references/dates-and-history.md`).
- **Markings only grow.** A page carries at least the union of its notes'
  markings; marked text never goes into an unmarked page or the log.
- **Fresh provenance.** The page's `generated` is yours: `by` names you
  (for example `claude-code/<model>`), `at` is now. Never copy a note's
  `generated` or `verified`.

## Without the scripts

The scripts only find the engine and run `okf dream plan` and
`okf dream check`. If they cannot (a locked-down laptop that runs nothing
new), follow the references by hand: they hold every rule the check
enforces. Then ask the person to run the check wherever the engine runs for
this brain before anything is committed.

## When you finish

Tell the person, in a few lines: the pages written, the notes absorbed
(count and folder), any split or prune, files and words before and after,
evidence edges you added, edges you propose on other concepts (not made),
and what is still open. Never paste marked text into that message.
