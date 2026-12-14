# Sample brain: four people, four agents, one proposal

All fictional. Fernhill Archive Services scans old paper records. Four of
its people keep one shared brain (a `team` brain) and answer a county's
request for proposals together, each working with their own agent. It
shows what happens when a team works at the speed of its agents: **nobody
has read everything, so the brain has to be able to say where each
sentence and each number came from, and whose agent put it there.**

Read it with the [household sample](../sample-brain-household/README.md)
(two people, one return), the [company sample](../sample-brain/README.md)
and the [founder's own brain](../sample-brain-person/README.md), and with
[docs/lineage.md](../lineage.md#a-claim-as-its-own-section-v324). A
proposal is the kind of work the shape is for: being wrong is expensive,
several people contributed, much of it is borrowed from the last
proposal, and the price rests on assumptions somebody made. It is
[an assurance case](../lineage.md#where-the-shape-comes-from-assurance-cases)
at the size of a bid.

## The people

| Person | Part | Their agent |
|---|---|---|
| Priya Nair, pursuit lead (owner) | Experience, the reference, the summary | `claude-code/claude-opus-5-5` |
| Tomas Reyes, operations lead | The county's request, the questions, the approach | `codex/gpt-6` |
| Nora Bell, estimator | Every assumption behind the price and the schedule | `opencode/kimi-for-coding` |
| Jordan Blake, commercial lead (approver) | The price section, and a review of everybody's claims | `claude-code/claude-sonnet-5-5` |

## The three layers

| Layer | Here | Who put it in |
|---|---|---|
| Evidence | [The firm](bundle/firm/index.md): what it can do and has done. [The county's request](bundle/pursuits/2026-alder-county-records/rfp.md), its [box count](bundle/pursuits/2026-alder-county-records/inventory.md) and its [answers](bundle/pursuits/2026-alder-county-records/addendum-1.md). | People, and Tomas's agent for the county's documents |
| Claims | Three files, one per owner: [experience](bundle/pursuits/2026-alder-county-records/qualifications-claims.md) (Q1 to Q3), [approach](bundle/pursuits/2026-alder-county-records/approach-claims.md) (A1 to A3) and [the estimate](bundle/pursuits/2026-alder-county-records/estimate-claims.md) (E1 to E6). Each claim is a section with its evidence, argument, limits, what it serves and who confirmed it. | Each owner's agent wrote its file; Jordan's agent reviewed all three |
| Outputs | The proposal, [one section per file](bundle/pursuits/2026-alder-county-records/index.md) | Written only from the claims; each names the claims it took |

Beside them sits the [library](bundle/library/index.md): last year's
proposal, frozen as sent, and what that job taught the team.

## Four questions a proposal team asks

**What can the firm do, and what has it done?** That is evidence, kept
in [firm/](bundle/firm/index.md) and written for no purpose, so the next
proposal can stand on it too. The capabilities record is dated and keeps
its history: four operators as of 2026-09-01, six in 2025.

**Where did the estimate come from?** Every assumption is a claim, in
[the estimate file](bundle/pursuits/2026-alder-county-records/estimate-claims.md).
The engine reads how strong each one is from what it rests on:

| Claim | Rests on | Reads |
|---|---|---|
| E1, the box count. E4, the rates. | A record | `sourced` |
| E2, pages a box. E5, the price. E6, the weeks. | Worked out from records, and a person checked the working | `inferred (confirmed by ...)` |
| E3, the fragile share | The estimator's own judgment | `stated` |

**May we reuse what we said last time?** Yes, with a reason. A claim
that borrows a sentence has a `Reused:` line naming the old proposal and
saying why it still applies (A1, Q2). The old proposal is cited as
`prior`: it shows what the firm offered then, and it is never the
evidence that something is true now. The evidence is a record.

**Who wrote this, and who checked it?** One file, one writer: each
claims file and each section names the agent that wrote it and the
person who asked. Another member's agent reviews before anyone signs,
and each person confirms their own claims.

## The story, in order

1. **2025.** Fernhill wins and delivers the Port Wren job. Its
   [closeout](bundle/firm/port-wren-2025-closeout.md) is a fact about
   the firm. The job's working notes are later dreamed into
   [one page of lessons](bundle/library/2025-port-wren/lessons.md).
2. **2026-10-05.** The county's request arrives. Tomas's agent records
   what it asks.
3. **2026-10-06.** Kickoff. The team
   [decides](bundle/decisions/2026/2026-10-06-each-signs-their-own-part.md)
   how it will work: one claims file per owner, a review by someone
   else's agent, and all four signatures.
4. **2026-10-08.** Tomas sends
   [three questions](bundle/pursuits/2026-alder-county-records/questions-to-the-county.md).
   The first, whether records stored elsewhere are in scope, comes
   straight from the lessons page.
5. **2026-10-12 to 14.** Each owner's agent writes its claims.
6. **2026-10-15.** Jordan asks his agent to go through all twelve.
   [It finds five things](bundle/pursuits/2026-alder-county-records/2026-10-15-review-of-the-claims.md):
   - The approach promised two shifts and the estimate planned one. Two
     agents, two files, two staffing plans, and neither person had read
     the other's.
   - Both that staffing plan and an experience claim took "six
     operators" from the 2025 proposal. The firm's own record says four.
   - One claim quoted "12 weeks" for the Port Wren job. That was last
     year's plan; the job took 17.
   - Two claims rested on one person's word and did not say so.

   All five are fixed that day, and each owner signs.
7. **2026-10-16 to 19.** The five sections are drafted from the claims.
8. **2026-10-21.** The county answers: the annex is in scope. 820 boxes
   become 1,130. Tomas's agent updates the box count.

**The sample is frozen there.** One fact has changed, nine days before
the proposal is due, and nothing else has been touched yet.

## Try it

From the engine folder:

```bash
# 1. what changed, what rests on it, and what was built on that
pnpm cli okf lineage --flagged --instance docs/sample-brain-proposal

# 2. every assumption: how strong, who checked it, which sections took it
pnpm cli okf claims report pursuits/2026-alder-county-records/estimate-claims.md --instance docs/sample-brain-proposal

# 3. the price section, back to the documents and the people
pnpm cli okf lineage pursuits/2026-alder-county-records/section-4-price-and-schedule.md --depth 3 --instance docs/sample-brain-proposal

# 4. whose AI did what, for the summary
pnpm cli okf credit pursuits/2026-alder-county-records/section-1-summary.md --instance docs/sample-brain-proposal

# 5. who has checked what
pnpm cli okf trust --instance docs/sample-brain-proposal

# 6. what is waiting to be dreamed
pnpm cli okf dream plan --instance docs/sample-brain-proposal
```

What to look for:

- **Step 1** names one edge: the estimate cites the box count as of
  2026-10-05, the fact is now dated 2026-10-21, and the old value is
  printed. Under it, what was built on the estimate: sections 1, 4 and
  5, and the review. Sections 2 and 3 are not listed. They rest on the
  other two claims files.
- **Step 2** says which claims: E1, E5 and E6 footnote the box count.
  `used by:` shows where each went, so the count is in section 5 and the
  price and the weeks are in sections 1 and 4. It also shows the three
  strengths side by side.
- **Step 3** walks from the price to the claims it took, then to the
  county's request, the rate card, last year's closeout, and the
  sentence Nora said on 2026-10-13.
- **Step 4** lists four people and three agents for one paragraph.
- **Step 5** shows three files as human-reviewed: the claims files,
  which their owners and the approver signed.
- **Step 6** offers the pursuit's two working notes and says they wait:
  the proposal is still moving. Last year's notes are already one page.

## What happens next

The [claims skill](../../templates/skills/claims/SKILL.md)'s fourth job,
maintain, is this moment
([maintaining.md](../../templates/skills/claims/references/maintaining.md)).
Working the new count through:

- E1 becomes 1,130 boxes. E5 becomes 325,440. E6 becomes 35 weeks,
  which is over the county's 30.
- So this is not only a new price. **The staffing plan no longer
  meets requirement 4.3**, and approach claim A2 says a second shift is
  not offered. That is a decision for people, and the brain shows
  exactly which claims it touches.
- E1, E5 and E6 lose their confirmations. E2, E3 and E4 keep theirs:
  nothing under them changed.
- The estimate file was rewritten, so its two whole-file checks stop
  counting, and sections 1, 4 and 5 are flagged.
- The reviewer looks at the changed claims only.

Nobody rereads the whole proposal. One fact changed, and the brain can
say which three claims, which three sections and whose signatures.

## What is code and what is a rule in words

| | Held by |
|---|---|
| Who is a member, and a warning on a name that is not | Code |
| Who wrote each file, and who asked | Code reads it; one writer per file |
| A changed fact flags what cites it, with the old value | Code |
| How strong a claim is: a record, a checked working, or someone's word | Code |
| Which sections took which claim | Code |
| A claim with no Evidence line is incomplete | Code |
| A whole-file check counts only while the text it read is unchanged | Code |
| Sending waits at the approval gate | Code |
| The `Confirmed:` and `Reused:` lines under a claim | Words: the engine keeps them with the claim and does not read them |
| Who changed which line inside one file | Not recorded. The team keeps one file per owner for that reason. |
| That two files agree with each other | The review. It was an agent that found the two staffing plans. |
| "All four of us sign before it goes" | Words: [their decision](bundle/decisions/2026/2026-10-06-each-signs-their-own-part.md). One approver can open the gate. |

The firm, the county, the people, the rates and every figure are made up
to show the lineage.
