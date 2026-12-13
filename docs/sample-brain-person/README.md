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

## What is linked, and what crosses

| | Declares | Shares with the other |
|---|---|---|
| `casey` (person) | `member-of copperline`, role owner | the Riverbend talk record (`share: [groups]`) |
| `copperline` (org) | `has-member casey`, role owner | the advisory day rate, the proof points, nags, the calendar (`share: [casey]`), and its latest brief |

Nothing else leaves either brain. Casey's income plan is marked `finance`
and has no `share:` at all.

## Run it

From the repo root:

```bash
# who can see what, in both directions
pnpm cli brains --instance docs/sample-brain-person

# what Casey's agent is actually handed from the company brain (the headings; drop the grep for all of it)
pnpm cli prompt chief-of-staff --instance docs/sample-brain-person | grep -E '^## Linked brains \(|^### `|^#### (Latest|Shared)|^##### brain://'

# person -> company: Casey's plan rests on the company's day rate, which changed
pnpm cli okf lineage finance/2026-income-plan.md --instance docs/sample-brain-person
pnpm cli okf lineage --flagged --instance docs/sample-brain-person

# company -> person: the company's proof points rest on Casey's talk record
pnpm cli okf lineage facts/proof-points.md --instance docs/sample-brain

# and the talk record knows the company built on it
pnpm cli okf lineage professional/2026/2026-08-04-riverbend-makers-night.md --instance docs/sample-brain-person
```

Nothing above writes a file. `pnpm cli run chief-of-staff --instance
docs/sample-brain-person` runs the hub on the offline `fake` provider and
does write (`reports/`, `ledger/`); delete those two folders afterwards.

## What to notice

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
- **Two people and two agents on the company side.** Dana, the company's
  second member, wrote [the proof points](../sample-brain/bundle/facts/proof-points.md)
  from Casey's talk record. `pnpm cli okf credit
  crm/engagements/2026-harborlight-content-audit/2026-08-20-readout-agenda-draft.md
  --instance docs/sample-brain` shows who contributed what to one output.
- **The link is one way to read, never to write.** A linked brain is
  opened read-only in code. What one brain needs from the other goes in a
  report as a proposal, for its person to act on.
