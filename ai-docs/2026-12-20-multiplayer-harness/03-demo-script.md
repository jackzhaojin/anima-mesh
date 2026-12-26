---
title: "Multiplayer harness: the demo, a map that draws itself"
date: 2026-12-23
author: claude-code (Opus 5.6), operator-directed
status: draft
---

# The demo, a map that draws itself

Rewritten 2026-12-23. The version before it (2026-12-22, in git) told the
story in panels of text; the operator found it wordy and hard to follow.
His direction for this one: a mind map, almost no words, evidence and
arguments seen flowing into claims and landing on the page they hold up,
not every page from all three people, a voice that says what is
happening, and a why and a what before any of it. About six and a half minutes.

What it shows: three people, each with their own brain and their own
agent, make one client deck, and every figure on it can be followed back
to a claim, a record and a person.

## How to read the picture

| Shape | Means |
|---|---|
| Sheet with an icon | a record: the evidence |
| White diamond | the argument: why that record lets you say it |
| Pill with a number | the claim |
| Colour | whose: Nora amber, Tomas blue, Priya violet, the client grey |
| Two colours on one pill | one person's claim on another person's evidence |

## Before the talk

To speak over it yourself, use the talk in clips: [05-talk-script.md](05-talk-script.md).

- `pnpm mesh-harness serve`, then `http://localhost:4600/stage` and **F**
  for full screen. It tells the newest scripted run that passed.
- Keys: **space** plays or pauses, **arrows** go a scene at a time, **V**
  voice, **B** music, **1 2** speed (the voice speaks at 1), **D** the
  deck.
- To talk over it yourself: **V** turns the voice off and the picture
  keeps the same timing. Pause whenever you like; the picture holds.
- The film is the backup: `pnpm mesh-harness record <run>` draws it frame
  by frame. The deck as a PDF: `pnpm mesh-harness pdf <run>`.
- The voice and the music are files in `test-harness/voice/`, never in
  git. Without them the demo plays silent, paced at 2.9 words a second.

For five minutes, start at `cast` (`?scene=cast`) and say the why
yourself. For three, play `idea`, `race`, `price` and `change`.

## The script

### why

Agents bury the team in pages; one number, and no way back to who said it.

> Say your team owes a client a proposal. Fourteen pages, a price, a date, and it's due Friday.
>
> Everybody has AI now, so everybody's agent starts writing. By lunch you have more pages than anybody can read.
>
> Then the client points at one number and asks, where did you get this?
>
> And nobody can tell them. Maybe a person said it. Maybe somebody's agent did.

### idea

A reactor nobody switches on over a "trust me, bro"; a claim, its evidence and its argument for the pumps that cool it: the power goes out, a year of monthly tests goes by, and either of two generators keeps the pumps turning; somebody checks it; a whole case, and then the same shape for a proposal.

> Nuclear power plants ran into this a long time ago. You can't switch on a reactor and say, trust me, bro.
>
> So they write it down, in three parts. A reactor stays hot after you shut it down, so the pumps that cool it can't stop. The claim is, if the power goes out, the pumps keep running.
>
> The evidence is the tests. Every month they start the backup generators and run them under load. And the argument is why that's enough. There are two, and either one can run the pumps by itself.
>
> Then somebody else goes through it and checks. It's a formal thing, it's called a safety case, and they've done it that way for decades.
>
> I wanted that for everyday work. Like a proposal.

### what

Three brains, a shared circle, claims crossing into it; then evidence, argument, claim.

> So I built AnimaMesh. Everybody gets their own brain. It's a folder of their notes and records, with an agent that can read it.
>
> Then the team shares one, and what you bring to it is claims.
>
> Same three parts. The claim is what you'd say to the client. The evidence is the record behind it. And the argument is why that record lets you say it.

### care

A ring only three people can close.

> And why have a few people do this? Because each of them knows something the others don't. If one person knew all of it, one person and one agent could write the whole thing.

### cast

Three people by what they hold; a garden turns into pages.

> So here's the team. Nora runs the account, so she knows the client. Tomas is the architect, and he's done two of these. Priya runs sales.
>
> The client sells garden tools, and they want their whole website rebuilt.

### site (page 3)

Nora's request log grows the bars; the dealer locator turns green.

> Let's start with what's wrong today. Nora's help desk has answered eleven hundred and forty requests on that site.
>
> The thing people keep tripping on is the dealer locator, two hundred and twelve times. So Tomas says, fine, we build that first.

### count (page 4)

14,000, then eleven sites stack to 20,000.

> The client counted fourteen thousand pages. Nora knows about eleven dealer sites nobody put on the list. So it's really twenty thousand.
>
> That whole page is hers, and that's normal. A page doesn't need all three of them.

### proof (page 5)

A letter becomes the quote.

> This one's all Priya. A client from last year said yes, have them call me, and she has it in writing.

### plan (page 6)

Two bars, a launch date, a season blocked out.

> Now the plan. Eighteen weeks to build, twelve to move the pages. And nothing launches March through May, because Nora knows that's their busy season.

### race (page 7)

Nora's agent finds that thirteen weeks do not fit in twelve; dealers take their share and it does.

> This next one is my favorite. The plan gives Tomas twelve weeks to move the pages. Then Nora's agent checks it against her records.
>
> The client's web team can only approve so many pages a week, and at that speed they need thirteen.
>
> Tomas had no way to know that. So it goes in as a claim, and the page asks the client for some help. Let the dealers approve their own pages.
>
> Now it's nine weeks, and it fits.

