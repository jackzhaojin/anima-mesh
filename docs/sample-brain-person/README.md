# sample-brain-person: a person's brain, linked to the sample company

This folder is the second half of a fictional pair. [sample-brain](../sample-brain/README.md)
is Copperline Labs, a company brain with two people and two agents. This
one belongs to Casey Lund, the founder, as a person: a private brain for
one life, linked to the company as its owner-member. **Every name, number
and date is fictional**, as in the other sample.

It exists to show what a link is for
([layered-brains.md](../layered-brains.md)) and how lineage crosses one
([lineage.md](../lineage.md#across-brains-v323)), with no account, no
token and no private data. Both brains sit side by side, so the link uses
the local transport (`"localPath": "../sample-brain"`).

## The one rule: links go up, copies come down

A brain's lineage may rest only on what every reader of that brain can
open. Casey can open the company brain, so Casey's brain cites it. Not
everyone in the company can open Casey's brain, so the company never
cites it: what the company needs from Casey, Casey contributes, and the
company keeps its own copy.

| | Declares | Shares with the other | Cites the other |
|---|---|---|---|
| `casey` (person) | `member-of copperline`, role owner | the Riverbend talk record (`share: [groups]`), as context | yes: the day rate, the calendar |
| `copperline` (org) | `has-member casey`, role owner | the advisory day rate, the founder's talks, nags, the calendar (`share: [casey]`), and its latest brief | never |

Nothing else leaves either brain. Casey's income plan is marked `finance`
and has no `share:` at all.

## Run it

From the repo root. Nothing here writes a file.

```bash
# 1. who can see what, in both directions
pnpm cli brains --instance docs/sample-brain-person

# 2. what Casey's agent is handed from the company brain, and what it is told it may do with it
pnpm cli prompt chief-of-staff --instance docs/sample-brain-person | grep -E '^## Linked brains \(|^### `|^You may cite|^#### (Latest|Shared)|^##### brain://'

# 3. up the link: Casey's plan rests on the company's day rate, which changed
pnpm cli okf lineage finance/2026-income-plan.md --instance docs/sample-brain-person
pnpm cli okf lineage --flagged --instance docs/sample-brain-person

# 4. a personal decision that rests on a company fact
pnpm cli okf lineage decisions/2026/2026-08-20-seven-advisory-days.md --instance docs/sample-brain-person

# 5. the copy the company keeps: claims, their arguments, and evidence every member can open
pnpm cli okf lineage crm/proof-points.md --instance docs/sample-brain
pnpm cli okf lineage --claims crm/proof-points.md --instance docs/sample-brain

# 6. a company email built from what a member contributed, and who did what
pnpm cli okf lineage crm/engagements/2026-harborlight-content-audit/2026-08-07-note-for-the-editor-draft.md --instance docs/sample-brain --depth 4
pnpm cli okf credit crm/engagements/2026-harborlight-content-audit/2026-08-07-note-for-the-editor-draft.md --instance docs/sample-brain
```

`pnpm cli run chief-of-staff --instance docs/sample-brain-person` runs the
hub on the offline `fake` provider and does write (`reports/`, `ledger/`);
delete those two folders afterwards.

## What to notice

- **There is no claims file here, and none is missing.** This brain keeps
  a life in order: a plan, a decision, [a talk that was given](bundle/professional/2026/2026-08-04-riverbend-makers-night.md).
  That is logging, and evidence is all it needs. The claims were written in
  the company's brain, on the day somebody there had to produce an answer
  ([producing, not logging](../lineage.md#when-it-is-worth-it-producing-not-logging)).
- **The flag crosses the link.** [The income plan](bundle/finance/2026-income-plan.md)
  cites `brain://copperline/facts/advisory-day-rate.md` as of 2026-07-01.
  The company moved the rate to 1,400 on 2026-08-15 and kept the old value
  in its history, so the plan reads "fact changed since cited ... was
  "The advisory day rate is 1,200."". Nobody had to tell Casey's brain.
- **A followed edge that is quiet.** [The calendar](bundle/ops/calendar.md)
  cites the company's calendar for the tax return Casey signs as an
  officer. Its snapshot matches the company's current text, so the edge is
  followed and not flagged: `--flagged` reports "2 edge(s) into linked
  brains: 2 followed" and one flag.
- **A personal decision on top of a company fact.** After the rate moved,
  Casey [decided](bundle/decisions/2026/2026-08-20-seven-advisory-days.md)
  to work one day a month fewer. The decision cites the company's rate as
  of 2026-08-15, so that edge is followed and quiet, and it cites the
  income plan, which is still flagged, so `--flagged` lists the decision
  under "built on flagged concepts". It is marked `finance`: the company
  sees none of it.
- **A company email that began in one member's brain.** Step 6 is
  [a note the mesh drafted](../sample-brain/bundle/crm/engagements/2026-harborlight-content-audit/2026-08-07-note-for-the-editor-draft.md)
  for Dana to send. Its chain is output, claims with their arguments, then
  the copy of Casey's talk the company keeps. `okf credit` answers "whose
  AI did what, based on what" from the files alone: Dana asked and wrote
  the claims, an agent drafted the email, and Casey is the author of the
  account it all rests on.
- **The company keeps a copy, and it stands alone.** Casey's talk lives in
  Casey's brain. The company's record of it is
  [a fact of its own](../sample-brain/bundle/facts/founder-talks.md):
  Casey contributed the facts, Dana wrote them down with Casey as the
  author of the source, and the public event page sits beside it. Take
  this folder away and steps 5 and 6 print exactly the same; a new
  employee with no access to Casey's brain reads the whole chain.
- **Evidence is reusable; a claim carries its argument.** The talk fact
  says what happened and nothing about why it matters.
  [The proof points](../sample-brain/bundle/crm/proof-points.md) are
  claims made for one purpose, outreach, one section each (v3.2.4): the
  claim as the heading, then its evidence, its argument ("a talk given in
  public is something a stranger can check"), its limits ("one talk is
  not a habit") and what it serves. Another claims file can use the same
  fact for another purpose.
- **How strong each claim is, and who used it.** Step 5's second command
  shows it from the files alone: the claim about the talk traces to
  something Casey stated, the rule about client work to a company
  record, and both are used by the note in step 6, whose trace names
  them on the edge: `[claims C1, C2]`.
- **The guard.** Add a `brain://casey/...` line to the `sources` of a
  company file and `pnpm cli validate docs/sample-brain` warns with
  `animamesh/source-not-open`: a reader of this org brain cannot be assumed
  to open it. A company agent that reads a member's brain is told the same
  in its prompt: context only, never a source.
- **Each brain decides what the other sees.** The company cannot see that
  the plan depends on its rate: `okf lineage facts/advisory-day-rate.md
  --instance docs/sample-brain` lists the audit claims under "built on
  it" and not the plan, because the plan is not shared.
- **Deny by default cuts a chain, visibly.** Add `markings: [finance]` to
  the company's rate and run the plan's lineage again: the edge now reads
  "not shared with this brain (or does not exist)", and the flag is gone
  with it. Remove the line, or clear the marking on the link
  (`"grants": { "markings": ["finance"] }`), and it is back.
  `git checkout -- docs/sample-brain` restores the sample.
- **The link is one way to read, never to write.** A linked brain is
  opened read-only in code. What one brain needs from the other goes in a
  report as a proposal, for its person to act on.
