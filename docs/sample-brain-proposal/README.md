# Sample brain: three people, three agents, one proposal

All fictional. Fernhill Web Studio builds large websites, moves their
content and keeps them running. Three of its people keep one shared
brain (a `team` brain) and answer a client's request for proposals
together: rebuild a site of 20,000 pages, 300 web components and 70,000
assets.

**Why three people, and not one person with an agent?** Because each of
them holds something the other two do not: a different job, different
experience, different evidence. If one of them had it all, that one
would write the proposal alone. An agent can write quickly for anybody.
It cannot supply what a person never had.

So the sample is about what makes that work in a shared space. Each
person puts in what they hold, under their own name, where the others
can open it. Every claim says what it rests on and why. When a claim is
challenged, its owner can defend it with evidence, or change it. And
when three people's agents have written
[one proposal](bundle/pursuits/2026-larkmoor-website/proposal.md) faster than any of the three can read,
the brain can still say where each sentence and each number came from.

![One proposal, and what each person put under it](../proposal-mind-map.svg)

The picture builds itself once: what the client asks, then each person
with their evidence and their claims, then what the proposal says, then
one fact changing. Open `docs/proposal-mind-map.html` from a checkout
to step through it with the arrow keys. A click on any claim there
shows its evidence, its argument and its limits, in the words of the
files. The labels on the picture are short forms of them.

## The three, and what each one holds

| | Knows | Has not done | Holds |
|---|---|---|---|
| **Nora Bell**, account lead | Larkmoor from the inside: its people, what goes wrong on its site, how it decides. She has led the account since Fernhill took over the support of the site in 2022. | Sold a project, or built a site. She does not know the technology. | [72 facts in 10 records](bundle/evidence/nora/index.md): the request log her desk keeps, the regional sites, the pages the desk has opened, Larkmoor's web team, its year, who decides |
| **Tomas Reyes**, technical architect | What the work takes, hour by hour, and where it goes wrong. He has led two rebuilds from the first day to the launch. | Run a sale. He takes on a job every two or three years, and has built it one way. | [51 facts in 8 records](bundle/evidence/tomas/index.md): the build log and the content log he kept, launch day, the launch procedure, the scripts |
| **Priya Nair**, sales lead (owner) | What buyers ask for and choose, what the market pays, how jobs like this one were put together. Thirty-one bids. | Delivered one of the jobs she sold. | [62 facts in 8 records](bundle/evidence/priya/index.md): the bid register, the rebuilds delivered, award notices, the rate card, the team, what a client signed |

Each has a [folder of their own](bundle/evidence/index.md) in the brain, and a path
says whose evidence it is: `evidence/tomas/port-wren-2025-build-log.md`.
A record is a list of facts, one to a line, each with its source. The
three hold 185 facts between them. The proposal's claims state 45 of
them. The rest are there for the next proposal.

Each works with their own agent: Priya with
`claude-code/claude-opus-5-5`, Tomas with `codex/gpt-6`, Nora with
`opencode/kimi-for-coding`. An agent is whose it is because that person
asked: every file an agent wrote names who asked for it.

## The request is evidence too

What Larkmoor asked is written down like any other record:
[the request](bundle/pursuits/2026-larkmoor-website/rfp.md) with its section numbers,
[the size of the site](bundle/pursuits/2026-larkmoor-website/inventory.md) as Larkmoor counted it, and
[its answers](bundle/pursuits/2026-larkmoor-website/addendum-1.md). Priya's agent recorded them and argued
nothing.

A claim stands on them the way it stands on a person's record. C5 rests
on requirement 4.6 and on two of Nora's records together. Each thing
the proposal argues opens with the criterion it answers and the points
it carries. And every claim has a `Serves:` line naming the requirement
or criterion it is for, so the proposal can be read from the request's
side.

Some of what a client wants is not in its request. Nothing goes live at
Larkmoor from 1 March to 31 May, and its dealers can stop a launch.
Neither is in the request. Both are in Nora's folder, and the plan is
built around them.

## Most claims stand on one person, and a few combine

