# The shape of a claims file

A claims file is `type: claims`. Its `sources` list is its whole lineage:
the ask (`x-animamesh-role: intent`), the facts it rests on (`evidence`),
the rules it must satisfy (`guidance`). Every footnote in the body names
one of those sources by its `id`.

```markdown
---
type: claims
title: "Proof points for outreach - the claims we may make"
description: What we may say about ourselves when we introduce ourselves to a media company.
date: 2026-08-06
generated: { by: human:dana, at: "2026-08-06T11:00:00-04:00" }
sources:
  - { id: ask, resource: "Dana in chat, 2026-08-06: what may we point to when we introduce ourselves", author: human:dana, x-animamesh-role: intent }
  - { id: talks, resource: /facts/founder-talks.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-08-04 }
  - { id: boundary, resource: /facts/founder-boundary.md, x-animamesh-role: guidance, x-animamesh-as-of: 2026-03-10 }
---

# Proof points for outreach

Claims, made for one purpose: introducing the company to a media company.

## C1. The founder has explained this work to a room

- Evidence: Casey gave a 20 minute talk at Riverbend Makers Night on
  2026-08-04, to about 60 people.[^talks]
- Argument: a talk given in public, on a named night, is something a
  stranger can check, so it shows the work has been explained to people
  outside the company.
- Limits: one talk shows it has been done once, not that it is regular,
  so the wording is "has spoken", never "speaks often".
- Serves: Dana's ask for something we may point to when we introduce
  ourselves.[^ask]

## C2. A talk is never offered as client work

- Evidence: the founder's boundary rules out client delivery.[^boundary]
- Argument: a talk is the founder explaining an idea, and delivery is
  the founder doing a client's work. The boundary allows the first and
  rules out the second, so a talk may open a conversation and is never
  described as an engagement.
- Serves: the boundary every outreach note has to satisfy.[^boundary]

[^ask]: Dana's question, 2026-08-06
[^talks]: Founder's talks, as of 2026-08-04
[^boundary]: Founder day-job boundary
```

## The grammar

**The claim heading.** A heading of level 2 to 6 that opens with an id,
then a stop or a colon, then the claim:

```
## C1. The founder has explained this work to a room
### H4: Research and recommendations only
```

- The id is one to six letters, then a number, with an optional small
  letter after it: `C1`, `H4`, `REQ3`, `B4a`. Pick a letter that means
  something in the file (a group, the client, the topic).
- The claim is one sentence a reader could quote. No trailing stop is
  needed. Keep it short enough to read as a heading.
- A heading with no id is an ordinary heading. Use those to group claims
  (`## A. What we have done`) and put the claims one level below (`### A1.`).
  A heading that opens with an id and has no labelled line under it is
  read as a claim only when its letters match the file's claims (`C5`
  beside `C1` to `C4` is a claim not written yet, and is reported as
  incomplete). Another such heading (`## Q3: Pipeline` in a file of `C`
  claims) is an ordinary heading. Still, name group headings without a
  number where you can.
- A section ends at the next heading of any level.

**The lines under it.** Four labels are read by the engine: `Evidence`,
`Argument`, `Limits`, `Serves`. Write each capitalized, at the left
margin, with a colon: as a list item (`- Evidence: ...`, the usual form)
or a plain line (`Evidence: ...`). A bold or italic label also works
(`**Evidence.** ...`, `**Evidence:** ...`). The engine is strict about
this on purpose: a wrapped line of prose that happens to begin
"limits. Three deals..." must never be taken for a label. A label owns
everything after it up to the next labelled line or top-level list item:
wrapped lines, nested bullets, a second paragraph. A label may appear
more than once; the lines join.

| Label | Holds | Footnotes |
|---|---|---|
| `Evidence:` | What the sources say, in a few words, nothing more. | Required: at least one, to a source that is not the ask. |
| `Argument:` | Why that evidence lets us say the claim. | Only if it leans on another source. It counts as support. |
| `Limits:` | Where the claim stops: the date it is true as of, the scope, the count, the wording to use and to avoid. | To the record that sets the limit. Never counts as support. |
| `Serves:` | Which part of the ask, or which rule, the claim answers. | To the ask or the rule. Never counts as support. |

`Limits:` is the only optional one. Leave it out when the claim has no
edge worth naming, and never write "none".

