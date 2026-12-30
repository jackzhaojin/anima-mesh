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

**In pictures:** [lineage-explained.html](lineage-explained.html) is the
whole of v3.2 on one page, with five chains from the sample brains to
click through: the three layers, where the shape comes from, how strong
a claim is, links between brains, whose AI did what, and what is not
finished. It is one self-contained file with nothing fetched from the
network. GitHub shows its source, so open it in a browser:
`open docs/lineage-explained.html`.

## Three buckets: sources of truth, claims, output

Work that leaves a brain goes best in three separate layers, each one
built only from the layer below it.

| Bucket | What it holds | What a reviewer asks |
|---|---|---|
| **Sources of truth** | Facts and documents, on both sides: what we are and have done (and will not do), and what the other side has, wants and requires. Dated, checked, stable. Most are not used in any one piece of work. | Is this true, and who checked it? |
| **Claims** | What this piece of work will say, picked from both sides. Each claim is true on its own and names the sources it rests on. | Does each claim follow from its sources? |
| **Output** | The thing that leaves: the note, the proposal, the filing. Written only from the claims. | Does it say anything the claims do not? |

**Evidence, claims and their arguments.** Read with the
claims-arguments-evidence pattern in mind, the layers have plain jobs:

- **Evidence is reusable.** A source of truth says what is so, with
  nothing about why it matters. It is written for no purpose, so the next
  piece of work, with a different purpose, can stand on the same fact.