| Stands on | Claims |
|---|---|
| Nora's records | C1, C2, C3, C4 |
| Nora's records and the request | C5 |
| A record of Nora's and her own word | C6 |
| Tomas's records | A1, A3, E2, E4 |
| Larkmoor's count | E1 |
| Priya's records | Q1, Q3, Q4, P1, P3 |
| Priya's record and the request | Q2 |
| Priya's record and her own word | P2 |
| **Two people's evidence** | **A2**: Tomas's own word and Priya's register of jobs. **E3**: Tomas's log and notes, and the count of pages from Nora's desk. |
| **Other claims** | E5 on E1 to E4. P4 on E5 and P1. P5 on E5, A2 and Q2. T1 on C1 to C3. T2 on Q1, Q3 and Q4. T3 on A1 to A3 and C4 to C6. |

Follow the price (P4) or the date (P5) down and you reach all three
people and the client's own count. A test pins this table.

**Each of the three has a blind spot, and another's evidence covers
it.**

- **Tomas has built it one way.** The order of the work (A2) was his
  word alone. It now also stands on
  [Priya's register](bundle/evidence/priya/rebuilds-delivered.md) of seven jobs:
  five were built in his order, and the two that were not ran five and
  seven weeks late. She has seen seven put together and built none.
- **Nora knows which of Larkmoor's pages were built by hand, and not
  what that costs.** [Her desk's count](bundle/evidence/nora/larkmoor-pages-opened.md)
  is 80 of 640. Tomas's [log](bundle/evidence/tomas/port-wren-2025-content-log.md)
  and [notes](bundle/evidence/tomas/content-scripts.md) say those are the pages the
  scripts cannot move. E3 needs both.
- **Priya knows what the market paid, and not what was in the price.**
  Three [award notices](bundle/evidence/priya/award-notices.md) give totals. The
  price (P4) is built on Tomas's days, so every number in it can be
  opened.
- **Tomas's first plan was sound, and Larkmoor would have refused it.**
  It is the first challenge below.

## The layers

| Layer | Here | Who put it in |
|---|---|---|
| Evidence | [What each of the three holds](bundle/evidence/index.md). [The client's request](bundle/pursuits/2026-larkmoor-website/rfp.md), [the size of its site](bundle/pursuits/2026-larkmoor-website/inventory.md) and its [answers](bundle/pursuits/2026-larkmoor-website/addendum-1.md). | Each person, under their own name; Priya's agent for the client's documents |
| Claims | Five files, each with one owner: [about Larkmoor](bundle/pursuits/2026-larkmoor-website/client-claims.md) (C1 to C6, Nora), [the approach](bundle/pursuits/2026-larkmoor-website/approach-claims.md) (A1 to A3) and [what the work takes](bundle/pursuits/2026-larkmoor-website/estimate-claims.md) (E1 to E5, Tomas), [experience and people](bundle/pursuits/2026-larkmoor-website/qualifications-claims.md) (Q1 to Q4) and [the price and the date](bundle/pursuits/2026-larkmoor-website/price-claims.md) (P1 to P5, Priya). Each claim is a section with its evidence, argument, limits, what it serves and who confirmed it. | The owner's agent wrote each file; another member's agent reviewed it |
| Claims built on claims | The work (E5), the price (P4), the date (P5), and [what the proposal argues](bundle/pursuits/2026-larkmoor-website/argument-claims.md) (T1 to T3). Each names the claims it takes. | Its owner's agent; a person checked each step |
| Outputs | [The proposal](bundle/pursuits/2026-larkmoor-website/proposal.md): six sections in order, one section per file | Each section is written only from the claims and names the claims it took; the proposal page adds no sentence of its own |

The claims are there because a proposal is being produced. Most of what the
three hold was logged before Larkmoor asked for anything, and it stays
plain evidence
([producing, not logging](../lineage.md#when-it-is-worth-it-producing-not-logging)).

Beside them sits the [library](bundle/library/index.md): last year's
proposal, frozen as sent, and what that job taught the team.

## Four questions a proposal team asks

**What do we know, and who knows it?** That is evidence, kept in
[evidence/](bundle/evidence/index.md) by the person who holds it and written for no
purpose, so the next proposal can stand on it too. A record is dated
and keeps its history: Priya's record of the delivery team says six
content specialists as of 2026-09-01, nine in 2025.

**Where did the price come from?** Every assumption is a claim, in
[what the work takes](bundle/pursuits/2026-larkmoor-website/estimate-claims.md). The engine reads how
strong each claim is from what it rests on:

| Claim | Rests on | Reads |
|---|---|---|
| E1, the size of the site. E3, the share of pages moved by hand. E4, the rates of content work. P1, the day rates. | Records: the client's, Tomas's, Nora's, Priya's | `sourced` |
| E2, hours for a component. E5, the work. P4, the price. P5, the date. | Worked out from records or from claims, and a person checked the working | `inferred (confirmed by ...)` |
| A2, the order of the work. P2, how a buyer reads a price. C6, what the dealers can stop. | A person's own word, beside a record | `stated` |

What a person can show goes in as a record. What a person only knows
goes in as their own word, and the brain marks it: it reads `stated`,
and the claim's limits say so. Each of the three has one of these.

**May we reuse what we said last time?** Yes, with a reason. A claim
that borrows a sentence has a `Reused:` line naming the old proposal and
saying why it still applies (A1, Q2). The old proposal is cited as
`prior`: it shows what the firm offered then, and it is never the
evidence that something is true now. The evidence is a record.

**Who wrote this, and who checked it?** One file, one writer: each
claims file and each section names the agent that wrote it and the
person who asked. An agent that did not write a file reviews it before
anyone signs: Priya's agent went through Nora's file, Nora's agent
through Tomas's two, and Tomas's agent through Priya's. Each person
confirms their own claims and reads the files their agent reviewed.

## Challenged, and defended

A shared space is where your claim meets someone who does not already
believe it. Four moments in the sample:

- **Corrected by the person who knew.** Tomas's first plan put the
  support section live in week 12, as a trial of the redirect map.
  Nora's agent
  [reviewed it](bundle/pursuits/2026-larkmoor-website/2026-10-15-review-of-approach-and-estimate.md):
  week 12 begins on 2027-03-29, inside the season in which nothing goes
  live at Larkmoor. That rule is in
  [the calendar Larkmoor sends her desk](bundle/evidence/nora/larkmoor-year.md), and
  nowhere in the request. Without her record in the brain, the proposal
  would have promised a launch Larkmoor would refuse.
- **Answered with evidence.** Priya's agent wrote that Port Wren's head
  of digital had agreed to be the reference (Q3). Tomas's agent
  [reviewed it](bundle/pursuits/2026-larkmoor-website/2026-10-15-review-of-experience-and-price.md): that
  rests on one person's account of a phone call. Priya did not narrow
  the claim. She asked for the yes in writing, got it that afternoon
  and put
  [her copy](bundle/evidence/priya/2026-10-15-reference-in-writing.md) in the brain.
  The claim read `stated` and now reads `sourced`. Only Priya could
  have done that: the relationship is hers.
- **Caught before it went out.** Priya's agent took "nine content
  specialists" from last year's proposal and divided the content work
  among them: 25 weeks. Her own
  [record of the team](bundle/evidence/priya/delivery-team.md) says six, and with
  six it is 28. A sentence borrowed from an old proposal brought a
  number with it, and the review caught it.
- **Narrowed to what can be shown.** Three claims said more than their
  evidence: a size for the regional sites that nobody had counted (C3),
  "one page in eight of the site" from a count of pages that needed
  fixing (E3), and "better than any other bidder" (T1). Each now says
  what its owner can defend.

## Guiding your own agent

Each person steers their agent, and the brain keeps what the engine can
read of that:

- **The ask.** Every file an agent wrote has an `intent` source: who
  asked, when, and for what. Each owner asked their own agent.
- **A person's own word.** A2 rests on Tomas's judgment, and its source
  carries `author: human:tomas`.
- **A correction.** Tomas's agent first took the share of pages moved
  by hand from last year's proposal: one in fifteen. That was the plan,
  and the job came in at one in six. He had it use the count from
  Nora's desk and say whose count it is. His
  [working note](bundle/pursuits/2026-larkmoor-website/2026-10-13-estimating-notes.md) says so.
- **A checked working.** A sum or a step an agent worked out names the
  person who checked it (`x-animamesh-confirmed`).
- **A signature.** Each owner's `Confirmed:` line sits under each claim,
  and each file records who read all of it.

What the brain does not keep is who changed which line inside one file.
That is why each file has one owner.

## The story, in order

1. **2022 to 2026.** Fernhill supports Larkmoor's present site, and
   Nora leads the account. Her desk keeps a log of every request.
2. **2025.** Fernhill wins and delivers the Port Wren Ferries rebuild.
   Priya sold it. Tomas led the build and the content move, and kept a
   log of each. The job's working notes are later dreamed into
   [one page of lessons](bundle/library/2025-port-wren/lessons.md).
3. **2026-09-28.** The team's brain is made, and each of the three puts
   in what they hold.
4. **2026-10-05.** Larkmoor's request arrives. Priya's agent records
   what it asks, and the size of the site: 14,000 pages, 300 web
   components and 49,000 assets.
5. **2026-10-06.** Kickoff. The team
   [decides](bundle/decisions/2026/2026-10-06-each-signs-their-own-part.md)
   how it will work. Nora checks the count against her desk's list:
   none of the eleven regional sites is in it.
6. **2026-10-08.** Priya sends
   [three questions](bundle/pursuits/2026-larkmoor-website/questions-to-larkmoor.md). The first, whether
   the regional sites are in scope, is Nora's.
7. **2026-10-12 to 14.** Each owner's agent writes its claims.
8. **2026-10-15.** The reviews. Of 23 claims, 13 hold, 7 need a fix and
   3 are narrowed. The fixes are made that day, one is answered with an
   email, and each owner signs.
9. **2026-10-16.** Priya's agent writes what the proposal argues, on
   the signed files. Nora's agent reviews it, and one claim is
   narrowed.
10. **2026-10-16 to 19.** The six sections are drafted from the claims,
    and Priya's agent puts them together as one proposal.
11. **2026-10-21.** Larkmoor answers: the eleven regional sites are in
    scope. 14,000 pages become 20,000 and 49,000 assets become 70,000.
    Priya's agent updates the size of the site.

**The sample is frozen there.** One fact has changed, nine days before
the proposal is due, and nothing else has been touched yet. The team
asked the question because of what Nora holds, and priced the count it
was given, with that limit written under E1.

## Try it

From the engine folder:

```bash
# 1. the whole proposal: whose work is in it
pnpm cli okf credit pursuits/2026-larkmoor-website/proposal.md --instance docs/sample-brain-proposal

# 2. the whole proposal: its sections, and the claims each took from whose file
pnpm cli okf lineage pursuits/2026-larkmoor-website/proposal.md --depth 2 --instance docs/sample-brain-proposal

# 3. what changed, what rests on it, and what was built on that
pnpm cli okf lineage --flagged --instance docs/sample-brain-proposal

# 4. every assumption: whose evidence, how strong, who checked it, where it went
pnpm cli okf claims report pursuits/2026-larkmoor-website/estimate-claims.md --instance docs/sample-brain-proposal

# 5. the price and the date: claims built on claims
pnpm cli okf claims report pursuits/2026-larkmoor-website/price-claims.md --instance docs/sample-brain-proposal

# 6. the price section, back to the three people and the client
pnpm cli okf lineage pursuits/2026-larkmoor-website/section-5-price-and-schedule.md --depth 4 --instance docs/sample-brain-proposal

# 7. who has checked what
pnpm cli okf trust --instance docs/sample-brain-proposal

# 8. what is waiting to be dreamed
pnpm cli okf dream plan --instance docs/sample-brain-proposal

# 9. did the proposal answer everything Larkmoor asked for?
P=pursuits/2026-larkmoor-website
pnpm cli okf claims answers $P/rfp.md $P/section-{1-summary,2-understanding,3-experience,4-approach,5-price-and-schedule,6-assumptions}.md $P/proposal.md --instance docs/sample-brain-proposal
```

What to look for:

- **Step 1** lists three agents and three people for one proposal.
  `Wrote` counts the files each wrote that the proposal rests on, each
  person's own evidence included. `Authored sources` counts what a
  person asked for or said in their own words.
- **Step 2** is the proposal on one screen: six sections, and under
  each the claims it took and whose file they came from.
- **Step 3** names one edge: what the work takes cites the size of the
  site as of 2026-10-05, the fact is now dated 2026-10-21, and the old
  value is printed. Under it, what was built on that file: the price
  and the date, sections 1, 5 and 6, the two reviews that read them,
  and the proposal itself, through its sections. Sections 2, 3 and 4
  are not listed, and neither are the claims about Larkmoor, the
  approach, the experience or what the proposal argues. They rest on
  other files.
- **Step 4** shows whose evidence is under each assumption, by its
  path: `/evidence/tomas/` under the hours and the rates, and
  `/evidence/nora/` beside it under the share of pages moved by hand.
  E1 and E5 footnote the size of the site. `used by:` shows where each
  went: E5 went to the price file.
- **Step 5** shows claims built on a claim. P4 reads
  `inferred (confirmed by human:priya)`, and the first source under it
  is the estimate file. `okf lineage` on the price file prints the claim
  it took: `[claim E5]`.
- **Step 6** walks from the price section to the claims it took, to the
  estimate claim under them, and on to the client's count, Tomas's
  logs, the count of pages from Nora's desk and Priya's rate card.
- **Step 7** shows six files as human-reviewed: the claims files, each
  signed by its owner and read by a second person.
- **Step 8** offers the pursuit's two working notes and says they wait:
  the proposal is still moving. Last year's notes are already one page.
- **Step 9** reads the request from Larkmoor's side: twelve numbered
  points, eleven answered, each with the claims that answer it. 4.7 is
  left out, and it says who decided that and why.

## What happens next

The [claims skill](../../templates/skills/claims/SKILL.md)'s fourth job,
maintain, is this moment
([maintaining.md](../../templates/skills/claims/references/maintaining.md)).
Working the new count through:

- E1 becomes 20,000 pages, 300 web components and 70,000 assets, and E5
  becomes 900 days of engineering and 420 days of content work.
- P4 becomes 1,416,000, still inside what similar jobs were awarded
  for. P5 becomes 32 weeks, 2027-08-23, which is over Larkmoor's 30.
- So this is not only a new price. **The plan no longer meets
  requirement 4.3**, and each of the three holds a part of the answer.
  Tomas's order of work (A2) is the one way he has built it. Priya's
  register says what happened on the two jobs that overlapped the build
  and the content move, and her record of the team says nobody can be
  added before the summer. Nora's records say Larkmoor's team approves
  1,500 pages a week and no faster. That is a decision for people, and
  the brain shows which claims it touches, and so who has to be in the
  room.
- E1 and E5 lose their confirmations, and Tomas's check of the old
  working goes with them. E2 to E4 keep theirs: nothing under them
  changed.
- The estimate file was rewritten, so its two whole-file checks stop
  counting. The price file is flagged next, and section 6 with it.
  Sections 1 and 5 wait on the price file.
- The reviewer looks at the changed claims only.

Nobody rereads the whole proposal. One fact changed, and the brain can
say which files, which claims and whose signatures.

## What is code and what is a rule in words

| | Held by |
|---|---|
| Who is a member, and a warning on a name that is not | Code |
| Who wrote each file, and who asked | Code reads it; one writer per file |
| A changed fact flags the file that cites it, with the old value | Code |
| Which files were built on a flagged file | Code. It lists whole files. Which claims inside them are reached is read from the claim ids they name. |
| How strong a claim is: a record, a checked working, or someone's word | Code |
| How strong a claim built on claims reads | Code: `inferred`, with who checked the step. A claims file cited as a source prints at its weakest claim, not at the claims taken from it. |
| Which sections, and which claims, took which claim | Code |
| A claim with no Evidence line is incomplete | Code |
| A whole-file check counts only while the text it read is unchanged | Code |
| Sending waits at the approval gate | Code |
| Whose evidence a record is | Its path and its writer. The team keeps one folder per person; nothing in code requires it. |
| Which person an agent works for | Not a setting. Each file an agent wrote names who asked for it. |
| The `Confirmed:`, `Serves:` and `Reused:` lines under a claim | Words: the engine keeps them with the claim and does not read them |
| Who changed which line inside one file | Not recorded. Each file has one owner for that reason. |
| That two files agree with each other | The review. It was an agent that found the launch inside Larkmoor's season. |
| That six sections read as one proposal | Words. The proposal page lists them in order and adds nothing; the summary is where the owners' claims meet. |
| That an agent did not review its own file | Words. Each file names its writer, so anyone can see it. |
| "All three of us sign before it goes" | Words: [their decision](bundle/decisions/2026/2026-10-06-each-signs-their-own-part.md). The owner alone can open the gate. |

The firm, the client, the people, their backgrounds, the rates and
every figure are made up to show the lineage.
