# Sample brain: a household filing a joint return

All fictional. Ana and Ben Ortiz keep one shared brain (a `group` brain
with two members) and file their 2025 return together. It shows what the
other two samples cannot: **several people's facts behind one output, and
how each person signs for their own part.**

Read it with the [proposal sample](../sample-brain-proposal/README.md)
(three people, one claims file each), the
[company sample](../sample-brain/README.md) and the
[founder's own brain](../sample-brain-person/README.md), and with
[docs/lineage.md](../lineage.md#a-claim-as-its-own-section-v324). A tax
return is the kind of work the shape is for: being wrong is expensive,
two people contributed, and each figure has to be defensible. It is
[an assurance case](../lineage.md#where-the-shape-comes-from-assurance-cases)
at the size of a household.

The rest of their shared brain does not work this way and does not need to.
Who earns what, what was given to whom, the rule that
[both sign before anything is filed](bundle/decisions/2026/2026-01-12-both-sign-before-filing.md):
those are logged as evidence and kept up to date. The claims file was
written because a return had to be produced from them
([producing, not logging](../lineage.md#when-it-is-worth-it-producing-not-logging)).

## The three layers

| Layer | Here | Who put it in |
|---|---|---|
| Evidence | [taxes/2025/](bundle/taxes/2025/index.md): each person's wages, the gifts, the savings interest, what each says about estimated payments, the preparer's checklist | Ana and Ben, each their own |
| Claims | [return-claims.md](bundle/taxes/2025/return-claims.md): four claims, one section each, with evidence, argument, limits, what it serves and who confirmed it | Ana's agent wrote them; Ben's agent reviewed them |
| Outputs | The [federal worksheet](bundle/taxes/2025/federal-worksheet.md), the [state worksheet](bundle/taxes/2025/state-worksheet.md) and a [note to the preparer](bundle/taxes/2025/note-to-preparer.md) | Written only from the claims; each names the claims it took |

The evidence argues nothing, so next year's return can stand on the same
kind of facts. The claims are made for one ask. The outputs argue nothing
new: one set of claims, three outputs.

## The story, in order

1. **2026-01-12.** They [decide](bundle/decisions/2026/2026-01-12-both-sign-before-filing.md):
   each confirms the claims that rest on their own facts, both check the
   whole file, and nothing is filed until both have.
2. **By 2026-01-31.** Each puts in their own evidence. A fact file names
   who wrote it, and a thing a person only said is recorded with them as
   its author.
3. **2026-02-01.** Ana's agent writes the claims.
4. **2026-02-02.** Ben asks his own agent to go through them against the
   evidence before he signs. [It finds three things](bundle/taxes/2025/2026-02-02-review-of-return-claims.md):
   the interest claim says 421 where the bank's statement says 412, and
   two claims have no limits. All three are fixed that day.
5. **2026-02-02 and 03.** Ana confirms T1, T3 and T4. Ben confirms T1, T2
   and T4. Each records a check of the whole file. The three outputs are
   drafted.
6. **2026-02-20.** Ana's employer issues a corrected wage statement:
   92,400, not 91,000. Ana updates her fact.

**The sample is frozen there.** One fact has changed and nothing else
has been touched yet.

## Try it

From the engine folder:

```bash
# 1. what changed, what rests on it, and what was built on that
pnpm cli okf lineage --flagged --instance docs/sample-brain-household

# 2. each claim: its tier, argument, limits, what it serves, which outputs took it
pnpm cli okf claims report taxes/2025/return-claims.md --instance docs/sample-brain-household

# 3. one output, back to the documents and the people
pnpm cli okf lineage taxes/2025/federal-worksheet.md --depth 3 --instance docs/sample-brain-household

# 4. whose AI did what
pnpm cli okf credit taxes/2025/federal-worksheet.md --instance docs/sample-brain-household

# 5. who has checked what
pnpm cli okf trust --instance docs/sample-brain-household

# 6. did the note to the preparer answer everything on their checklist?
pnpm cli okf claims answers taxes/2025/preparer-checklist.md taxes/2025/note-to-preparer.md --instance docs/sample-brain-household
```

What to look for:

- **Step 1** names one edge: the claims file cites Ana's wages as of
  2026-01-28, the fact is now dated 2026-02-20, and the old value is
  printed. Under it, the three outputs built on that claims file.
- **Step 2** says which claim: only T1 footnotes Ana's wages, and
  `used by:` lists all three outputs. T2, T3 and T4 do not rest on the
  changed fact. T1 and T4 read `stated` (they rest on each person's own
  word: that there was one employer, that no payment was made); T2 and T3
  read `sourced`.
- **Step 3** shows `[claims T1, T2, T3, T4]` on the edge from the
  worksheet to the claims, then every fact, then the documents in the
  shared drive and the things each person said. Ben's agent's review is
  there as guidance: it shaped the claims as they stand.
- **Step 4** lists two people and two agents: who put in which facts,
  which agent wrote, which agent reviewed.
- **Step 5** shows one file as human-reviewed: the claims, which both
  signed.
- **Step 6** takes the four things the preparer asked for and names the
  claim that answers each. The request does not have to be a proposal:
  a checklist, a form or a job posting works the same way.

## What happens next

The [claims skill](../../templates/skills/claims/SKILL.md)'s fourth job,
maintain, is this moment
([maintaining.md](../../templates/skills/claims/references/maintaining.md)).
To hand it to an agent, copy this folder somewhere of its own, run
`pnpm cli export-local --instance <the copy>` to install the skill there,
and ask the agent to use the claims skill on the flagged claims file.
Working the correction through:

- T1 becomes "Our wages for 2025 total 149,600", with its evidence line
  and its limit moved to the corrected statement.
- **T1 loses both confirmations.** Ana and Ben said yes to 148,200. Its
  Confirmed line says so until each says yes again.
- **T2 keeps Ben's.** Nothing under it changed.
- The claims file was rewritten, so `generated` moves. Both whole-file
  checks stop counting (`okf trust` goes from 1 human-reviewed to 0), and
  all three outputs are flagged "upstream changed since".
- The reviewer looks at T1 only. Each person is shown T1, the corrected
  statement and the old number. Then the outputs are redone from the
  claims.

Nobody rereads the whole return. One fact changed, and the brain can say
which claim, which three outputs and which two signatures it touched. The
engine's tests do exactly this on a copy and check each of those.

## What is code and what is a rule in words

| | Held by |
|---|---|
| Who is a member, and a warning on a name that is not | Code |
| A whole-file check counts only while the text it read is unchanged | Code |
| A changed fact flags what cites it, with the old value | Code |
| Which outputs took which claim | Code |
| Sending or filing waits at the approval gate | Code |
| The `Confirmed:` line under a claim | Words: the engine does not read it |
| "Both of us sign before it is filed" | Words: [their decision](bundle/decisions/2026/2026-01-12-both-sign-before-filing.md). One approver can open the gate. |

There is no tax advice here. The forms, the preparer and every figure are
made up to show the lineage.
