# Reviewing a claims file

You are the reviewer. You did not write this file, and you have not been
told how it was written. Your job is to say, claim by claim, whether the
claim holds on its evidence. You edit nothing.

The check (`okf claims check`) has already said the shape is whole. It
cannot read. You can.

## How to review

1. Read the file's `sources` and its opening, so you know the ask.
2. For **every** claim, open every source footnoted anywhere in its
   section (Evidence, Argument and Limits) and read what it says. When
   that source is a file in the brain, look at what it cites too, one
   step down. A source you cannot open (a private document, a page
   behind a sign-in, a described conversation) is noted as "not opened",
   and the claim is judged on what the file says about it.
3. Judge the claim against the seven questions below.
4. Give one verdict per claim, then a short summary.

**Read the file, its sources and what they cite. Nothing else first.**
Do not open the brain's README, its log, an earlier review or the
outputs before you have your verdicts: they tell you what someone else
concluded, and you are here to look for yourself. If something you come
across suggests a source is out of date, say so under the table; it is
not a verdict.

Do not skim. A file of sixty claims gets sixty verdicts. If you cannot
finish, say how far you got and which claims are unreviewed.

## The seven questions

| | Question | A "no" looks like |
|---|---|---|
| R1 | Does the evidence say what the Evidence line says it says? | The source gives a different number, date, name or verb; or says less. |
| R2 | Is every fact in the Argument on the Evidence line or in a footnoted source? | A detail the reviewer cannot find in anything cited. |
| R3 | Does the argument reason from the evidence to the claim, or only repeat one of them? | "Casey gave a talk" as the argument for a claim about a talk. A plain restatement is fine when the argument says it is one. |
| R4 | Is every strong word and every number in the claim carried by the evidence or earned by the argument? | "Regularly" on one event. "Leads" where the record says "joined". "All" where the source lists some. |
| R5 | Do the limits name the edges the evidence has: its date, its count, its scope, a weak source? | A rate, a price, a balance or a running count with no "as of". Working notes cited as if they were a record. (A total for a closed period, such as last year's wages, needs no date unless its source can be reissued.) |
| R6 | Does Serves name a real part of the ask, or a real rule? | "The application." A tag the file never explains. Something neither the ask nor a rule contains. (A part the ask plainly implies, such as a line of the return it asked for, is fine.) A numbered point the claim is only about, or says is still open. (A plain no, or a yes with conditions, does answer a point.) A range of points ("4.1 to 4.8"). |
| R7 | Does the file keep to its markings and its brain? | Detail from a source whose frontmatter has `markings:` that this file's `markings:` does not carry. In a shared brain (`brain.kind` in `animamesh.config.json` is `org`, `team` or `group`), evidence that only one member can open: another person's own brain, a private drive. |

For a converted file, one more. You know it is one when the request says
so, or when the file's opening says its claims were converted. The old
version is in git (`git show HEAD~1:<path>`, or the commit the request
names) or in the copy the request points to. If you cannot get at it,
skip R8 and say so.

| | Question | A "no" looks like |
|---|---|---|
| R8 | Is the claim's sentence the one the old version had, and is a recorded confirmation still worded as it was and still attached only to the claim? | A heading that quietly says more, or less, than the old row. A new argument presented as confirmed. |

## Verdicts

- **holds**: every question is a yes. Say nothing more.
- **fix**: something must change and the claim can stand once it has: a
  line under it, or a plain error in the claim itself (a wrong figure,
  date or name against its own source). Name the question and the change
  in one line: "R3: the argument repeats the evidence; say why a public
  talk counts as explained to a room."
- **narrow**: the evidence supports less than the claim says. Give the
  wording it does support.
- **cut**: the evidence does not support the claim at all.

When a claim carries a person's confirmation, changing its sentence
(a fix to the claim itself, a narrow, a cut) is that person's decision.
You say what you found and the writer takes it to them.

When you are unsure, the verdict is `fix`, with the question that
troubles you. A reviewer who passes what they did not check is worse
than none.

## What you hand back

A table, then at most five lines. "Sources opened" counts the distinct
sources the claims footnote: say how many you opened and why not the
rest. If the file says its claims carry confirmations and some have
none, say that under the table; it is not a verdict.

```markdown
| Claim | Verdict | Question | Why, and what to change |
|---|---|---|---|
| C1 | holds | | |
| C2 | fix | R3 | The argument restates the boundary. Say why a talk is not delivery. |
| C3 | narrow | R4 | One talk does not carry "regularly". The evidence supports "has spoken once". |
| C4 | fix | R2 | "The room was full" is in no source. Drop it, or record who said so. |

Reviewed 4 of 4. Sources opened: 3 of 4 (the call of 2026-06-28 is
described, not a file). 1 holds, 2 to fix, 1 to narrow. The most
important: C3, because the follow-up note uses it.
```

## What good looks like

**holds.** A restatement that says it is one:

> ## C3. The advisory day rate is 1,400
> - Evidence: the rate record, as of 2026-08-15.[^rate]
> - Argument: the claim restates the company's own record of its rate.
> - Limits: as of 2026-08-15. Quote the date with the number.
> - Serves: the price line of the proposal.

The record says 1,400 as of 2026-08-15 (R1). No new fact (R2). It says it
restates (R3). No strong word (R4). The date is named (R5). The price
line is a real part of the ask (R6).

**holds.** A step that goes further, and stops:

> ## C1. The founder has explained this work to a room
> - Evidence: Casey gave a 20 minute talk at Riverbend Makers Night on
>   2026-08-04, to about 60 people.[^talks]
> - Argument: a talk given in public, on a named night, is something a
>   stranger can check, so it shows the work has been explained to people
>   outside the company.
> - Limits: one talk shows it has been done once, not that it is regular,
>   so the wording is "has spoken", never "speaks often".
> - Serves: Dana's ask for something we may point to when we introduce
>   ourselves.[^ask]

**fix, R3.** The argument is the evidence again:

> - Evidence: Casey gave a 20 minute talk on 2026-08-04.[^talks]
> - Argument: Casey gave a talk about this work.

**narrow, R4.** The claim outruns the evidence:

> ## C1. The founder speaks regularly about this work
> - Evidence: Casey gave a 20 minute talk on 2026-08-04.[^talks]

**fix, R2.** A fact from nowhere:

> - Argument: the room was full and people stayed to ask questions.

**fix, R1.** The line and the source disagree. The Evidence line says
"to about 80 people" and the record says "about 60".

**fix, R5.** A number that moves, with no date:

> ## C3. The advisory day rate is 1,400
> - Evidence: the rate record.[^rate]

**fix, R6.**

> - Serves: the outreach.

## When you are asked about an output, not a claims file

Before something leaves, a person may ask whether it answers the request.
`okf claims answers <request> <output>` has already counted: every point
has a claim that the output took, or a person who left it out. It read
numbers. You read words. For each point:

1. Read the point in the request, then what the output says about it, as
   the person who wrote the request would.
2. Say one of: **answers it**, **answers part of it** (and which part is
   missing), **talks about it** (same subject, no answer), or **says
   nothing**.
3. For a point left out on purpose, say only whether the other side would
   notice, and whether they should be told. Leaving it out is not yours to
   overrule.
4. Then compare the request's file with the document it came from, when
   you can open it: a point nobody wrote down is the one no check finds.

A table with one row per point, then the two or three that matter most.

## After the review

The writer fixes each `fix`, runs the check again, and gives you only the
changed claims. `narrow` and `cut` go to the person with your wording.
The log entry records how many held, how many were fixed, and which were
left for the person.
