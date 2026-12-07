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
  gain roles when they are next edited for content; nothing is back-filled.
- Write the claims before the output, and let the output cite only claims
  (plus its ask, its rules and its draft). A sentence with no claim under
  it is the reviewer's first question.
- Keep the sources of truth wide and the claims narrow: many facts on file,
  the few that this piece of work needs picked out and cited.
- Run `okf lineage` on anything before it leaves, and re-read every edge
  marked "upstream changed".
