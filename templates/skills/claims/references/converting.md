# Converting an older claims file

Older claims files come in three shapes: a numbered list with the claim in
bold and its support after it, a table with a row per claim, or prose. A
conversion changes the shape and adds the arguments. It changes nothing
else: not a claim's words, not a source, not a date.

## Before you start

1. **Find them.** `node <this skill>/scripts/plan.mjs` lists the
   `type: claims` files and their shape. A claims layer kept under another
   type (a table of claims in a fact file, a list in a note) is not
   listed: you find it by reading. Signs: it calls itself the claims, it
   has a row or item per statement with a source beside each, and outputs
   cite it.
2. **Make a "before".** In a git brain, commit or stash everything else
   so the file's last committed version is the one you are converting.
   Without git, copy the brain to a folder outside it and keep the path
   for `--baseline`.
3. **Read the whole file and every source it cites** that you can open.
   You cannot write an argument from a footnote label. A source too large
   to read whole is searched: look for what the claim says (its names,
   numbers and dates) and read around each hit. Keep a list of which
   sources you read, which you searched and which you could not open; it
   goes in your closing message.
4. **Check what you may touch.** A file that is frozen (immutable, a
   decision, an event) or marked `nda` is not converted without the
   person's yes. Outputs that cite the file are never rewritten here.

## The mapping

| The old file has | It becomes |
|---|---|
| The claim's sentence | The heading, after the id. **Word for word.** Drop only list or table markup, the bold and the closing stop. A cell too long for a heading, or with more than one sentence, still goes there whole, remarks included: the check compares the whole cell. |
| An id with a letter (a table's Id column: `A1`, `B3`) | The same id. Never renumber. |
| A bare number the outputs cite ("claims 1 to 4") | A letter that fits the file, then the same number: claim 3 becomes `H3`. |
| No id at all | A letter that fits the file, then 1, 2, 3 in reading order. |
| The source cell, or the footnoted sentences that state the facts | The `Evidence:` line: what those sources say, in the old file's own words, with every footnote kept. When the old row gives only footnotes, name each source in the words of its footnote definition or its title ("the certifications page"). Say what a source says only if you opened it and it says exactly that. |
| Sentences that already argue the claim or say how far it goes | The `Argument:` or `Limits:` line, in their own words. They are the old writer's, not yours. Split a sentence that does both. |
| A tag or column saying what the claim supports | The `Serves:` line. Keep the tag as written and spell it out from the file's own key. If the file has no key, keep the tag alone and say so in your closing message: do not guess what a tag stands for. |
| A person's confirmation (a tick, a date, a note) | A `Confirmed:` line, copied exactly, a question mark or a caveat included. An empty cell becomes `Confirmed: not recorded`. Never fill one in from a general statement elsewhere in the file. |
| Remarks in the row ("working notes", "optional if space is tight") | Kept on the line they qualify: a remark on a source stays with the evidence, a remark on use goes to Limits. |
| Group headings | Kept. Claims go one heading level below their group. |
| Everything else (the opening, how to use the file, lists of what cannot be claimed, footnote definitions) | Left exactly as it is. Reword a sentence only where it describes the old layout ("the table below"). Add a footnote definition only for a footnote you now use and the file did not define (the ask, on Serves lines). If two passages contradict each other, leave both and report it: resolving it is the person's call. |

Then add what is missing:

- **`Argument:`** for every claim that has none (`arguments.md`). This is
  the work.
- **`Limits:`** where the claim has an edge the old file did not state.
- **`Serves:`** from the ask as the file records it. If the ask is
  recorded too thinly to say which part a claim answers, say what the
  file says the claims are for, do not invent parts of an ask, and
  mention it in your closing message. If no source carries the `intent`
  role, the Serves line stands without a footnote: giving a source a role
  it did not have changes the lineage, and that is the person's call.

**A claim keeps the footnotes it had, and gets no new ones.** What a
claim rests on decides its tier. An argument that reaches for one more
source changes what the claim rests on, and can turn a sourced claim into
an unknown one. Argue from what was already cited. If the claim truly
cannot stand without another source, add it, and say so in your closing
message and in the log.

## Frontmatter

- Set `type: claims` if it was something else. The engine reads claim
  sections only in a claims file.
- Update `description` if it describes the old layout.
- Touch nothing else. `sources`, `date`, `markings`, `share`, `status`,
  `stale_after` stay as they were, and the check fails if any of them
  moves. A source that had no `id` gets one, so a footnote can name it.
- **`generated` and `verified`.** If the file carries no `verified`
  event, leave `generated` alone: it keeps naming who made the claims,
  the claims have not changed, and nothing that cites the file needs a
  re-read. Your lines are named in the note below and in the log. If the
  file does carry a `verified` event, that was a check of the old text
  and must not vouch for your arguments: set `generated` to you and now.
  The event stays in the file as history and stops counting, and the
  check fails if you do neither. Never remove or edit a `verified` event.
- Add a source only when an argument truly leans on something the file
  did not cite before, and footnote it.

## Say whose words are whose

A conversion mixes what a person stood behind with what you just wrote.
Keep them apart in the file itself, near the top:

> The claims and their confirmations are as recorded on 2026-08-06. The
> Argument, Limits and Serves lines were written by claude-code/<model>
> on 2026-09-02 and are not yet confirmed.

When the old file already argued some of its claims, say which lines are
carried over and which are new: "The arguments of C1 and C2 are Dana's,
from 2026-08-06. The Serves lines and the arguments of C3 to C5 were
written by ... and are not yet confirmed."

A `Confirmed:` line under a claim covers the claim's sentence. It never
covers your argument.

## When the evidence does not carry the claim

You will find claims the evidence does not quite reach. Do not fix them
by rewording the claim, and do not paper over them with a clever
argument. Write the argument the evidence does support, put the gap in
`Limits:` in plain words, and list the claim for the person in your
closing message. Narrowing a claim someone confirmed is their call.

Say what kind of gap it is without importing the detail: "the source
gives a month and no year", "the source is his own entry, not a
reviewer's". Whatever the file keeps out (amounts, other people's words,
anything marked) stays out of your Limits line too. A footnote on a
Limits line points at the record that sets the limit; it does not count
as support, so citing a contrary record there does not weaken the tier.

