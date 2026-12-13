# v3.2 traceable memory: review fixes, docs and the film - Prompt Log

**Date**: 2026-12-12
**Stage**: 1
**Agent**: claude-code (Opus 5.5, Fable advisor)
**Project**: anima-mesh (public engine)
**Status**: Review fixes in 02, docs fixed forward; build not started
**Deliverable**: [02-decisions.md](./02-decisions.md), section "Review fixes and additions" (R1 to R39), and the docs edited to match

This continues the stage 0 log,
[prompt-log-2026-12-12-0](./prompt-log-2026-12-12-0-proposal-grilling-and-spec.md),
after the context was compacted. The same rules apply: the operator
dictates by voice, prompts are quoted as transcribed with the readings that
mattered noted, and private details (brain names, people, counts measured
on real brains) are left out of this public log. They are in `local-only/`
at the engine root, which git ignores.

---

### Prompt 7: Commit, push, compact

> Okay, go ahead and commit and push, and now compact.

-> Response: Committed the planning folder as f8e19e7 ("docs(ai-docs): plan
v3.2.0, traceable memory") and pushed it to `main`. The operator then ran
`/compact`.

---

### Event: the review results

Not a prompt. A review of the committed docs came back. Four reviewers read
them against the v3.1.0 code, each through one lens: leaks, consistency,
accuracy, and readiness for a fresh context. They raised 74 findings, 9 of
them blockers. Every finding maps to a fix in R1 to R39 or was fixed
directly in 02, and none was declined. Two reviewers disagreed on whether
the 3.2 migration should run in the same pass as the v0.3 steps; it was
settled as opt-in (R8). A few instance details had slipped into the first
version of the docs. None was a secret; they are generalized now (R33).
The raw findings, the map from each finding to its R item, and every
measured number stay in `local-only/`.

---

### Prompt 8: Docs, the sample brain, skills and a film

> All right. Now that we compacted, actually, let's add in some
> documentation as well. And then incremental documentation as well as
> updating existing ones in NMWeb Mesh. Make sure the goal is clear that
> we also need to update our sample brain, right? This is just a sample
> brain plus the code update and then all the skills and all that stuff.
> The idea here is that, right, each brain, even if they run it locally or
> wherever, will use the skills. So make sure that we update documentation
> as well. Yep, and I will want to create some maybe better than before.
> Before we had static images. This time we kind of want to have animated
> motion graphics that really tells a good story. And not the cheaper
> motion graphics. I think artifacts generated with my Claude Duet, but
> premium motion graphics. We don't need a lot, but we need to kind of
> tell this upgrade in one good solid motion graphics that's not super
> long, but yeah, just really tell the story. Okay, after you add that to
> AI Docs, we should maybe be okay.

Readings: "NMWeb Mesh" means AnimaMesh. "Claude Duet" is unclear in the
transcript; it is read as the animated HTML artifacts made in Claude during
planning, which the film must beat.

-> Response: Folded the asks into the review fixes and into
[INTENT.md](./INTENT.md) as wants 10 to 13:

- **A docs track (R29).** Every work package updates the docs its change
  touches in the same commit. WP6 is the full pass: new pages for
  dreaming, upgrading to v3.2 and telemetry, and the existing pages, the
  engine CLAUDE.md, the templates and test READMEs and the `brain-setup`
  skill brought up to date.
- **The sample brain in the goal (R30).** Code, skills, sample brain and
  docs ship together. WP6 extends `docs/sample-brain/` to show every v3.2
  feature, and `test/sample-brain.test.ts` asserts each one.
- **Skills in every brain (R18).** The engine ships its skills from
  `templates/skills/`, and `export-local` installs them into each brain
  with a stamp file. A skill must still work on a locked-down laptop,
  where the agent follows its references without the scripts.
- **The story film, a new WP8 (R31).** One premium motion graphic that
  tells the upgrade story and must beat the earlier static images, the
  v3.0.4 lineage film and the planning animations. It depends only on WP6
  and never gates the tag. R31 sets its shape: about 45 to 75 seconds, a
  short GIF cut and a still in the repo, the full master outside it. Two
  defaults are listed in 02 under "Needs the operator's eye": silent so
  the operator can narrate it live, and rendered locally with HyperFrames.

[GOAL.md](./GOAL.md) now says the release is code, skills, the sample
brain, docs and the film, with a part for each, so a fresh session cannot
read the sample brain or the skills as side tasks.

---

### Prompt 9: Fix forward

> Well, I committed and pushed. As long as we don't have anything super
> bad, let's just fix forward. Yeah, fix forward the add docs before we
> start building and let me know when we're ready.

-> Response: Fix forward means no rewrite of f8e19e7: the fixes land as
new edits on `main`. Wrote the binding list into
[02-decisions.md](./02-decisions.md) ("Review fixes and additions", R1 to
R38 plus R15a), then edited the spec, build plan, skill design, definition
of done, goal, README, INTENT and both prompt logs in place to match it,
one editor per file. The advisor's points changed four of the fixes:

- **No date comparison with a successor (R5).** An edge into an absorbed
  or replaced note never compares dates or times with its successor. The
  dream page's fresh `generated.at`, and a `date` that is the latest as-of
  of all it absorbed, would otherwise flag every dependent of an older
  note. Such an edge flags only "upstream changed via <successor>".
- **A separate rule id for the widened footnote check (R9).**
  `okf/footnote-source` stays exactly as in v3.1. Footnotes in a scoped
  file that declares no source ids get the new
  `animamesh/footnote-no-sources`, so the edit hook's filter neither hides
  v3.1 findings nor floods unmarked brains. Neither is an error.
- **One meaning of "frozen" (R15a).** Frozen is what `migrate` already
  never edits. Lineage's quiet rule is a separate test and is described in
  words.
- **The film appended as WP8 (R28, R31).** WP1 to WP7 keep their numbers
  and order, and the film never gates the tag.

The operator is told the build is ready once the edited docs agree with
each other and with the R-list. The build then starts from
[GOAL.md](./GOAL.md) in a fresh session.
