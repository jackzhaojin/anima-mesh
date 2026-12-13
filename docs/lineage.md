# Lineage: how a brain shows its work

![One sentence of a drafted client note, traced back to the one claim that says it, and from the claim to the two sources of truth under it](lineage-map.png)

*The last frame of [the animation](#a-worked-chain): one sentence of a
drafted client note, traced back through the claim that says it to the two
sources of truth under it, after one of them was rewritten and re-read.*

An agent writes most of a brain, and some of what it writes leaves: a note
to a client, a proposal, a filing, a decision someone acts on. For every
sentence that leaves, a reader should be able to ask *where did this come
from?* and get an answer they can check, one step at a time. That is what
lineage is for. The rules are in
[okf-v0.3.md](okf-v0.3.md#lineage-medium-and-opinionated); this page is
the why, the shape that works, and one worked chain.

## Three buckets: sources of truth, claims, output

Work that leaves a brain goes best in three separate layers, each one
built only from the layer below it.

| Bucket | What it holds | What a reviewer asks |
|---|---|---|
| **Sources of truth** | Facts and documents, on both sides: what we are and have done (and will not do), and what the other side has, wants and requires. Dated, checked, stable. Most are not used in any one piece of work. | Is this true, and who checked it? |
| **Claims** | What this piece of work will say, picked from both sides. Each claim is true on its own and names the sources it rests on. | Does each claim follow from its sources? |
| **Output** | The thing that leaves: the note, the proposal, the filing. Written only from the claims. | Does it say anything the claims do not? |

Why three, and not "the agent wrote it from the brain":

- **Each step can be reviewed on its own.** Checking a finished document
  against a whole brain is too much to do well. Checking an output against
  four claims, then each claim against two sources, is not. When an agent
  does the work, this is how a person stays the reviewer.
- **The next piece of work starts from claims, not from scratch.** Claims
  that were checked for one output are reused by the next; nothing is
  reverse engineered out of an old document.
- **A change below shows up above.** When a source of truth is rewritten,
  the claims built on it are flagged, and someone re-reads them before the
  next output uses them.

## How a brain records it

OKF v0.3 says a `sources` entry that points at another concept is already
a derivation edge. AnimaMesh types the edge with `x-animamesh-role`, so
the three buckets need no new field:

| Edge | Role |
|---|---|
| output -> its claims | `evidence` |
| output or claims -> the ask for this piece of work | `intent` |
| claims -> facts about either side | `evidence` |
| claims -> what the other side requires (a brief, a posting's criteria, what they asked for on a call) | `guidance` |
| claims or output -> house rules and boundaries | `guidance` |
| output -> the draft it replaced | `prior` (the draft is `status: deprecated` with `superseded_by`) |

Give the claims layer a type of its own (the sample brain uses
`type: claims`), so it reads as claims, not as more facts. Then:

- **Edges point backward.** The output lists its claims; the claims list
  their sources. Nothing upstream is ever edited because something was
  built on it.
- **A snapshot per edge** (`last_modified`, the source's `generated.at`
  when you read it) lets `okf lineage` flag the edge "upstream changed"
  when the source is rewritten later. Re-reading the source and finding the
  claim still holds means moving the snapshot only.
- **A check covers the text it checked.** OKF v0.3 counts a `verified`
  event only when it is at or after `generated.at`, so a rewritten source
  of truth drops to unverified until someone checks the new text. Trust
  and lineage are separate signals that point at the same place.

## A worked chain

The [sample brain](sample-brain/README.md) carries one. Casey's consultancy
has sent Harborlight an audit outline; before following up, the mesh
writes the claims, then a draft note written only from them:

```yaml
# crm/engagements/2026-harborlight-content-audit/2026-07-30-follow-up-draft.md (the output)
type: crm-outreach
stage: drafted
sources:
  - { id: ask, resource: "founder direction in chat, 2026-07-28", author: human:casey, x-animamesh-role: intent }
  - { id: claims, resource: 2026-07-29-audit-claims.md, x-animamesh-role: evidence, last_modified: 2026-07-29T09:30:00-04:00 }
  - { id: rules, resource: /crm/taxonomy.md, x-animamesh-role: guidance }
```

```yaml
# crm/engagements/2026-harborlight-content-audit/2026-07-29-audit-claims.md (the claims)
type: claims
sources:
  - { id: ask, resource: "founder direction in chat, 2026-07-28", author: human:casey, x-animamesh-role: intent }
  - { id: org, resource: /crm/orgs/harborlight-media.md, x-animamesh-role: evidence }
  - { id: engagement, resource: ../2026-harborlight-content-audit.md, x-animamesh-role: evidence }
  - { id: outline, resource: 2026-07-17-audit-outline-sent.md, x-animamesh-role: evidence, last_modified: 2026-07-17T16:40:00-04:00 }
  - { id: call, resource: "call with Sam Tran, 2026-06-28", author: human:casey, x-animamesh-role: guidance }
  - { id: boundary, resource: /facts/founder-boundary.md, x-animamesh-role: guidance }
```

One sentence of the note, "we look at every vertical, the new one
included", is claim 1, which rests on the Harborlight org record and the
engagement's research note. Read the whole chain:

```text
$ anima-mesh okf lineage crm/engagements/2026-harborlight-content-audit/2026-07-30-follow-up-draft.md --instance docs/sample-brain --depth 2
crm/engagements/2026-harborlight-content-audit/2026-07-30-follow-up-draft.md - Harborlight follow-up - draft
  <- intent: founder direction in chat, 2026-07-28  [described, not a path]
  <- evidence: crm/engagements/2026-harborlight-content-audit/2026-07-29-audit-claims.md
     <- intent: founder direction in chat, 2026-07-28  [described, not a path]
     <- evidence: crm/orgs/harborlight-media.md
     <- evidence: crm/engagements/2026-harborlight-content-audit.md
     <- evidence: crm/engagements/2026-harborlight-content-audit/2026-07-17-audit-outline-sent.md
     <- guidance: call with Sam Tran, 2026-06-28  [described, not a path]
     <- guidance: facts/founder-boundary.md
  <- guidance: crm/taxonomy.md
```

Now suppose Casey rewrites the Harborlight org record after the claims
were made. The flag lands on the one edge whose source moved, not on the
whole tree:

```text
     <- evidence: crm/orgs/harborlight-media.md  [upstream changed since]
```

Someone re-reads the record. If claim 1 still holds, they move that edge's
`last_modified` to the record's new `generated.at` and the flag clears; if
it does not, they rewrite the claim, and the output that cites it is next.

The same chain, traced and then changed, in 22 seconds:

![The trace from the note's sentence to claim 1 and its two sources; the org record is rewritten, only its edge turns to "upstream changed", and a re-read clears it](lineage-trace.gif)

## Dated facts (v3.2)

A source of truth carries the date it was true or observed: its house key
`date` is its **as-of** (`generated.at` stays the time it was recorded).
Which concepts count:

- a concept with no `memory-layer` whose `type` is in the brain's
  `okf.sourceOfTruthTypes` (default `fact`, `reference`, `event`,
  `decision`);
- any concept another concept cites as `evidence`, whatever its layer.

A working or episodic note is never a source of truth by its type alone:
the [memory layout](memory-layout.md) types every supporting note
`reference`, and those notes are what a dream compacts.

When a fact changes, edit it in place and keep what it was:

```yaml
# facts/rate-card.md
type: fact
date: 2026-12-01                     # the current as-of
x-animamesh-history:
  - { as_of: 2026-10-01, was: "Rate 140 per hour" }
```

An edge that cites a dated fact records the as-of it relied on, next to
the `last_modified` snapshot:

```yaml
sources:
  - { id: rate, resource: /facts/rate-card.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01 }
```

`okf lineage` then flags that edge "fact changed since cited", and names
the value it relied on from the history:

```text
  <- evidence: facts/rate-card.md  [fact changed since cited: as of 2026-10-01, now 2026-12-01; was "Rate 140 per hour"]
```

A `prior` edge cites an older value on purpose and never flags; an edge
without an as-of never flags "fact changed" ("upstream changed" still
applies). An external citation records when it was read:
`x-animamesh-read-at: 2026-12-01`.

## After a dream

A dream folds working notes into one page and
retires them: `status: deprecated` with `superseded_by` (or
`x-animamesh-superseded-by`, a list, for a split). Nothing is deleted, and
lineage follows the successor instead of going quiet:

```text
  <- evidence: notes/pricing-call.md  [absorbed into topics/pricing.md]
     => topics/pricing.md
        <- prior: notes/pricing-call.md
        <- evidence: facts/rate-card.md
```

- **Absorbed into** is a label, never a flag. A dream page is newer than
  every note it absorbed, so comparing dates with it would flag every
  dependent of an older note right after each dream; lineage never does.
- **Upstream changed via** is the one flag such an edge raises: when the
  successor's own edges flag. Change the rate card, and the page's edge to
  it flags, and so does every concept that cited a note the page absorbed.
- **Quiet:** `prior` edges, every edge of a concept that is deprecated or
  `immutable: true`, and an edge into a retired note (deprecated, no live
  successor).
- **Agents read the page, not the notes.** A `reads:` path that names an
  absorbed note shows its successor instead ("absorbed into ...; showing
  ..."); a folder read drops absorbed notes before its 20-file cap and adds
  their successor; the trust section counts them in one line. So a dream
  really shrinks what agents read. Drafts and explicit read-requests are
  read as written.

## The whole brain at once

`okf lineage --flagged` lists every flagged edge in the bundle, then
everything built on a flagged concept, with the way back to the flag:

```text
$ anima-mesh okf lineage --flagged --instance <brain>
offers/2026-12-harborlight-quote.md
  <- evidence: facts/rate-card.md  [fact changed since cited: as of 2026-10-01, now 2026-12-01; was "Rate 140 per hour"]

built on flagged concepts:
  offers/2026-12-harborlight-letter.md <- offers/2026-12-harborlight-quote.md

1 flagged edge(s) in 1 concept(s); 1 built on them; 0 edge(s) into absorbed or replaced concepts; 0 external evidence citation(s) with no read date; 0 inferred date(s) to confirm
```

- `--strict` exits 1 when anything is flagged (for one concept: its own
  edges; the ripple never counts), so a script can stop before something
  leaves the brain.
- `--json` prints the same with `schema: "anima-mesh/lineage@1"`. Each
  edge has `id`, `resource`, `title`, `role`, `target`, `asOf`, `readAt`,
  `lastModified`, `upstreamChanged`, `factChanged` (`citedAsOf`,
  `currentAsOf`, `was`), `absorbedInto`, `retired` and `via`; in a tree,
  `node`, `successors` and `cycle`. The bundle report has `flagged`,
  `builtOn` (`path`, `through`) and `counts`.

## Why the brains moved to OKF v0.3 for this

- **Edges you can follow.** In v0.3 a path in `sources` resolves from its
  own file's folder (`/area/x.md` from the bundle root), and anything
  outside the bundle is a URL, a store scheme or words. Under v0.2 the same
  value could name two different files.
- **Replacements are data.** `superseded_by` names a draft's replacement,
  where v0.2 left it to prose.
- **Trust that matches the text.** A check counts only for the text it
  checked, which is what makes a flag below worth acting on above.
- **Room for opinion.** v0.3 leaves edge types to extension keys, which is
  where `x-animamesh-role` lives. Medium is the point: four role words and
  one optional timestamp per edge, not per-claim graphs or content hashes.

Upgrading a brain: [upgrading-to-okf-v0.3.md](upgrading-to-okf-v0.3.md).

## Adopting it

- Start with what leaves the brain or commits its principal. Old records
  gain roles when they are next edited for content; roles are never
  back-filled. Dates are: the opt-in `okf migrate --to 3.2` gives each
  undated source of truth a `date` from its file name or `generated.at`
  (marked `x-animamesh-date-inferred: true` until a person confirms it),
  adds `x-animamesh-as-of` to edges into dated concepts, and sets the
  marker that turns the v3.2 rules on. It lists what only a person can
  date, and holds the marker until that is done.
- Write the claims before the output, and let the output cite only claims
  (plus its ask, its rules and its draft). A sentence with no claim under
  it is the reviewer's first question.
- Keep the sources of truth wide and the claims narrow: many facts on file,
  the few that this piece of work needs picked out and cited.
- Run `okf lineage` on anything before it leaves, and re-read every edge
  marked "upstream changed".
