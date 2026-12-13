# Markings

A marking limits who can see a concept outside this brain. A concept
marked `markings: [finance]` crosses a link to another brain only when
that link clears `finance`, whatever its `share:` grants say. With
several markings, the link must clear every one. Agents inside the brain
still read it. A dream keeps every marking with the content it guards.

## The page carries the union

- A page's `markings` cover the union of the markings of the notes it
  absorbed. The check counts every note retired into the page and every
  working or episodic note the page cites as `prior`, and fails when one
  of their markings is missing (D10).
- So any page that takes anything from a marked note carries its
  marking, and a marked note split across two pages marks both.
- Names must match exactly. A page may carry more markings than its
  notes, never fewer. A note may write one marking as a plain string
  (`markings: finance`); it counts as a one-item list.
- Never drop, rename or loosen a marking. `board-only` stays
  `board-only`, never `internal`, and `[family, health]` keeps both.

## Marked and unmarked notes in one topic

When some notes on a topic are marked and the rest are not, you have two
choices, and both pass the check:

1. The whole page carries the marking.
2. Split by note: the marked notes go to their own marked page, the rest
   to an unmarked page (`split-rule.md`).

Prefer the split when the marking would hide content that others need. A
marking on the whole page also stops its unmarked parts from crossing any
link that does not clear it. For example, an unmarked note shared with a
team brain through `share:` drops out of that team's view under a
`finance` page if the team's link does not clear `finance`. When none of
the notes is shared, nothing crossed a link before, and the whole page
can carry the marking.

Never move marked content into an unmarked page, quoted or reworded. The
check catches a marked note absorbed into an unmarked page, but it cannot
see marked text pasted into a page that never absorbed that note. That
part is on you.

An unmarked note may cite a marked one as `evidence`. The unmarked page
then keeps that citation, since the check needs every original the notes
cited (D8). Carry the citation and what the unmarked note itself said,
never more of the marked note's text.

## Never in the log or the closing message

`log.md` carries no marking, and neither does your closing message to the
person. Name a marking, never what it hides: "kept the `finance`
marking", not the amounts it covers.

The log entry links to the page by its title and path, and every note the
page absorbed points at that path. So give a marked page a plain title
and file name that name the topic, not the marked facts:
`topics/venue-budget.md`, not `topics/budget-cut-to-9500.md`.

## Leaving marked notes out of a pass

A person may exclude marked notes from a pass, for example on a brain's
first dream. `okf dream plan` makes that easy: it lists each candidate's
markings (`marked: finance`) and counts the marked candidates.

An excluded note stays exactly as it is: no `prior` entry on any page,
not retired, not edited. If a note you do absorb cites an excluded note
as `evidence`, the page keeps that citation (D8), and nothing of the
excluded note's text.

## Sharing goes the other way

`share:` is the other kind of marking: it grants, where `markings`
restrict. A union of grants would widen who can read, so never merge
`share:` the way you merge `markings`. Give a page only the `share:`
grants that every note it took in already had. When they differ, or you
are not sure, leave `share:` off, so the page stays inside the brain, and
name it under "Open" in the log entry. The check does not test `share:`,
so this is on you.
