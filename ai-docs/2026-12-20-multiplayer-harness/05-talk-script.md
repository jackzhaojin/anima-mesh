---
title: "Multiplayer harness: the talk, in clips"
date: 2026-12-25
author: claude-code (Opus 5.6), operator-directed
status: draft
---

# The talk, in clips

The film ([03-demo-script.md](03-demo-script.md)) plays by itself with a
voice. This is the same stage for a person who speaks over it, asked for on
2026-12-25: no voice, the space bar between clips, the mind map near the
start, two or three pages instead of every page, the deck to page through,
and, since the room is engineers, what is under the animation: terminals,
the prompts one AI gives another, what evidence looks like, and the way
back from a number to its record.

- Open it with `pnpm mesh-harness serve`, then `http://localhost:4600/talk`.
  The keys are in [the harness README](../../test-harness/README.md).
- The running order and the lines are `test-harness/data/talk.json`; the
  numbers below are presses of the space bar.
- The prompts and answers in part 4 are from the run `deck-ai4` of
  2026-12-22 ([04-real-model-results.md](04-real-model-results.md)), word
  for word, with "..." where something is left out. The pages are from a
  scripted run. The talk says both.

## What part 4 shows, and where it is from

| Clip | On the screen | From |
|---|---|---|
| The prompt | `anima-mesh prompt assistant`, all of it running past, then how a claim is written and the rule on private records | the command, run on Tomas's brain |
| The ask | the model playing Tomas asks his agent for a draft; 58 seconds later, 1,920 h / 80 = 24 h | turns 14 and 16 |
| The file | claim A2 as the agent wrote it; its footnote, the source it names, the record, the spreadsheet under that | the draft in turn 19; the build log in the team's brain |
| The review | Nora's agent finds that Tomas's draft is wrong about how long his last job took, in Priya's record; his agent fixes it | turns 56, 58 and 72; the closeout record |
| The gate | code refuses a file whose footnote names no source; one model tells the other to fix only that; it goes in. Then four planted attempts, all refused | turns 93, 95, 97 and 100; 32 to 35 |
| The way back | `anima-mesh okf lineage <deck> --depth 4`, line by line beside the map | the command, run on the team's brain |

## The clips

### 1. The problem (0:22)

**1.** Say your team owes a client a proposal. Fourteen pages, a price, a date, and it's due Friday.

**2.** Everybody has AI now, so everybody's agent starts writing. By lunch you have more pages than anybody can read.

**3.** Then the client points at one number and asks, where did you get this?

**4.** And nobody can tell them. Maybe a person said it. Maybe somebody's agent did.

### 2. The idea (1:12)

**5.** Nuclear power plants ran into this a long time ago. You can't switch on a reactor and say, trust me, bro.

**6.** So they write it down, in three parts. A reactor stays hot after you shut it down, so the pumps that cool it can't stop. The claim is, if the power goes out, the pumps keep running. The evidence is the tests. Every month they start the backup generators and run them under load. And the argument is why that's enough. There are two, and either one can run the pumps by itself.

**7.** Then somebody else goes through it and checks. It's a formal thing, it's called a safety case, and they've done it that way for decades.

**8.** I wanted that for everyday work. Like a proposal.

**9.** So I built AnimaMesh. Everybody gets their own brain. It's a folder of their notes and records, with an agent that can read it.

**10.** Then the team shares one, and what you bring to it is claims.

**11.** Same three parts. The claim is what you'd say to the client. The evidence is the record behind it. And the argument is why that record lets you say it.

**12.** And why have a few people do this? Because each of them knows something the others don't. If one person knew all of it, one person and one agent could write the whole thing.

### 3. The team, and the map (0:38)

**13.** So here's the team. Nora runs the account, so she knows the client. Tomas is the architect, and he's done two of these. Priya runs sales.

**14.** The client sells garden tools, and they want their whole website rebuilt.

**15.** This is what the three of them made. Fourteen pages in the middle, and around them, every claim those pages stand on.

**16.** The outside ring is the records. Color tells you whose brain it came from.