- **A claim is made for a purpose**, and a claim needs an **argument**:
  why this evidence supports this statement, and how far it goes. The
  argument is written in the claims file, with the claim. From v3.2.4 a
  claim is its own section: the claim is the heading, and under it are
  its evidence, its argument, its limits and what it serves
  ([below](#a-claim-as-its-own-section-v324)). "A talk given in public is
  something a stranger can check" is an argument; "one talk is not a
  habit" is a limit. An argument that derives something new names what it
  was derived from (the inferred tier, below).
- **An output takes claims.** It argues nothing new.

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

## Where the shape comes from: assurance cases

None of this is new. Safety engineering has worked this way for decades.
Before an aircraft system, a railway signal or a medical device goes into
service, the people who built it write an **assurance case**: one top
claim ("safe to operate, in this setting"), broken into smaller claims,
each tied by a stated argument to evidence someone else can inspect. An
assessor who did not write it reads it one step at a time.

The regulators say it in the same words. The UK's nuclear regulator
expects the trail from claims, through arguments, to evidence
([ONR, NS-TAST-GD-051](https://www.onr.org.uk/media/kc0fgwwk/ns-tast-gd-051.docx),
December 2022). The UK's CAA describes an air traffic safety case as
documents that include claims, arguments and evidence
([CAP 760](https://caa.co.uk/publication/download/13108), 2010). The US FDA
recommends the same three elements for infusion pumps
([guidance](https://www.fda.gov/media/78369/download), December
2014). What that supports, and what it does not, is the first claim in the
[README](../README.md#why-claims-arguments-and-evidence).

Two notations carry most of that work:

- **Claims, Arguments, Evidence (CAE)**, from Adelard: a claim is a
  statement that can be judged true or false, supported by sub-claims,
  arguments or evidence
  ([adelard.com](https://www.adelard.com/asce/cae/)).
- **Goal Structuring Notation (GSN)**, developed at the University of
  York in the 1990s and now a free community standard kept by the
  Safety-Critical Systems Club (Version 3, 2021): goals, strategies and
  solutions, with context, assumptions and justifications
  ([scsc.uk/gsn](https://scsc.uk/gsn)).

Both stand on Stephen Toulmin's model of an argument (1958): a claim, the
grounds for it, the warrant that connects them, and the qualifier that
says how far it goes. ISO/IEC/IEEE 15026-2 sets the least an assurance
case must contain, and says plainly that it fixes the structure of a
case and not the quality of what is in it.

A claims file here is that idea at the size of one email or one filing:

| Assurance cases call it | Here it is |
|---|---|
| Claim (GSN: goal) | The heading of a claim section |
| Argument (GSN: strategy; Toulmin: warrant) | The `Argument:` line |
| Evidence (GSN: solution; Toulmin: grounds) | The `Evidence:` line, footnoted to sources of truth |
| Qualifier, assumptions (Toulmin, GSN) | The `Limits:` line |
| Context, and the top goal the case exists for | The ask (`intent`), the rules (`guidance`), and each claim's `Serves:` line |
| The assessor who did not write the case | The review: a second agent, then the people who sign |
| A standard that fixes structure, not quality | `okf claims check`, which counts and compares and says it does not judge an argument |

What is different, and why this is not a safety case tool:

- **Small and frequent.** An assurance case is written once for one
  system and kept for years. A claims file is written for one note, one
  proposal, one return, many times a month, mostly by agents.
- **The evidence is shared and it moves.** Facts live once, dated, with
  their history, and many claims files stand on the same ones. When a
  fact changes, the claims that cited its old value are flagged, and so
  are the outputs built on them. Keeping a case current is the usual
  hard part; here it is the default.
- **The output is separate.** An assurance case is the deliverable. Here
  the note or the filing is written from the claims and names the ones it
  took, so one set of claims serves several outputs.
- **Several people, and their agents.** Each fact names who put it in,
  each claim reads as stated or sourced, each person signs for the claims
  that rest on their own facts, and `okf credit` says whose agent did
  what.
- **Text, not diagrams.** Markdown an agent writes and a person reads. It
  borrows the idea and makes no claim to conform to CAE, GSN or 15026.

The tradition also knows its own failure: a case written toward a
conclusion already assumed, paperwork that reassures and proves nothing.
Three rules here are aimed at that. An ask is never evidence. When the
evidence shows less than the claim says, the claim is narrowed and the
argument is never stretched. And the reviewer is someone who did not
write the file.

### When it is worth it: producing, not logging

A claims file and its arguments are for **producing** something: a
proposal, a return, an application, a filing, a price, any work somebody
will act on, sign or ask about later. Most of what a brain holds is not
that. It is a call, a decision, a number that moved, what happened today.
Log it as evidence and stop there.

| What you are doing | What to write |
|---|---|
| **Logging**: something happened, was decided or changed | One note: what is so, its `date`, and where it came from (`sources`). No claims, no arguments |
| **Updating memory**: a fact has a new value | The same note, edited in place, with the old value in its history |
| **Sharing memory** between people or teams | The same notes, and who may see them (`share:`). A shared brain is useful on its own |
| **Producing** something that leaves the brain or commits somebody | A claims file under it, and the output written from the claims |

What decides it is the work and not how many people are in the brain. A
household can share a brain for years and write one claims file a year, for
the tax return. One person alone writes one for an application.

**Logging is not the lesser half.** The evidence is what every later claim
stands on, and it is better for having been written with no purpose in
mind. In the samples, Casey's own brain logs
[a talk](sample-brain-person/bundle/professional/2026/2026-08-04-riverbend-makers-night.md):
what happened, when, and who says so. Nobody argued anything from it. Two
days after the talk Dana asked what the company may say about itself, and
that is when [a claims file](sample-brain/bundle/crm/proof-points.md) was
written. Its first claim rests on that talk, through
[the copy Casey gave the company](sample-brain/bundle/facts/founder-talks.md).

**The engine asks for no more than that.** No rule asks a note for a claims
file. With every v3.2 rule on, `validate` wants a fact or an event to carry
its date, and where a note has footnotes it checks that they name the
note's sources. Eight ways of logging something pass it with no warning,
and `test/okf-claims-sections.test.ts` keeps it so.

Even when something does leave, use judgment. A quick note to a friend does
not need a claims file. A number two people will sign does. The rigor pays
where being wrong is expensive, or where nobody could otherwise say where a
figure came from.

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
  - { id: claims, resource: 2026-07-29-audit-claims.md, x-animamesh-role: evidence, x-animamesh-claims: [H1, H2, H3, H4], last_modified: 2026-07-29T09:30:00-04:00 }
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
included", is claim H1, which rests on the Harborlight org record and the
engagement's research note. The note names the four claims it took
(`x-animamesh-claims`, v3.2.4), so the edge shows them. Read the whole
chain:

```text
$ anima-mesh okf lineage crm/engagements/2026-harborlight-content-audit/2026-07-30-follow-up-draft.md --instance docs/sample-brain --depth 2
crm/engagements/2026-harborlight-content-audit/2026-07-30-follow-up-draft.md - Harborlight follow-up - draft
  <- intent: founder direction in chat, 2026-07-28  [described, not a path]
  <- evidence: crm/engagements/2026-harborlight-content-audit/2026-07-29-audit-claims.md  [claims H1, H2, H3, H4]
     <- intent: founder direction in chat, 2026-07-28  [described, not a path]
     <- evidence: crm/orgs/harborlight-media.md
     <- evidence: crm/engagements/2026-harborlight-content-audit.md
     <- evidence: crm/engagements/2026-harborlight-content-audit/2026-07-17-audit-outline-sent.md
     <- guidance: call with Sam Tran, 2026-06-28  [described, not a path]
     <- guidance: facts/founder-boundary.md
     <- evidence: facts/advisory-day-rate.md  [upstream changed since; fact changed since cited: as of 2026-07-01, now 2026-08-15; was "The advisory day rate is 1,200."]
  <- guidance: crm/taxonomy.md
```

Now suppose Casey rewrites the Harborlight org record after the claims
were made. The flag lands on the one edge whose source moved, not on the
whole tree:

```text
     <- evidence: crm/orgs/harborlight-media.md  [upstream changed since]
```

Someone re-reads the record. If claim H1 still holds, they move that edge's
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
  The edge is still compared with the absorbed note itself, which retiring
  froze: a flag it had before the dream stays, and none is added.
- **Upstream changed via** is the flag such an edge gets from the page:
  when the successor's own edges flag. Change the rate card, and the page's
  edge to it flags, and so does every concept that cited a note the page
  absorbed.
- **Quiet:** `prior` edges, every edge of a concept that is deprecated or
  `immutable: true`, and an edge into a retired note (deprecated, no live
  successor).
- **Agents read the page, not the notes.** A `reads:` path that names an
  absorbed note shows its successor instead ("absorbed into ...; showing
  ..."); a folder read drops absorbed notes before its 20-file cap and adds
  their successor; the trust section counts them in one line. So a dream
  really shrinks what agents read. Drafts and explicit read-requests are
  read as written; a read-request for a retired note gets a first line
  naming its successors as bundle paths, so the next request can name
  the page.

## Across brains (v3.2.3)

A brain rarely stands alone: a person's brain rests on facts their company
owns ([layered-brains.md](layered-brains.md)). A source written
`brain://<id>/<path>` is a derivation edge into a linked brain, and
`okf lineage` follows it.

### Which way a source may point

**A brain's lineage may rest only on what every reader of that brain can
open.** A shared drive does not depend on files in one person's own
drive, and a shared brain does not depend on one member's own brain.

| This brain | May cite across a link | Never cites |
|---|---|---|
| a person's brain (one reader, who holds its links) | any brain it is linked to | |
| a shared brain: org, team, group | the brain it is a member of, the brain that contains it | a member's own brain, a brain it contains, a peer |

So links go up and copies come down. A person's brain points at the
company ("I rest on this", "I gave this"). What the company needs from a
person, the person **contributes**: the facts are written down in the
company brain, with the contributor as `author`, and with evidence
everyone there can open. `validate` and the edit hook warn
(`animamesh/source-not-open`) when a shared brain cites a brain its readers
cannot be assumed to open, and an agent that reads such a brain is told
the same in its prompt: context only, never a source.

Evidence every reader of a shared brain can open:

- a concept in the same brain;
- a public URL;
- a file in a document store **the members share**. A store that belongs
  to one member is that member's own space, whatever it is called: cite
  it from a shared brain only when the others can open it;
- a member's own statement, `author: human:<member>`. The member is
  accountable for it, and nobody needs their brain to read it.

The [sample pair](sample-brain-person/README.md) shows both halves. The
company keeps the founder's talk as its own fact, contributed and written
down by a second member, with the public page beside it:

```yaml
# facts/founder-talks.md, in the company brain
generated: { by: human:dana, at: "2026-08-06T10:00:00-04:00" }
sources:
  - { id: casey, resource: "Casey's account of the talk, given to Dana on 2026-08-06 from Casey's own records", author: human:casey, x-animamesh-role: evidence, x-animamesh-read-at: 2026-08-06 }
  - { id: page, resource: "https://riverbendmakers.example/nights/2026-08", x-animamesh-role: evidence, x-animamesh-read-at: 2026-08-06 }
```

Delete the founder's brain and the company's lineage reads exactly the
same (the suite tests this).

### Following a link upward

The founder's own brain rests on a company fact, and says so:

```yaml
# finance/2026-income-plan.md, in Casey's own brain
sources:
  - { id: rate, resource: brain://copperline/facts/advisory-day-rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-07-01, last_modified: "2026-06-30T17:00:00-04:00" }
```

```text
$ anima-mesh okf lineage finance/2026-income-plan.md --instance docs/sample-brain-person
finance/2026-income-plan.md - 2026 income plan
  <- evidence: brain://copperline/facts/advisory-day-rate.md  [upstream changed since; fact changed since cited: as of 2026-07-01, now 2026-08-15; was "The advisory day rate is 1,200."; shared by copperline]
     <- source: Casey's rate review, 2026-08-15  [described, not a path]
  <- evidence: Casey's planning note, 2026-07-01  [described, not a path]
```

The company raised its rate; the plan in Casey's own brain, built on the
old one, is flagged with the value it relied on.

- **Only what is shared is read.** Lineage asks the linked brain what an
  agent's run asks it: what do you give this brain? The exporter's `share:`
  grants and `markings:` decide, the link must be declared on both sides,
  and the other brain's bundle is never opened directly. An edge to a
  concept that is not shared reads "not shared with this brain (or does
  not exist)", one answer for both cases, and never flags.
- **The same flags as a local edge.** "Upstream changed since" compares
  the edge's `last_modified` snapshot (without one, the citing concept's
  own `generated.at`) with the shared concept's `generated.at`. "Fact
  changed since cited" compares `x-animamesh-as-of` with its `date` and
  names the old value from its history. An edge with no as-of and no
  snapshot, in a concept that records no `generated.at` of its own, is
  followed and can never flag; `--flagged` counts those.
- **The tree continues on the other side**, through shared concepts only.
  A shared concept's own sources that were not shared end there. A
  reference back to this brain (`brain://<this brain>/...`) comes home.
- **After a dream over there**, an edge to a shared note that was absorbed
  follows its page when the page is shared too ("absorbed into
  brain://..."), and flags "upstream changed via" it. When the page is not
  shared the edge says so: "replaced there, and the replacement is not
  shared with this brain". It is quiet, and never reads "retired".
- **Built on it, across the link.** `okf lineage <path>` also lists the
  concepts linked brains share that cite the path, as
  `-> brain://<id>/<path> (as evidence)`: a company sees which of a
  member's shared records rest on its facts, a parent sees a team's. It
  is a floor, not the whole answer: a concept the other brain keeps to
  itself never shows. In the sample pair the company cannot see that
  Casey's income plan, marked `finance`, rests on its day rate.
- **A link that cannot be read** (declared on one side only, no checkout,
  no token) is named on the edge with the reason, and nothing flags. The
  reason is one of a few fixed sentences: the text of a failed read is
  never passed through, because it can name a path or an id the other
  brain did not share. An invalid link map in this brain reads no link at
  all, and a broken checkout next door never breaks a trace of this brain.
  `--no-links` reads this bundle only, as v3.2.2 did.
- **Inherited law is followed too.** A child brain's materialized parent
  constitution cites `brain://<parent>/constitution.md`; law crosses a
  containment link as a constitution, and lineage reads it from there.
- **`--flagged`** lists cross-brain flags with the rest, then the edges
  that ended at the border. Those are information: `--strict` ignores
  them.

To record such an edge, write the as-of you relied on
(`x-animamesh-as-of`: the shared concept's `date` when you read it) and
the snapshot (`last_modified`: its `generated.at`). `okf migrate --to 3.2`
does not add them across a link; it reads one bundle. When a flag appears,
re-read the shared concept: if yours still holds, move the as-of and the
snapshot; if not, rewrite it.

The link's own transports are used, through the same read an agent's run
makes: a sibling checkout (`localPath`) on a laptop, or the linked repo
with that link's read token. Nothing is stored; the shared views are held
for the length of one command.

Not across a link yet: claim tiers read a `brain://` source as a record
(sourced), `okf credit` stays inside one bundle, and `okf dream check`
compares flags inside one bundle.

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
  `builtOn` (`path`, `through`) and `counts`. v3.2.3 adds, only when
  linked brains were read: `linked` on a `brain://` edge (`brain`, `path`,
  `state`: `shared`, `home`, `not-shared`, `unread` or `missing`, with a
  `reason` when unread), `replacementNotShared` on an edge whose target
  was replaced out of sight, `brain` on a tree node that lives in a linked
  brain, `builtOnItInLinkedBrains` beside `builtOnIt`, and on the bundle
  report `unfollowed` and `counts.crossBrain` (`followed`, `unfollowed`,
  `undated`).

## Claims, tiers and credit (v3.2)

A claim is a footnoted sentence: `[^id]`, where the id is one of the
file's own `sources[].id`. Claims usually live inside the output; a
separate `type: claims` file is for claims several outputs reuse, and
there (v3.2.4) each claim is its own section with its argument
([below](#a-claim-as-its-own-section-v324)). One file, one lineage: a
file's `sources` is its whole lineage, and its claims cite into it.

**The checks** are warnings, never errors, and look only at claims files,
outward outputs (the types listed in the brain's `okf.outwardTypes`) and
files that already use footnotes. Older prose with sources and no
footnotes is never flagged, and neither is a frozen or retired file.

| Rule | Warns when |
|---|---|
| `okf/footnote-source` (v3.1, unchanged) | a footnote names no source id, in a file that has some |
| `animamesh/footnote-no-sources` | a file has footnotes but declares no source ids |
| `animamesh/uncited-source` | an `evidence`, `prior` or untyped source is cited by no footnote (`intent` and `guidance` are exempt) |
| `animamesh/split-candidate` | a dream page, outward output or claims file has claims in two or more groups that share no lineage |
| `animamesh/unsourced-output` | an outward output has no `sources`, or no footnotes |
| `animamesh/intent-only-claim` | a claim cites only `intent` sources: an ask is not support |
| `animamesh/claim-incomplete` (v3.2.4) | a claim section has no footnoted evidence, no Argument line or no Serves line, or an id is used twice |
| `animamesh/claim-not-found` (v3.2.4) | a source entry's `x-animamesh-claims` names an id its claims file does not have |

For an uncited source, footnote the sentence it supports, or give it
`x-animamesh-role: guidance` if it only shaped the file. Never drop a
source to quiet the warning: that loses lineage. The split check counts
only groups that hold an original (an `evidence` or untyped source): a
dream page whose absorbed notes cite nothing in common is still one topic.
Records are left out of it, because a fact file that lists several facts
with a document each is one topic with disjoint sources.

**Tiers** are derived, never stored, the same way trust tiers are:

| Tier | The claim cites |
|---|---|
| stated | a source with `author: human:<id>`: a person said it |
| sourced | a record or a concept, or an external document |
| inferred | a descriptor that names its premises: `{ id: length, resource: "inferred from slot and run sheet", x-animamesh-premises: [slot, run-sheet] }` |
| unknown | only `intent` sources, or nothing that resolves |

The weakest tier wins, through the graph: a claim that cites a concept
whose own claims are inferred reads as inferred. A person who checks an
inference adds `x-animamesh-confirmed: { by: human:<id>, at }` to that
source entry; the origin stays inferred, and the report shows who
confirmed it.

```text
$ anima-mesh okf lineage --claims out/2026-12-02-note.md --instance <brain>
out/2026-12-02-note.md: 3 claim(s)
  1. Bo wants the long version.
     stated <- [^call] evidence: call with Bo Lin, 2026-11-28 (stated)
  2. We charge 150 an hour.
     sourced <- [^rate] evidence: ../facts/rate.md (sourced)
  3. The talk runs 18 minutes.
     inferred (confirmed by human:ada) <- [^len] source: inferred from slot and run sheet (inferred)

weakest: inferred (1 sourced, 1 stated, 1 inferred, 0 unknown). Tiers are advisory: `author` is typed text.
```

### A claim as its own section (v3.2.4)

A footnoted sentence says what a claim rests on. It does not say why
that evidence supports it, how far it goes, or which part of the ask it
answers, and a reader of the claims report could not tell a claim from
the sentences arguing it. So in a claims file each claim is a section:

```markdown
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
```

- **The heading is the claim**, after an id that never changes (letters,
  then a number: `C1`, `H4`). Outputs cite the id.
- **Evidence** is what the sources say, footnoted. Required, and it sets
  the tier, with any source the argument leans on.
- **Argument** is the step from that evidence to the claim. It adds no
  fact.
- **Limits** is where the claim stops: a date, a count, a scope, the
  wording to use and to avoid. The one optional line. A footnote there
  names the record that sets the limit, and is not support.
- **Serves** is which part of the ask, or which rule, the claim answers.
  A footnote there names the ask and never counts as support, so it does
  not trip `intent-only-claim`.

The labels are written capitalized, at the left margin, with a colon
(`- Evidence: ...`). The engine is strict about that on purpose: one
such line under an id heading is what makes a file a sectioned claims
file, and a wrapped line of older prose that happens to begin "limits."
must never be taken for one.

The engine reads a section as ONE claim, and only in a `type: claims`
file with at least one written claim: an id heading with an `Evidence:`
line and one more of the labels under it. Every other file, and a claims
file in the older shape (even one whose ordinary headings look like ids,
`## Q3: Pipeline`, or with a stray line that begins "Limits:"), reads
exactly as before. That was checked by generating 60,000 ordinary files
at random and comparing the reading with the previous release: no
difference. An output says which claims it
took with `x-animamesh-claims: [C1, C2]` on the source entry that cites
the claims file; the lineage tree shows that on the edge, and the claims
report shows who used each claim:

```text
$ anima-mesh okf lineage --claims crm/proof-points.md --instance docs/sample-brain
crm/proof-points.md - Proof points for outreach - the claims we may make: 2 claim(s)
  C1. The founder has explained this work to a room
     stated <- [^talks] evidence: /facts/founder-talks.md (stated)
     argument: a talk given in public, on a named night, is something a stranger can check, so it shows the work has been explained to people outside the company.
     limits: one talk shows it has been done once, not that it is regular, so the wording is "has spoken", never "speaks often".
     serves: Dana's ask for something we may point to when we introduce ourselves.
     used by: crm/engagements/2026-harborlight-content-audit/2026-08-07-note-for-the-editor-draft.md
  C2. A talk is never offered as client work
     sourced <- [^boundary] guidance: /facts/founder-boundary.md (sourced)
     ...
```

**Who does what.** Writing a claim and its argument is judgment, and so
is deciding whether an argument is a good one. Neither is code. The
engine ships a skill for it (`claims`, installed in every brain by
`export-local`) with four jobs: write a new claims file, convert an
older one (a numbered list, a table, prose), review one, and maintain
one over time (a fact under a claim changes, a changed claim loses its
sign-off, each person signs for the claims that rest on their facts;
its worked example is a joint tax return with two people, three outputs
and one corrected fact). The reviewer
is a second agent that did not write the file: it opens every cited
source, asks eight questions of each claim, and returns `holds`, `fix`,
`narrow` or `cut`. It edits nothing.

Code does the two things code can do, before and after:

```text
$ anima-mesh okf claims plan --instance <brain>
$ anima-mesh okf claims check <bundle path> --instance <brain>
```

`plan` lists the claims files by shape, and the outputs that cite a
sectioned one without naming claims. `check` is the gate before the
commit (exit 1 on a failure). In a git brain it compares with HEAD; a
brain without git passes `--baseline <a copy taken before>`. After a
claim was changed on purpose, `--shape` skips the comparison (K1 to K3
and K10 run): a corrected number is not a loss.

| Rule | Says |
|---|---|
| K1 | It is a claims file with one section per claim, and no claim is left as a row of a claims table. |
| K2 | Every claim has footnoted evidence, an argument and what it serves; ids are unique. |
| K3 | Every footnote names a source of this file. |
| K4 | No source was dropped or changed since the version before. |
| K5 | Every footnote cited before is still cited, by the claim that cited it, and no claim reads weaker than it did. |
| K6 | Every claim id from before is still a claim, and a numbered claim keeps its number. |
| K7 | Every claim says what it said before, word for word. Skipped, and said so, when the old claims were prose the check cannot tell apart. |
| K8 | Every date, number and code from before is still there, at least as often. |
| K9 | The rest of the frontmatter is as it was; `generated` never goes away or backward, and no `verified` event from before counts over rewritten text. |
| K10 | Every claim id a live output names (`x-animamesh-claims`) is a claim in this file. |

A third question is not about the claims at all, but about what they are
for ([below](#did-we-answer-what-was-asked-v33)):

```text
$ anima-mesh okf claims answers <request> <output> --instance <brain>
```

`okf claims report <bundle path>` is the claims report above under the
name the skill uses. K4 to K9 are how a person trusts a conversion they did not watch: an
agent rewrote the file, and what code can count was kept: every source,
footnote, claim it could recognize, date and number. The check counts and
compares; it does not read, and it never says an argument is good. It
says so in its last line, and it says when a rule could not be applied.

A person's confirmation of an old claim covers the claim's sentence. An
argument an agent wrote later is not confirmed by it, and the converted
file says so near the top.

#### Did we answer what was asked? (v3.3)

Claims are written because somebody asked for something: a request for
proposals, a job posting, a form, what a tax preparer wants to see. The
request is the ask; the proposal, the application or the return is the
output. What was asked is how everyone knows which evidence to pick, so the
request goes into the brain like any other record, one line for each
point with the number the request gives it, where every person and every
agent on the work can read it. It is evidence of what was asked. It is
never evidence that an answer is true: that still takes a record of our
own.

Each claim already says which points it answers, on its Serves line.
`okf claims answers` reads the same lines from the other side. For every
point of the request: which claims name it, whether they have anything
under them, and whether the output took one of them.

From a run of the [multiplayer test harness](../test-harness/README.md),
in the middle of its last check (three of the twelve points):

```text
$ anima-mesh okf claims answers pursuits/2026-larkmoor-website/rfp.md pursuits/2026-larkmoor-website/proposal.md
  4.1  OPEN      The site is rebuilt on the platform Larkmoor has chosen, and all of its content is mo...
                 C7 would answer it, and proposal.md does not take it
  4.2  answered  Every address on the present site still works after launch.
                 A1
  4.7  left out  Design, hosting and the platform's licence are Larkmoor's and are not part of the price.
                 by human:priya, 2026-10-28: It says what is Larkmoor's to do and asks us for nothing. ...
```

**Answered is not the same as met.** "We deliver in 46 weeks, not the 30
asked" answers a point about 30 weeks, and its claim names that point. When
it does not, the point reads as open though the output speaks of it, and the
check says so: `no claim says it answers it; proposal.md speaks of it from
Q11`. Whether Q11 is the answer is for its owner to say (v3.3.4).

It exits 0 when nothing was missed and 1 when a point is open. It exits 2
when it could not tell, which is not a pass: the request has no numbered
points it can read, or has one it could not count, or an output cannot be
read. Run on the first day, with no output named, the same command is the work
list. `okf claims plan` names every request the claims answer and how many
of its points nothing answers yet.

**A point may be left out, knowingly.** A person decides, by name and with
a reason, on the source entry that cites the request:

```yaml
  - id: rfp
    resource: rfp.md
    x-animamesh-role: guidance
    x-animamesh-left-out:
      - { point: "4.7", by: human:priya, at: 2026-10-19, why: "it asks us for nothing; the price claim says design is not in it" }
```

Without a person (`human:<id>`) or a reason the entry does not count, and
the point stays open. The number goes in quotes: unquoted, YAML reads
`4.10` as 4.1.

**What it reads as a point**: a list item or a paragraph that opens with
its number (`- **4.1** The site ...`, `- Q3: ...`), a heading that opens
with one, or the rows of a table that has a column of them. A number needs
a dot or a letter in it.

**What it does with the rest.** Requests are numbered in more ways than
any list of shapes holds, and it does not know them all. What it sees that
opens with a number and gave no point is reported, and nothing passes
while there is any (exit 2, "cannot tell"): a bare `7`, a list numbered 1,
2, 3 that does not spell out a point above it, a letter alone, `Task 1:`,
a sub-clause in lower case, one number on two different asks, a heading
over other points that has words of its own, a table it cannot read, a
code block that never closes. A heading
that only groups others (`### 4.1 Content` over `4.1.1`) and a chapter
number (`## 7. Annexes`) are named in a note.

**Settling it.** Some of those will be a timetable, a list of attachments
or an ISO number, and only a person can say. So the request's file can
name its points:

```yaml
x-animamesh-points: ["4.1", "4.2", "5.1", "5.2"]
```

The command prints that line, filled in with what it read, whenever it
cannot tell. With it, those are the points, and other numbers become a
note. It is held to the text: a point the command reads, or a part of a
listed one, that the list does not name keeps it from passing, and one the
list names stays open until a claim answers it.

**For anything that matters, write the list**, and hold it against the
document itself: the command cannot do that. Without one it says how many
points it could read, and passes those. Three reviewers in a row each
found a way of numbering that it did not know.

What it does not count as an answer: a claim that rests on nothing, or on
the request alone; a retired claim; a number footnoted to some other
source, or with no footnote, in a sentence or where another file it cites
has that number too; a number that belongs to a name in front of it
("WCAG 2.1 and 2.2", "TLS 1.3"), or one the line rules out ("not 4.2"),
which is noted; and a range on a Serves line ("4.1 to 4.3", "between 4.1
and 4.3"). In a recorded run with real models one claim served "4.1 to
4.8", and behind it was a point nobody had answered. It reads numbers and
not sentences: write a Serves line as the points it names, each by its
number, with the footnote after them. One that talks around them ("from
4.1 on") may be misread.

What it cannot say is whether a claim that names a point really answers
it, or whether the request was written down whole. Both are the
reviewer's questions (the claims skill, `references/request.md` and
`references/review.md`).

#### A team's proposal: assumptions, reuse, claims built on claims, and who wrote what

![One proposal, and what each person put under it](proposal-mind-map.svg)

The picture is drawn from the proposal sample and builds itself once.
`docs/proposal-mind-map.html` is the same map to step through, and a
click on a claim there shows its evidence, argument and limits.

Several people work on one thing because each holds something the
others do not: a different job, different experience, different
evidence. Working fast, each with their own agent, is also where nobody
has read everything. The [proposal sample](sample-brain-proposal/README.md)
(a sales lead, an account lead and a technical architect answering one
request for proposals) uses nothing new in the engine, only six habits:

- **Each person puts in what they hold, under their own name.** A
  record, a log or a register goes into the shared brain as a copy the
  others can open, one fact to a line, in a folder per person, so a path
  says whose evidence it is
  (`evidence/tomas/port-wren-2025-build-log.md`). What a person only
  knows goes in as a source with `author: human:<id>`, and reads
  `stated`. A claim in one person's file can then stand on another's
  evidence, and anyone can follow it back.

- **The client's request is evidence too.** What was asked is written
  down with its section numbers, and a claim stands on a requirement
  the way it stands on a record. Before the proposal goes, it is held
  against that list point by point (above), and the one point nobody
  answers says who left it out and why. What the client wants and did not
  write down is in the account lead's folder.

- **An assumption is a claim.** Every number a price or a schedule rests
  on gets its own section, and the tiers above say how strong it is: a
  record (`sourced`), a working from records that a person checked
  (`inferred`, with `x-animamesh-confirmed`), or one person's judgment
  (`stated`). The Limits line says what moves if it is wrong.

  ```text
  E2. A web component takes about 24 hours to build and test
     inferred (confirmed by human:tomas) <- [^build-log] evidence: /evidence/tomas/port-wren-2025-build-log.md (sourced); [^per-component] source: worked out from Tomas's build log: 1,920 hours for 80 components is 24 hours a component (inferred)
  E3. About one page in eight has to be moved by hand
     sourced <- [^content-log] evidence: /evidence/tomas/port-wren-2025-content-log.md (sourced); [^scripts] evidence: /evidence/tomas/content-scripts.md (sourced); [^pages] evidence: /evidence/nora/larkmoor-pages-opened.md (sourced)
  ```

  E3 stands on two people's records. The architect's say which pages
  the scripts cannot move, and the account lead's say how many of the
  client's pages are like that.

- **A claim may be built on other claims.** The price is built on the
  estimate, which is in another owner's file. Its source entry names
  the claims it takes (`x-animamesh-claims: [E5]`), a working says how
  it was worked out (`x-animamesh-premises`), and a person checks the
  step (`x-animamesh-confirmed`). It reads `inferred (confirmed by
  ...)`, `okf lineage` prints the claims taken, and `okf claims report`
  shows under each claim which files took it.

  ```text
  P4. The fixed price is 1,315,200
     inferred (confirmed by human:priya) <- [^estimate] evidence: estimate-claims.md (inferred); [^rate] evidence: /evidence/priya/rate-card.md (sourced); [^price-sum] source: worked out: 900 days of engineering at 1,200 and 294 days of content work at 800 (inferred)
  ```

  Two things are coarser than they look. A claims file taken as a
  source prints at that file's weakest claim, not at the claims taken
  from it. And a changed fact lists the files built on the flagged
  file, whole: which claims inside them are reached is read from the
  ids they name. So the sample keeps the claims a changed count can
  reach in files of their own.

- **Reused text says where it came from, and why it still applies.** A
  claim that borrows a sentence from an earlier proposal cites that
  proposal as `prior` on a line of its own:
  `- Reused: the sentence is from section 3 of our 2025 proposal.[^old-proposal] It may be reused because the procedure it describes is still the one in force.`
  The engine keeps that footnote with the claim and does not count it as
  support: an old proposal shows what was offered then, never that
  something is true now. The Evidence line still needs a record, and a
  claim left with only the `Reused:` line is reported incomplete.
- **One file, one writer.** `generated.by` names one writer per file,
  and nothing records who changed which line inside it. So the team
  gives each claims file one owner and keeps one proposal section per
  file: the file says whose agent wrote it, its `intent` source says
  who asked, and `okf credit` adds them up for any section.

Whether two owners' files agree with each other is not something code
checks. In the sample no agent reviews its own file: each owner's files
are gone through by another member's agent before anyone signs. One
review finds a launch planned inside the months in which the client
lets nothing go live, which is in the account lead's records and not in
the request. Another finds a date worked out with a team size borrowed
from last year's proposal. A challenge can also be answered: one claim
rested on its owner's account of a phone call, the reviewer said so,
and the owner put the written answer in the brain. The claim read
`stated` and now reads `sourced`.

The proposal itself is one more concept, which cites its six sections
in order and adds no sentence of its own. That gives one path to ask:
`okf credit` on it rolls up every person and agent whose work is in the
proposal, `okf lineage --depth 2` prints each section with the claims
it took and whose file they came from, and a fact that changes under
one claim lists the proposal as built on it, through the section that
took the claim.

**Credit.** `anima-mesh okf credit <path>` rolls up who contributed what
to one output, from the bundle alone (never git): footnotes per source,
credited to the source's `author` or to whoever wrote the cited concept;
`generated.by` of the output and everything upstream of it; and
`sources[].author` across that graph.

**Who wrote it.** `animamesh/actor-member` warns on a `human:` id in
`generated.by`, `verified[].by` or `sources[].author` that is not a member
of the brain or one of a member's `aliases` (only when
`identity.members` is set), and on an agent actor that matches no pattern
in `identity.agents`, such as `["claude-code/*", "codex/*"]` (only when
that list is set). The engine (`anima-mesh/*`, `process:anima-mesh-*`) and
the roster's own cognition (`<harness>/<model>` of each agent concept, and
its configured override) are always allowed. A brain that sets neither
list hears nothing. All of it is advisory: an actor is typed text until
identities are signed, and a malformed list is itself only a warning (it
never stops linked-brain reads).

**The type lists.** `okf.sourceOfTruthTypes` and `okf.outwardTypes` are
lists of type names. A value that is not a list is ignored and reported
as `animamesh/okf-config` (a warning, shown once the brain is marked or
by `validate`); a list's non-string entries are dropped.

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
  v3.2 checks how well the footnotes already in a file cover its sources;
  it adds no claim graph.

Upgrading a brain: [upgrading-to-okf-v0.3.md](upgrading-to-okf-v0.3.md).

## Adopting it

- Keep logging as you do. Start with what leaves the brain or commits its
  principal ([producing, not
  logging](#when-it-is-worth-it-producing-not-logging)). Old records gain
  roles when they are next edited for content; roles are never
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
