# The dream page

You write one page per topic. This file is its shape: the frontmatter, the
date it carries, the body and the length. `okf dream check` enforces part
of it, and the rule ids below say which part. The rest is what makes the
page worth reading. `citing.md` covers `sources` and footnotes,
`markings.md` the markings, `dates-and-history.md` the history.

## The frontmatter

- `type`: the absorbed notes' type. Under the usual memory layout every
  supporting note is `type: reference`, so the page is too. If the notes
  differ, use the type most of them share, and name that choice in the
  log entry.
- `title`: the topic, in plain words.
- `memory-layer: semantic`. This is what makes it a dream page. A concept
  that carries any `memory-layer` is never a source of truth by its type,
  and `okf dream plan` never offers a semantic page to a later dream.
- `date`: the latest as-of among the absorbed notes. See "The date".
- `generated: { by, at }`: yours, never a note's.
  - `by` names you as an actor: the agent and the model, with no spaces,
    for example `claude-code/claude-opus-5-5`. The check fails a value
    that is not an actor (D6).
  - `at` is now: an RFC 3339 date-time with an offset, such as
    `"2026-12-12T09:30:00-05:00"`. It must be later than the
    `generated.at` of every note the page absorbed, so a copied one fails
    (D5). Write the full time: validate warns on a date alone
    (`okf/datetime-precision`).
- No `verified`. The page is new text, unverified until someone checks
  it. A note's `verified` covered the note's words, not yours: never copy
  it.
- `sources`: a `prior` entry for each absorbed note, an `evidence` entry
  for each original the notes cited, and `guidance` where a rule or style
  doc shaped the page (`citing.md`; D7, D8, D9, D12, D12a).
- `markings`: at least the union of the absorbed notes' markings (D10,
  `markings.md`).
- `share`, if any: only the grants every absorbed note already had, never
  their union (`markings.md`).
- `x-animamesh-history`: every entry of every absorbed note, with the same
  `as_of` and `was`, merged oldest first (D11, `dates-and-history.md`).

## The date

The page's `date` is its as-of. It is the latest as-of among the notes it
absorbed, written `YYYY-MM-DD`. Work it out in this order:

1. If any absorbed note carries a `date`, take the latest one. Compare
   dates as written, with no time-zone math; for a date-time, use its
   date part. A month alone (`2026-11`) is not a date.
2. If none carries one, take the latest date migration would infer for
   them. For each note, that is the ISO date at the start of its file
   name (`2026-11-04-agenda-draft.md` gives `2026-11-04`), else the date
   part of its `generated.at` as written. Add
   `x-animamesh-date-inferred: true` next to the `date`.
3. If the date you took was itself inferred (the note it came from
   carries `x-animamesh-date-inferred: true`), the page carries that flag
   too. Only a person who confirms a date removes the flag.
4. If nothing gives a date, leave `date` off and name the gap under
   "Open" in the log entry. Never invent one.

The latest date also keeps the history valid. Every history entry's
`as_of` must be earlier than the page's `date`, or validate warns
(`animamesh/history`).

## The body

Write it for an agent that reads only this page, in this order:

1. A top heading, `# <title>`.
2. What the topic is, in a sentence or two.
3. What was decided.
4. What is still open.
5. The facts, under short headings by sub-topic.

An agent that reads only the first parts should be able to say what the
topic is, what was decided and what is still open.

Read the notes in date order before you sort. A question one note raised
and a later note settled is decided, not open: it goes under what was
decided, with the date it was settled. "Still open" lists only what no
note answers, so an agent can act on that list as it stands.

Every claim is a sentence with a footnote, `[^id]`, where `id` is one of
the page's own `sources[].id` (D9). That holds in every part: a decision
cites the note that records it, and an open question cites the note that
raised it. The engine reads a footnote as part of the sentence whose stop
it sits next to, so in "The cap is 9,500. It was 8,000.[^budget]" the
first sentence has no footnote and no lineage. Write "The cap is 9,500;
it was 8,000.[^budget]", or footnote both. `citing.md` has the details.

One page holds one topic. On a dream page, validate warns
(`animamesh/split-candidate`) when the claims fall into two or more groups
of two or more claims each, whose sources never meet. Sources meet when
one sentence cites both, when one cites the other, or when they point at
or cite the same concept or document. A group whose claims cite only
absorbed notes does not count. A page that draws the warning holds two
topics: write two pages (`split-rule.md`).