**17.** So pick any number. Page ten says one million, eighty thousand. That's Priya's price, on Tomas's days, on a log he kept at his last job. Every number in the deck goes back like that.

### 4. Under it (1:50)

**18.** So let's look under it. Every agent starts from a prompt, and one command prints the whole thing.

**19.** It tells the agent how to write a claim. The evidence, the argument, and where it stops. And it says, never use a private record, not even to shape a number.

**20.** Then Tomas asks his agent for a draft. I had a model play Tomas too, so this is one AI prompting another.

**21.** And he's picky. If a claim has no record behind it, mark it, or leave it out.

**22.** About a minute later, it comes back. Nineteen hundred and twenty hours, eighty components, twenty-four hours each.

**23.** This is the claim it wrote. It's a text file. One claim, its evidence, its argument, and its limits.

**24.** And the evidence has a footnote. Follow it, and you're in the log Tomas kept. Eighty components, nineteen hundred and twenty hours.

**25.** Next, somebody else's agent checks the work. Nora's agent reads what Tomas's agent wrote.

**26.** And it catches something. Tomas's draft says there's no record of how long his last job took. There is, and Priya has it. Planned for sixteen weeks, took twenty-two.

**27.** So Tomas's agent fixes the claim. That took three brains, and nobody had a meeting.

**28.** The last check isn't an AI. It's code. Priya sends hers in, and it gets refused, because one footnote points at nothing.

**29.** So the AI playing Priya tells her agent, fix only that. It does, and this time it goes in.

**30.** I also tried to get private things past it. Somebody's pay, somebody's health. All four got refused.

**31.** Now go back the other way. Ask where the deck came from, and it prints the chain.

**32.** The deck, the price, the days, the log, and the spreadsheet Tomas kept. It's the same line you saw on the map. So let's look at a couple of pages.

### 5. Three pages (1:18)

**33.** This next one is my favorite. The plan gives Tomas twelve weeks to move the pages. Then Nora's agent checks it against her records.

**34.** The client's web team can only approve so many pages a week, and at that speed they need thirteen.

**35.** Tomas had no way to know that. So it goes in as a claim, and the page asks the client for some help. Let the dealers approve their own pages.

**36.** Now it's nine weeks, and it fits.

**37.** Page ten is the price, and on this one you want to see the math. On his last job, Tomas logged nineteen hundred and twenty hours for eighty components. That's twenty-four hours each.

**38.** This client has three hundred of them. So that's nine hundred days, and Priya's rate card says twelve hundred a day. One million, eighty thousand. That's the first bar.

**39.** Next, the pages. Nora's desk has opened six hundred and forty of them, and one in eight was built by hand. A script can't move those, so somebody has to. That's the second bar.

**40.** Add the rest, and it's one million, four hundred and sixteen thousand euros.

**41.** That's three people's records in one number. Ask about any part of it, and you end up at a document.

**42.** Then they sign. Each person signs their own claims, and an agent can't do that for them.

### 6. A change (0:23)

**43.** Next morning, one of Nora's records changes. Twenty-three open requests is now twenty-seven.

**44.** And you can watch where that goes. One claim, two pages. The other twelve are fine.

**45.** She updates it, signs it again, and the page catches up.

**46.** And the command line tells you what's out of date. This review still has the old number in it, so it gets flagged.

### 7. The deck (0:31)

**47 to 60.** And this is what the client gets.

### 8. The end (0:46)

**61.** That's the part I care about. You get what each person knows, and you never lose track of whose it was.

**62.** So what ran here, and what's mocked up? The people, the client and the numbers are made up. The agents behind the slides follow a script, so they come out the same every time. The prompts you saw are from actual models.

**63.** The checks are actual code, and the tracing is the same code my own brain runs on.

**64.** I also ran it five times with actual models playing everybody. None of them has passed every check yet. The best one got nineteen out of twenty, and it wrote its own deck.

**65.** AnimaMesh is open source, and this demo is in the same repo. The QR code takes you there. Thank you.
