# Failure modes

What goes wrong in a dream, how to avoid it, and what catches it. Read
this once before your first page. "The check" is `okf dream check`; a
rule id (D1 to D17, U4 to U9) means it fails the dream. "Nothing" means
no code can see it: only you, and the person who reads the page, can.

| What goes wrong | How to avoid it | What catches it |
|---|---|---|
| **An invented fact**: a number, date, name or decision no note or original states | Write only what you can footnote to a source that says it. When a note is vague, the page is vague in the same place, or the question goes under "still open". | Nothing. The faithfulness eval and the reader. |
| **Advice written as a decision**, often while shortening: "Pia suggests keeping the raku evening class" becomes "the raku evening class stays" | Keep who said it and how (suggests, wants, asks). It goes under what was decided only when a note records the decision; a later note that changes the same thing wins. | Nothing. The faithfulness eval and the reader. |
| **A dropped number, date or name** | Before writing, list every fact in every note; tick each off as it lands on the page. Drop chatter, never facts. | Nothing for body facts (the needle-recall eval looks); D11 for history entries. |
| **A dropped or reworded history entry** | Copy every `x-animamesh-history` entry of every note, `as_of` and `was` exactly, merged oldest first. Two entries may share an `as_of`: keep both. | D11, and U5 for the original's own history. |
| **A laundered inference**: an agent's conclusion footnoted to a document that does not state it, so it reads as sourced | Footnote a claim only to a source that states it. Carry `x-animamesh-premises` and `x-animamesh-confirmed` over unchanged. | Nothing in the check; `okf lineage --claims <page>` shows each claim's tier for a reader to question. |
| **A copied `generated` or `verified`** | Write your own `generated: { by: <you>, at: <now> }`. A page has no `verified` until someone checks it. | D5 (fresh `generated.at`), D6 (`generated.by` names you). |
| **A refreshed as-of that hides a changed fact** | On an evidence edge carried from a note, copy the note's as-of, never today's and never the original's current `date`. | D12a, and D12b for the flag itself. |
| **A dropped snapshot that clears "upstream changed"** | Carry the note's `last_modified` (or its `generated.at` when the edge had none) onto the page's edge. | D12b: a dream never clears a flag. |
| **A dropped marking** | The page carries the union of its notes' markings, or marked content gets its own marked page. | D10. |
| **Marked text in the log or the closing message** | Name a marking, never what it hides. | Nothing. |
| **A deleted note** | Retire it: `status: deprecated` and a successor. Never delete a file. | D1. |
| **A retired note edited beyond its lifecycle keys** | Change only `status`, `superseded_by`, `x-animamesh-superseded-by`, `x-animamesh-retired-reason`. | D2a. |
| **Editing what the plan excluded**: a decision, an immutable record, the constitution, a source of truth, an earlier dream page | Cite them; never retire or edit them. | D13, U8 for frozen records. |
| **Editing an original or a dependent**: a fact a note cited, or a concept built on a note you absorbed | Leave them as they were. Lineage follows the successor; the only allowed edit is an inferred `date` with `x-animamesh-date-inferred: true` on an original you cite as evidence. | D13. |
| **Retiring something that is not a working or episodic note** | Absorb only the plan's candidates. | D13. |
| **Citing an undated original as evidence** | Date it from its file name or `generated.at` with `x-animamesh-date-inferred: true`, or do not cite it as evidence. | D15 (a new `undated-truth` error), D13 (a date without the flag). |
| **Topics mixed on one page** | One page per topic; unrelated topics never share a page, even in one folder. | Sometimes `animamesh/split-candidate` (a warning); the split eval. |
| **Dreaming a topic that is still moving** | Dream finished and old topics. A recent one waits unless the person asked for it or it is clearly over; name the reason in the log entry. | The habit; the plan's label. |
| **A page past the read cap** | Keep the whole file under 12000 characters; split by sub-topic, never drop facts to fit. | D16. |
| **A footnote that names no source** | Every `[^id]` matches a `sources[].id` on the page; rename clashing ids and update the footnotes and history `sources` to match. | D9, `okf/footnote-source`. |
| **A note left uncited** | Footnote at least one sentence to every `prior` and `evidence` entry. | D7 (the `prior` entry), `animamesh/uncited-source` (a warning). |
| **An absolute home path written into the brain** | Paths in the brain are relative to the file, or from the bundle root (`/facts/x.md`). Never `/Users/...` or `C:\...`. | `okf/path-field` warnings; the person reviewing the commit. |
| **A missing or malformed log entry** | One entry under today's heading, with "Before: N files, N words" and "After: N files, N words" lines. Never edit an older line. | D14. |
| **A commit before the check passes** | Run the check last; fix and rerun until it says PASS. | The habit. |
