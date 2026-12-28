---
name: claims
description: Write, convert, review and maintain an AnimaMesh claims file, where each claim is its own section with its evidence, its argument, its limits and what it serves. Use when asked what we may say for some purpose (an application, a proposal, outreach, a submission, a profile, a filing), to turn a table, list or older claims file into one section per claim, to add arguments to claims, to check whether claims and their arguments hold up, when a fact under a claim has changed or `okf lineage --flagged` names a claims file, when several people must review and sign off before something leaves, to check that an output answers every point of the request behind it, or when `okf claims plan` or an `animamesh/claim-incomplete` warning names a file. Also use before writing any output that leaves the brain and has no claims file under it yet. Not for logging or updating memory (that is plain evidence), folding notes into pages (the dream skill) or writing the output itself.
---

# Claims: one section per claim, each with its argument

A brain keeps three layers, and each has one job:

- **Evidence** says what is so. A fact, a record, a decision, a document.
  It is written for no purpose, so any piece of work can stand on it.
- **A claim** is one statement, made for one purpose. It needs an
  **argument**: why this evidence lets us say this, and how far it goes.
- **An output** (the email, the answer, the proposal) takes claims and
  argues nothing new.

The shape is borrowed from safety engineering, where an assurance case
ties every claim to evidence through a stated argument (the claims,
arguments, evidence pattern, and Goal Structuring Notation). Here it is
used at the size of one email or one filing. It is worth the effort where
being wrong is expensive or several people contributed: a return, a
proposal, an application. A quick note does not need it.

**It is for producing something, not for keeping memory.** Asked to log a
call, record a decision or update a fact, write the note with its date and
its source and stop: that is evidence, and it is complete. Do not write
claims for it, and do not offer to. The day somebody asks for something
built on it, come back here.

This skill is about the middle layer. In a claims file every claim is its
own section:

```markdown
## C1. The founder has explained this work to a room

- Evidence: Casey gave a 20 minute talk at Riverbend Makers Night on
  2026-08-04, to about 60 people.[^talks]
- Argument: a talk given in public, on a named night, is something a
  stranger can check, so it shows the work has been explained to people
  outside the company.
- Limits: one talk shows it has been done once, not that it is regular,
  so the wording is "has spoken", never "speaks often".
- Serves: Dana's ask for something we may point to when we introduce
  ourselves.[^ask]
```

The heading is the claim. **Evidence** is what the sources say, footnoted.
**Argument** is the step from that evidence to the claim. **Limits** is
where the claim stops. **Serves** is which part of the ask, or which rule,
the claim answers. `references/shape.md` has the exact grammar.

You do the writing and the judging. Code guides you before
(`okf claims plan`) and checks you after (`okf claims check`). The check
can say the shape is whole and that a rewrite lost nothing. It cannot say
an argument is a good one. That is the review, and a second agent does it.

## Four jobs

### 1. Write a new claims file

1. **Get the ask in words.** Who wants what, for which purpose, on which
   date. It becomes the `intent` source. If the other side set criteria
   (a request for proposals, a form, a posting), record that request in
   the brain first, one line per point with its number, where everyone on
   the work can read it (`references/request.md`). It is a `guidance`
   source, and its points are your work list.
2. **Find the evidence** in the brain: facts, records, decisions,
   documents. Read each one you will cite. If a fact you need is not
   written down anywhere, it is not evidence yet: ask the person, and
   record their answer as a source with them as `author`.
3. **Write one section per claim** (`references/shape.md`), each with its
   argument, limits and what it serves (`references/arguments.md`). Give
   every claim an id that will never change.
4. **Check, review, log, commit** (below).

### 2. Convert an older claims file

A numbered list with the claim in bold, a table with a row per claim, or
prose. `references/converting.md` has every step. The short version:
commit first so there is a "before"; keep each claim's words and its id;
keep every source, footnote, date and number; move what the old file said
into the Evidence, Serves and Confirmed lines; then write the Argument and
Limits, which are new and yours.

### 3. Review a claims file

A reviewer is an agent that did not write the file. Give it the file's
path and `references/review.md`, and nothing about how the file was
written, and not the brain's README, log or earlier reviews to read
first. It opens every cited source, judges each claim against the rubric,
and returns one verdict per claim: `holds`, `fix`, `narrow` or `cut`. It
edits nothing. The writer fixes what it found, and only the changed
claims are reviewed again. In Claude Code the reviewer is a subagent; in
any other tool it is a new session.

### 4. Maintain: keep claims good over time