End the page with one definition line per footnote id, a short label in
plain words, such as `[^budget]: Budget notes, 2026-10-28`. The check
reads only the footnotes in sentences, but a person needs the labels.
Never put these under a heading named "Citations": validate reads that as
the old OKF v0.1 form and warns.

Every fact comes from an absorbed note or an original, with the value and
the date they gave it. Shorten the words, never the facts: every number,
date, name, decision and reason stays. A fact that changed keeps both
values with their dates, and you may name the change under what is still
open (`dates-and-history.md`).

## Length

A dream page is what the brain remembers about a topic, not a copy of its
notes. Aim for at most half the body words of the notes it absorbs: the
plan prints their words, and your log entry records both counts. Notes
repeat themselves (drafts, recaps, follow-ups), so half is usually easy
once each fact is said once. Get there without losing a fact:

- **Say each fact once**, with its latest value. A fact that several
  notes repeat is one sentence with one footnote to the note or original
  that states it best. A value that changed keeps both values with their
  dates (`dates-and-history.md`).
- **Keep the result, not the process**: the final outline, not each draft
  of it; what was decided and the reason, not the discussion; what is
  still open and who owns it.
- **Drop what carries no fact**: greetings, thinking aloud, context every
  note restates, boilerplate, and to-dos that were done (one line says
  they were done, if that matters).
- **One place per fact.** The opening names the topic in a sentence; it
  never restates what "Decided" says, and a fact under "Decided" is not
  repeated under a sub-topic.
- **Provenance lives in the footnotes and `sources`.** Never retell who
  wrote which note, who reviewed what or when a plan was drafted, unless
  that date or person is itself a fact the topic needs.
- **Short forms**: lists over paragraphs, one claim per sentence, the
  fewest words that keep it exact:

  > Before (33 words): "We agreed to buy the two new kilns from Hearthline
  > and have them installed in the back studio before the spring open day,
  > so the classes can use them from the first week."
  >
  > After, under "Decided" (19 words): "Two new Hearthline kilns go into
  > the back studio before the spring open day, for classes from week one."

  Every fact survives: what, how many, from whom, where, by when and for
  what.

Count before you log: the notes' body words against your pages' body
words. Aim a little under half, so a later edit does not tip it over.
Over half, cut in this order until you are under, and recount after
each:

1. **Chatter**: opinions and reactions that decided nothing (who liked
   or disliked what, who worried about what). The decision they led to,
   and the reason the note gives for it, stay. Advice stays advice: "Pia
   suggests keeping the raku evening class" is not "the raku evening class
   stays" until a note records it as decided, and a shorter sentence never
   turns one into the other.
2. **Process**: who wrote, checked, measured or reviewed what, and how a
   number was worked out, unless that is itself a fact the topic needs.