## Do not split while converting

A big file may want to be several files, one per purpose. That is a
different change with its own consequences: paths move and outputs point
at the old one. Convert in place first. Say afterwards that a split looks
right, and why.

## After

1. `node <this skill>/scripts/check.mjs <bundle path>` until it passes.
   K4 to K9 are the "nothing was lost" rules. If K5 names a claim, a
   footnote it had is now on another claim, or it leans on something
   weaker than before: give it back what it rested on. If K7 names a
   claim, its heading no longer says what the old file said: restore the
   words. If K8 names a date or a number, you dropped it: put it back
   where it was.
   The check counts and compares; it does not read, so a pass is not the
   review.
2. Review (`review.md`).
3. Name the claims in the outputs that say which they used. This is the
   one edit a conversion makes outside the claims file: add
   `x-animamesh-claims: [ids]` to the source entry that cites it, and
   leave the rest of that entry (its dates, its role) alone. In a draft
   you may also bring a footnote label that names claims by their old
   numbers up to the ids. Do not touch an output that is frozen:
   `immutable: true`, a decision or an event, or one whose own stage or
   status says it left (sent, filed, published).
4. Bring an index line or a description elsewhere that describes the old
   layout ("with a sign-off column") up to date. Nothing else in those
   files.
5. `validate` the brain: the file's warnings should be no more than
   before, apart from what the conversion was meant to fix.
6. One log entry for the run, naming each file. Commit.

## Worked example

Before, a table:

```markdown
| Id | Claim | Supports | Sources | Casey |
|---|---|---|---|---|
| H3 | Two weeks, a written report and a one-hour readout. | RECAP | [^outline] | yes 2026-07-29 |
| H5 | Five advisory days, 6,000 in all. | PRICE | [^rate] (rate as of 2026-07-01) | yes 2026-07-29 (proposal only) |
```

After:

```markdown
## H3. Two weeks, a written report and a one-hour readout

- Evidence: the scope the outline offered.[^outline]
- Argument: these are the terms the client already holds in writing, so
  the note may repeat them and changes none of them.
- Serves: RECAP, the ask to restate the shape of the audit.
- Confirmed: yes 2026-07-29

## H5. Five advisory days, 6,000 in all

- Evidence: the advisory day rate (rate as of 2026-07-01).[^rate]
- Argument: five days at that rate is the total. The record gives the
  rate. It does not give the number of days.
- Limits: that the work is five advisory days is in no record here; it
  is an estimate to confirm. The rate is as of 2026-07-01, and a later
  rate changes the total. Proposal only.
- Serves: PRICE, the price line of a proposal.
- Confirmed: yes 2026-07-29 (proposal only)
```

Every word of each claim is in its heading. Both ids, both footnotes,
all three dates and the number are still there. The arguments are new.

H5 shows the honest way to handle a gap. The claim says "five advisory
days" and no record says five. The argument does not invent a reason
("two weeks of research is five days"): it says what the record carries,
puts the gap in Limits, and the closing message lists H5 for the person.