**Other lines.** A section may hold other lines the engine does not
read, for what the brain needs to keep with the claim. Write each as its
own list item (or with a bold label, `**Sign-off:** ...`), so it starts a
part of its own; a plain unlabelled line runs on from the label above
it. A rule (`---`) between sections is ignored, and a footnote inside
code or inside an HTML comment is not a citation. The common one:

```
- Confirmed: yes, Casey, 2026-08-06 (for outreach, not for the proposal)
```

`Confirmed:` records a person's own yes to the claim, in their words and
with their date. It covers the claim's sentence and nothing you added
later. Only the heading, the Evidence and the Argument support a claim: a
footnote on `Limits:`, on `Serves:` or on any other line is cited and
does not count toward its tier.

**Outside the sections.** An opening paragraph, group headings, a section
on how to use the file, a list of things that cannot be claimed yet: all
fine, and all read the way any other file is read.

## What the engine makes of it

- **One section is one claim.** `node <this skill>/scripts/report.mjs
  <path>` (`okf claims report`, the same as `okf lineage --claims`)
  prints each claim by its id with its tier, argument, limits, what it
  serves and who used it.
- **The tier** comes from the footnotes on the heading, the Evidence and
  the Argument, and from nothing else. Weakest wins: `stated` (a person said it), `sourced` (a
  record says it), `inferred` (worked out from named premises),
  `unknown` (nothing to stand on).
- **A claims file with no written claim** (an id heading with an
  `Evidence:` line and at least one more of the labels under it) is read
  the older way, sentence by sentence. So is every file that is not
  `type: claims`. One stray "Limits:" at the start of a line in an old
  file does not make it a claim.

## Naming claims from an output

An output that cites the claims file says which claims it took, on that
source entry:

```yaml
sources:
  - { id: claims, resource: /crm/proof-points.md, x-animamesh-role: evidence, x-animamesh-claims: [C1, C2] }
```

`okf lineage <output>` then shows `[claims C1, C2]` on the edge, and
`okf lineage --claims <claims file>` shows `used by:` under each claim. A
claim nobody uses is still true: true is not the same as used.

A source entry that cites the request can also say which of its points a
person left out on purpose, by name and with a reason
(`x-animamesh-left-out`, `request.md`).

## What is checked

Warnings in `validate` and the edit hook:

- `animamesh/claim-incomplete`: a claim with no Evidence line, an
  Evidence line with no footnote, no Argument line, or no Serves line; or
  an id used twice.
- `animamesh/claim-not-found`: `x-animamesh-claims` names an id the
  claims file does not have.
- `animamesh/intent-only-claim` (from before): a claim whose only
  evidence is the ask.

`okf claims check <path>` (exit 1 on a failure):

| Rule | Says |
|---|---|
| K1 | It is a claims file with one section per claim, and no claim is left as a row of a claims table (a table with an Id, Ref, No or # column and a Claim column). |
| K2 | Every claim has footnoted evidence (not only the ask), an argument and what it serves; ids are unique. |
| K3 | Every footnote names a source of this file. |
| K4 | No source was dropped or changed since the version before. (One that had no id may gain one.) |
| K5 | Every footnote cited before is still cited, by the claim that cited it, and no claim reads weaker than it did. |
| K6 | Every claim id from before is still a claim. A claim that had a bare number keeps it: claim 3 becomes `H3`. |
| K7 | Every claim says what it said before, word for word: a section, a row of a claims table, or the bold lead of a list item. A list is converted whole. When the old claims were prose or a plain list, the check cannot tell them apart: it skips this rule and says so. |
| K8 | Every date, number and code from before is still there, at least as often. List ordinals, a numbered heading's number and a row-number column (headed # or No) are layout and are not counted. |
| K9 | The rest of the frontmatter (markings, dates, grants, lifecycle) is as it was. `generated` is never removed or moved backward, and no `verified` event from before counts over rewritten text. |
| K10 | Every claim id a live output names (`x-animamesh-claims`) is a claim in this file. |

K4 to K9 compare with the version before: HEAD in a git brain, or the
copy you pass with `--baseline`. For a new file they are skipped. With
`--shape` only K1 to K3 and K10 run: use it after changing a claim on purpose,
where a corrected number is not a loss (`maintaining.md`).