The standing job, long after the file was written. A fact under a claim
changes, a person corrects what they said, a new output wants the same
claims, or two people have to say yes before something leaves.
`references/maintaining.md` covers it: what to do when the lineage flags
a claims file, how a changed claim loses its sign-off, how each person
signs for the claims that rest on their facts, and a worked example (a
joint tax return, two people, three outputs, one corrected fact).

## Finishing: check, review, log, commit

1. **Check.** `node <this skill>/scripts/check.mjs <bundle path>` (a git
   brain compares with HEAD, or with `--since <rev>` for an earlier
   commit; without git, pass `--baseline <a copy of the brain taken
   before>`). Fix what it names and rerun until it passes. Then read the
   result the way a person will:
   `node <this skill>/scripts/report.mjs <bundle path>` prints each claim
   with its tier, argument, limits, what it serves and who used it.
   Never commit a claims file that fails the check. When you changed a
   claim on purpose (job 4), a corrected number is not a loss: run it
   with `--shape`, which checks the shape alone.
2. **Review** (job 3). Fix, check again, review the changed claims again.
3. **Name the claims in the outputs.** An output that cites the claims
   file says which claims it took: add `x-animamesh-claims: [C1, C2]` to
   that source entry, and nothing else on it. Only what the output itself
   says it used. Never touch an output that is frozen (`immutable: true`,
   a decision, an event) or whose own stage says it left (sent, filed,
   published). The check's last rule says every id an output names is a
   claim.
4. **Hold the output against the request**, when there is one with
   numbered points: `node <this skill>/scripts/answers.mjs <request>
   <output> [<output> ...]`. It says which points the output answers and
   with which claims, which it forgot, and which a person left out on
   purpose. Nothing goes to a person as finished with a point still open:
   answer it, or ask them whether to leave it out, and write down who
   decided and why (`references/request.md`).
5. **Log.** One entry in `log.md` for the run: each file, how many
   claims, what was converted or added, who wrote the new lines and that
   they are not yet confirmed, and what the review found.
6. **Commit**, and push in a git brain.

## Rules that are never bent

- **An argument adds no fact.** It reasons from the evidence already on
  the Evidence line. If the step needs a fact that is not cited, stop:
  find the source, or ask the person, or narrow the claim.
- **Narrow the claim, never stretch the argument.** When the evidence
  shows less than the claim says, the claim changes. In a conversion you
  do not change a claim's words: you report it in the review and let the
  person decide.
- **An ask is not evidence.** A footnote to the ask belongs on the Serves
  line. A claim whose only support is "someone asked for it" reads
  unknown, and it should.
- **A point is left out by a person, never by you.** If the request asks
  something nobody can answer, say so plainly and ask. Never drop it
  quietly, and never stretch a claim to cover it.
- **Keep the sources as they are.** Never drop one, change one, or
  relabel one to make a check pass.
- **Ids are forever.** Outputs cite them. Never renumber. A retired claim
  keeps its id and says it is retired.
- **A person's yes covers what they saw.** A confirmation recorded on an
  old claim stays with the claim, word for word. An argument you just
  wrote is not confirmed by it. Say so in the file.
- **Markings only grow.** A claims file carries at least the markings of
  the marked evidence it quotes. Marked text never goes into an unmarked
  file or the log.
- **A shared brain rests on what every reader can open.** In a company,
  team or group brain, evidence is a file in that brain, a public page, a
  file in a store the members share, or a member's own statement recorded
  there. Never a member's own brain.
- **Ask first** before changing anything frozen (a decision, an event, a
  record marked immutable, an output already sent), anything marked
  `nda`, or who a file is shared with.

## Without the scripts

The scripts only find the engine and run `okf claims plan`,
`okf claims check`, `okf claims report` and `okf claims answers`. If they cannot, follow the
references by hand, then
ask the person to run the check wherever the engine runs for this brain
before anything is committed.

## When you finish

Tell the person, in a few plain lines: which file, how many claims, what
the check said, what the review found and what you changed because of it,
which claims the reviewer would cut or narrow, which points of the
request are still open or were left out, and that the arguments are
yours and wait for their yes. Show two or three of the claims in full so
they can judge the writing without opening the file.

## References

- `references/request.md`: writing down what was asked, reading it, and
  the last check that every point was answered or left out on purpose.
- `references/shape.md`: the grammar of a claim section, what counts as
  support, naming claims from an output, what the engine prints and
  checks.
- `references/arguments.md`: what an argument, a limit and a serves line
  are, with good and bad examples.
- `references/converting.md`: turning a list, a table or prose into
  sections without losing anything.
- `references/review.md`: the reviewer's rubric, its verdicts and what it
  hands back.
- `references/maintaining.md`: when evidence changes, sign-off by more
  than one person, and a worked example.
