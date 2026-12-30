# The request: where claims start, and the last thing you check

Nobody writes claims for their own sake. Somebody asked for something,
and what you send back is the output:

| The request (the ask) | The output |
|---|---|
| A request for proposals | The proposal, or the deck that presents it |
| A job posting | The application |
| A grant form | The answers on it |
| What a tax preparer wants to see | The note and the papers you send them |

The request comes first because it does three things. It says which
evidence to pick: out of everything your records hold, what answers a
point of it. So it decides which claims are worth making. And at the end
it decides whether the output is finished.

It is evidence, of one thing: what was asked. Everything the other side
wants, on their date, in their words. It is never evidence that an answer
is true. "They need it live in 30 weeks" is on the request's page. "We
can do it in 30 weeks" needs a record of ours.

## 1. Put it in the brain before anyone writes a claim

Record the request as a file everyone who works on it can open: in a team
or household brain, the shared one. One line for each thing it asks,
**with the number the request gives it**, in its own words:

```markdown
---
type: reference
title: "The request for proposals"
description: What Larkmoor asked for in RFP 2026-14, as issued on 2026-10-05.
date: 2026-10-05
x-animamesh-points: ["4.2", "4.3", "5.2"]
sources:
  - { id: rfp, resource: "shared-drive:Pursuits/rfp-2026-14.pdf", title: "RFP 2026-14, issued 2026-10-05", x-animamesh-role: evidence, x-animamesh-read-at: 2026-10-05 }
---
# The request for proposals

- **4.2** Every address on the present site still works after launch.[^rfp]
- **4.3** The new site is live within 30 weeks of the start.[^rfp]
- **5.2** Relevant experience, with a client Larkmoor may call: 20
  points.[^rfp]

[^rfp]: RFP 2026-14, issued 2026-10-05
```

- A point is a list item that opens with its number, best in bold, a
  heading that opens with it (`### 4.2 Addresses`), or a row of a table
  whose first column is the number (headed Id, No, Ref, Requirement and
  the like). A heading with numbered points of its own below it
  (`### 4.1 Content` over `4.1.1`) only groups them.
- A number needs a dot or a letter in it (`4.2`, `Q3`, `L12`). When the
  request numbers its points 1, 2, 3, or not at all, give them letters
  (`Q1`, `Q2`) and say in the file that the letters are yours. A bare
  number cannot be named by a claim, and the check says so rather than
  pass over it.
- Each number once. A request that uses 4.1 in its text and again in an
  attachment needs two ids here (`4.1`, `B-4.1`).
- **Write down all of it.** A point you leave off the list is a point no
  check can miss for you. That includes what is easy to read past: a page
  limit, a form to attach, a condition that sounds like boilerplate. Read
  the list back against the document once it is written.
- **Then name the points** in the front matter, every one, in quotes:
  `x-animamesh-points: ["4.2", "4.3", "5.2"]`. That is what the last check
  counts. A date, an ISO number or a list of attachments in the same file
  is then no longer mistaken for something you were asked. Without that
  line the check still works, and it stops at every number it cannot place.
- When the other side answers a question or sends an addendum, that is a
  record of its own. A point it changes is edited here, with the new date.

## 2. Read it, each of you, and say what weighs most

Every person and every agent on the work reads the request itself, not
somebody's summary of it. Then, before drafting:

- **What do they care about most?** The points with the most weight, what
  is said twice, what would rule you out. Write it down as your reading,
  with your name on it: it is a judgment, and another reader may see it
  differently.
- **Which points can you answer from what you hold?** Go point by point
  and pick the records that answer it. You know which records are yours.
  The others do not. A record that answers no point can stay where it is,
  however good it is.
- **Which can nobody answer?** Say it now, while there is still time to go
  and find the evidence, or to decide not to bid.

`node <this skill>/scripts/answers.mjs <request>` prints the points with
the claims that answer each so far. On the first day everything is open,
and that is the work list.

## 3. Name the point in Serves

Each claim's `Serves:` line names the points it answers, by number, one by
one:

> - Serves: requirement 4.3, live within 30 weeks, and criterion 5.3,
>   approach.[^rfp]

- Never a range. "4.1 to 4.8" says the claim answers everything, which is
  how a missed point hides. The engine counts a range as nothing.
- Footnote the request after the numbers that are its own. A claim that
  also serves a second numbered list says so with a second footnote:
  "requirement 4.3 of the request,[^rfp] and B2 of the form.[^form]"
- Name a point when the claim is what you would say to the person who
  wrote it. That can be a no, or a yes with conditions, as long as the
  claim says plainly which: "we deliver in 46 weeks, not the 30 asked"
  answers 4.3. Leave the number off such a claim, and the last check calls
  the point missed when it was answered. Being about the same subject is
  not answering, and neither is saying that the point is still open.
- A claim that serves no point of the request may still be worth making.
  Say what it serves instead.

## 4. The last check, before it leaves

When the output is written and names its claims (`x-animamesh-claims`),
hold it against the request:

```bash
node <this skill>/scripts/answers.mjs <request> <output> [<output> ...]
```

| It says | It means | Do |
|---|---|---|
| `answered` | The output took a claim that names this point, and the claim has evidence under it. It may be a no: answered is not the same as met. | Read the output's words once as the person who asked. |
| `OPEN`, "would answer it" | You have the claim, and the output forgot it. | Put it in. |
| `OPEN`, "no evidence of ours under it" | A claim names the point and rests on nothing, or on the request itself. | Find the evidence, or say you do not have it. |
| `OPEN`, "speaks of it from Q11" | The output has a line on this point, resting on a claim that does not name it. | Read that claim. If it is your answer, also when it is a no, name the point on its Serves line and have its owner sign again. If it says the point is still open, it is. |
| `OPEN`, "no claim answers it" | Nobody noticed, or nobody said. | Answer it, or have a person leave it out. |
| `left out` | A named person decided, and said why. | Nothing. |
| `not counted` | Something in the request opens with a number, and it may be an ask. | If it is one, give it an id. Then name all the points in the front matter; the command prints the line to copy. |

An output kept in several files (a section each, a page that assembles
them) is all of them: name every one, or the points only a section
answers read as open.

It exits 0 when nothing was missed and 1 when a point is open. It exits 2
when it could not tell, which is not a pass: the request has no numbers
it can read, or has some it could not count, or an output it was given
cannot be read. A retired claim answers nothing.

**Leaving a point out is fine. Not knowing you did is the problem.** A
person decides, never an agent, and it is written where the output cites
the request:

```yaml
  - id: rfp
    resource: rfp.md
    x-animamesh-role: guidance
    x-animamesh-left-out:
      - { point: "4.7", by: human:priya, at: 2026-10-19, why: "it asks us for nothing; the price claim says design is not in it" }
```

- Write it only when that person said so: here, in this session, or in a
  message recorded as a source. An entry with no person or no reason does
  not count, and the point stays open.
- Quote the number. Unquoted, YAML reads `4.10` as 4.1.
- The reason is for your own side. Whether the other side should be told
  is a separate question: a requirement you cannot meet is usually better
  said than left for them to find.

The command reads numbers. It cannot tell whether a claim that names a
point really answers it. That is a question for the reviewer (`review.md`,
R6 and the last section).