### launch (page 8)

3,900 addresses.

> Tomas moved thirty-nine hundred old addresses on his last launch, and every one of them still worked.

### team (page 9)

Ten and six people.

> Who does the work. Ten engineers, six content people, all on staff.

### price (page 10)

The price worked out: hours, blocks, days, rate, bar by bar.

> Page ten is the price, and on this one you want to see the math.
>
> On his last job, Tomas logged nineteen hundred and twenty hours for eighty components. That's twenty-four hours each.
>
> This client has three hundred of them. So that's nine hundred days, and Priya's rate card says twelve hundred a day.
>
> One million, eighty thousand. That's the first bar.
>
> Next, the pages. Nora's desk has opened six hundred and forty of them, and one in eight was built by hand. A script can't move those, so somebody has to. That's the second bar.
>
> Add the rest, and it's one million, four hundred and sixteen thousand euros.
>
> That's three people's records in one number. Ask about any part of it, and you end up at a document.

### gate

40% has nothing under it and is thrown out; a pay record bounces back into its brain.

> So what doesn't make it in? Say the agent writes, clients like you save forty percent. Nothing is holding that up, so it gets kicked out.
>
> Same thing if Priya's own pay shows up as evidence. That's hers, and it stays in her brain.

### fair (page 11)

Three awards, and this price among them.

> Is it a fair price? Priya has what three jobs like this went for, and it lands inside that range.

### asks (page 12)

Eight claims, eight rows.

> Then the eight things the client asked for, one by one.

### needs (page 14)

Three conditions.

> And the three things that have to hold for the date to work.

### summary (page 2)

Seven finished pages each send it one line.

> The summary goes in last, because it can only say what the other pages already back up.

### sign (page 13)

Three signatures; an agent's bounces off.

> Then they sign. Each person signs their own claims, and an agent can't do that for them.

### map

Every page, claim and record at once.

> Pull back, and this is the whole thing. Every page, every claim, and every record under it.

### change

23 turns to 27; the pulse runs down one claim to two pages; page 3 catches up.

> Next morning, one of Nora's records changes. Twenty-three open requests is now twenty-seven.
>
> And you can watch where that goes. One claim, two pages. The other twelve are fine.
>
> She updates it, signs it again, and the page catches up.

### deck

The fourteen pages, full screen.

> And this is what the client gets.

### matters

The brains around the deck; lights run back to each.

> That's the part I care about. You get what each person knows, and you never lose track of whose it was.

### ran

Outlines for what is made up, ticks for what ran; five runs of twenty dots, then the deck the best one wrote.

> So what ran here, and what's mocked up? The people, the client and the numbers are made up. The agents in this run follow a script, so it comes out the same every time. And I planted that forty percent.
>
> The checks are actual code, and the tracing is the same code my own brain runs on.
>
> I also ran it five times with actual models playing everybody. None of them has passed every check yet. The best one got nineteen out of twenty, and it wrote its own deck.

### close

The whole map draws itself once more, then makes room for a QR code to the repository, with the name and the address. It stays up while people ask questions.

> AnimaMesh is open source, and this demo is in the same repo. The QR code takes you there. Thank you.

## If someone asks

- **Who really uses claims, arguments and evidence?** The UK nuclear
  regulator expects that trail in a safety case, the UK CAA describes an
  air traffic safety case that way, and the US FDA recommends it for
  infusion pumps. Sources and limits: the
  [README](../../README.md#why-claims-arguments-and-evidence).
- **Is the reactor example how it is really done?** In outline. A reactor
  that is shut down
  [keeps making heat](https://www.nrc.gov/reading-rm/basic-ref/glossary/decay-heat.html).
  US design rules ask for backup power on the site that does its job even
  if one part of it fails
  ([10 CFR 50, Appendix A, Criterion 17](https://www.law.cornell.edu/cfr/text/10/appendix-A_to_part_50)),
  and US plants run each generator under load about every 31 days
  ([Watts Bar Unit 2, draft technical specification bases, B 3.8.1](https://www.nrc.gov/docs/ML1005/ML100550597.pdf)).
  Here it is cut down to one claim and two generators; plants differ, and
  "safety case" is the UK's and the IAEA's word more than the US
  regulator's.
- **What about Fukushima?** The generators started as they should, and
  then the tsunami flooded the rooms they were in
  ([NRC, 2015](https://www.nrc.gov/docs/ML1533/ML15334A330.pdf)).
  The tests were fine. The argument, that they would not all fail
  together, was not. That is why the argument is written down, where
  somebody can question it.
- **Is this a safety case, then?** No. It borrows the shape for ordinary
  work, and claims no standard.
- **What was scripted?** The people and agents in this run, so it plays
  the same every time. The made-up 40 percent was planted.
- **What is code?** The gate on what comes in, the figure check on every
  page, the signatures and the tracing. The tracing is the engine's
  (`okf lineage`); the gate and the figure check are the harness's.
- **How did the models do?** Five runs with the deck: 16, 18, 14, 18 and
  19 of 20 checks ([results](04-real-model-results.md)). The deck shown is
  the fifth run's, 12 pages, and the gate let it in. The check it missed:
  three of its pages still rest on a claims file as it was before the
  change. None of the three shows the number that changed.
- **What does the check not do?** It holds figures and dates to claims
  and records. It does not know whether a sentence is wise.