3. **Superseded values**: one short line per changed value ("the class
   fee is 45, down from 60"), never the old version in full.
4. **What the page already says**: a number a reader can work out from
   numbers on the page (a difference, a total, "over by"), and a fact
   that appears twice.
5. **Wording**: the fewest words that keep each fact exact.

A page still over half after all five has kept something twice or kept
a draft; find it. Under half with a fact missing, put the fact back: a
number, date, name, decision, reason or open question is never the price
of a shorter page.

The whole file, frontmatter included, stays under 12000 characters. That
is where the engine cuts a file that an agent reads through its `reads:`
list, and the cut counts the frontmatter too. Each absorbed note adds a
`prior` entry, so a big topic reaches the cap sooner than its body
suggests. Check with `wc -m <page>`; the check fails a page past the cap
(D16).

Tighten first. A page that still runs longer is split by sub-topic into
two or more pages (`split-rule.md`). Never drop a fact to make a page
fit.

## A complete example

A fictional workspace: four notes in `notes/workshop/` about a customer
workshop, dreamed into `topics/spring-workshop.md`.

- `2026-10-14-venue-call.md` (episodic): the call with the hall manager.
  It cited the call transcript, and the hall's rate card as of
  2026-10-01.
- `2026-10-28-budget.md` (working, `markings: [finance]`): it cited the
  rate card as of 2026-10-01 and the hall's catering quote in the
  document store. Its budget cap changed in place, so it carried one
  history entry.
- `2026-11-04-agenda-draft.md` (working): the plan for the two days.
- `2026-11-18-feedback.md` (episodic): Ada Moss's decisions. It cited the
  rate card as of 2026-11-15, after the hall raised the rate.

None of the notes had a `share:` grant, so no linked brain could read
them, and marking the whole page hid nothing (`markings.md`).

```markdown
---
type: reference
title: Spring workshop at Quillmere Hall
memory-layer: semantic
date: 2026-11-18
markings: [finance]
generated: { by: claude-code/claude-opus-5-5, at: "2026-12-12T09:30:00-05:00" }
x-animamesh-history:
  - { as_of: 2026-10-21, was: "Budget cap 8,000" }
sources:
  - { id: call, resource: ../notes/workshop/2026-10-14-venue-call.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-10-14 }
  - { id: budget, resource: ../notes/workshop/2026-10-28-budget.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-10-28 }
  - { id: agenda, resource: ../notes/workshop/2026-11-04-agenda-draft.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-04 }
  - { id: feedback, resource: ../notes/workshop/2026-11-18-feedback.md, x-animamesh-role: prior, x-animamesh-as-of: 2026-11-18 }
  - { id: transcript, resource: /records/2026/2026-10-14-venue-call-transcript.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-14, last_modified: "2026-10-14T16:00:00-04:00" }
  - { id: rate-now, resource: /facts/venues/quillmere-rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-11-15, last_modified: "2026-11-18T11:00:00-05:00" }
  - { id: rate-then, resource: /facts/venues/quillmere-rate.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01, last_modified: "2026-10-14T16:00:00-04:00" }
  - { id: quote, resource: "docstore:Events/quillmere-quote-2026.pdf", x-animamesh-role: evidence, x-animamesh-read-at: 2026-10-27 }
  - { id: style, resource: /house/event-style.md, x-animamesh-role: guidance, x-animamesh-as-of: 2026-09-01 }
---

# Spring workshop at Quillmere Hall

A two-day customer workshop at Quillmere Hall in March 2027, for up to
40 people.[^feedback]

## Decided

- It starts on 2027-03-17, the later of the two free slots.[^feedback][^transcript]
- It keeps to 40 seats, all the main room holds.[^feedback][^transcript]
- Day one is talks and day two is hands-on labs.[^agenda]

## Still open

- Who caters: the hall's quote is the only one so far.[^feedback][^quote]
- Whether the talks are recorded.[^feedback]
- The budget still prices the room at 900 per day, the rate before
  2026-11-15.[^budget][^rate-then]

## Venue

- Ravi Lund, the hall manager, offered two-day slots starting on
  2027-03-10 or 2027-03-17.[^call][^transcript]
- The main room seats 40.[^transcript]
- Room hire was 900 per day when the hall was first called.[^rate-then]
- It has been 1,050 per day since 2026-11-15.[^rate-now]

## Money

- The budget cap is 9,500; as of 2026-10-21 it was 8,000.[^budget]
- The budget counts two days of room hire at 900 per day: 1,800.[^budget]
- The hall quoted catering at 32 per head per day.[^quote]

## Program

- Breaks last 30 minutes.[^agenda]
- Each day ends at 16:00.[^agenda]

[^call]: Venue call notes, 2026-10-14
[^budget]: Budget notes, 2026-10-28
[^agenda]: Agenda draft, 2026-11-04
[^feedback]: Ada Moss's feedback, 2026-11-18
[^transcript]: Venue call transcript, 2026-10-14
[^rate-then]: Quillmere rate card, as of 2026-10-01
[^rate-now]: Quillmere rate card, as of 2026-11-15
[^quote]: The hall's catering quote, read 2026-10-27
```

What to notice:

- `date` is 2026-11-18, the feedback note's date, the latest of the four.
- `generated` names the dreamer and the time of writing, later than every
  note's `generated.at`.
- The one history entry is the budget note's, word for word.
- Each note has a `prior` entry carrying its `date` as its as-of.
- The rate card appears twice, once per as-of the notes relied on.
  `rate-then` keeps the old as-of, so "fact changed since cited" still
  shows on the page, and it is listed after `rate-now` (`citing.md` says
  why).
- `last_modified` on each in-bundle edge carried from a note is that
  note's snapshot, and the quote keeps the budget note's read date
  (`citing.md`).
- `style` is `guidance`: it shaped how the page is written, and needs no
  footnote.
- Every `prior` and `evidence` entry has at least one footnote, so
  validate finds no uncited source.
- The agenda claims cite only the agenda note. That group of claims holds
  no original, so it does not make the page a split candidate.
- The changed rate is named under "Still open". The page does not move
  the budget to the new rate: that is a separate, checked edit.
- The file is about 3,100 characters, well under the cap.
