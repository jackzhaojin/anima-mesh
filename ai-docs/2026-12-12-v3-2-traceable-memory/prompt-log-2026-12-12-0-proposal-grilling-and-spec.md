# v3.2 traceable memory: proposal, grilling and spec - Prompt Log

**Date**: 2026-12-12
**Stage**: 0
**Agent**: claude-code (Opus 5.5, Fable advisor)
**Project**: anima-mesh (public engine)
**Status**: Planning complete, goal ready
**Deliverable**: [README.md](./README.md) and the files it lists

The operator dictates by voice, so prompts are quoted as transcribed, with
the readings that mattered noted. Private details (brain names, people,
emails) are left out of this public log.

---

### Prompt 1: The ask

> using fable as your advisor and don't be afraid to use it! we have a
> bunch of capacity.
>
> we have a minor version upgrade and it's a big one, use /grill-me after
> reading the incoming ask, i might not know everything so i'll defer some
> answers. maybe limit to 12 questions.
>
> look into the two files i just exported as claude artifacts and as the
> goal, we're giving a talk to ai tinkerers and i want to advance the
> project a bit more with lineage, brain to brain, dreaming, and stuff,
> also i have visions of deterministic and agentic goals of doing dreaming
> so lineage is maintained or even amplified. facts might change over time
> as well, but sources of truth should always be dated as well

-> Response: Read the two exported artifacts (the feature-set proposal doc
and its animated explainer) and the operator's talk primer. Found the talk:
AI Tinkerers Columbus, 2027-01-04, a 5-minute live demo plus 4 minutes of
questions, proposal awaiting organizer review. Launched a six-reader code
map of v3.1.0 against the proposal (03-current-state.md). Asked round 1 of
the grilling (Q1 to Q6).

---

### Prompt 2: Round 1 answers

> Q4 - Yeah, [dreaming] I think has to be agentically first, but we should
> have maybe some deterministic capabilities built in to kind of do
> dreaming more consistently and give AI some guidance on how dreaming
> happens. But yeah, it is mostly an agentic process with code where it
> makes sense.
>
> i don't love the idea of multiple files, although frontmatter is probably
> what we have. I'm ok to have front matter to manage claim or lineage info
> but i guess each file by this design needs to have common lineage or
> else we should split the files, maybe that can be the rule
>
> don't worry about the demo as well, i'll show my personal brain. Open
> Telemetry is cool and worth doing, and we need to be OKF compliant
>
> answers i didn't mention agree with you

-> Response: Recorded Q1 and Q2 as yes, dreaming as agent-led with code
guidance and a code gate, the demo on the operator's personal brain,
OpenTelemetry in scope, and OKF compliance as a testable rule. The note on
files pulled two ways, so Q3 and Q5 were reopened as Q7 to Q9 (which files
go away, the split rule as a check, changed facts in one file).

---

### Prompt 3: Round 2 answers

> Question 7, I think I agree with you. As long as the upgrade process is
> doable, we do need to do an upgrade on the existing brain and make sure
> it's [dreamable] as well.
>
> We can [go] for question 8. I agree with your rule. That's fine. Yeah,
> I'm okay to kind of edit in place for sure for question number 9, as
> long as we keep a history, but I don't [want] a million files unless we
> really need it. If an evidence or a claim have to change, yeah, let's
> just change it, but [note its] previous [date].

-> Response: The code map finished. Read back the answers, listed five
corrections the code forced (footnote claims reverse a documented stance,
dreaming would silence lineage, the draft gate has no approval, a minor
cannot add errors to existing brains, credit cannot come from git), and
asked round 3 (Q10 to Q12).

---

### Prompt 4: Why not dream right now?

> Sorry, this is something I need to understand before we answer question
> 10. I guess I know dream has is there like a period we want to dream, but
> we already have a bunch of [data] in there already. ... what's
> preventing us from just dreaming right away, or compressing our current
> memory stuff or episodic memories. Yeah, I guess for question 11, Let me
> go with your recommendation for open telemetry. It's not a force, it
> should be an optional thing, just like everything else on this thing. We
> still need this to work on my various company laptops. It doesn't allow
> executable. However, we should have some integration with open telemetry
> once required. Again, not forced, but just an optional thing. Yeah, I
> think your recommendation A and B is fine. We're not doing any live
> things or anything like that.

-> Response: Nothing stops a dream today, but four things break: lineage
goes dark on absorbed notes, agents still read absorbed files, nothing
checks the result, and candidates are unreliable without tags. Gave the
sizes of the real brains (hundreds of files, hundreds of thousands of
words). Revised Q10 to put dream-safe lineage and dreaming first. Recorded
Q11 as yes and Q12 as (a) and (b), opt-in, files only.

---

### Prompt 5: Dreaming as a large skill with evals

> Yeah, I'm aligned to your stuff. I would like Dream to be a [skill], but
> a large one with lots of references and for code. And then also just
> kind of also have evals. This is where I think it's super cool to have
> agentic evals, on what's expected of and what's the what's good. And we
> do want good dreams in terms of testable large scale, again with
> references, subfiles, so that using the skills creator, make sure we
> create a really good skill. ... And okay, have dream check. Yes, we need
> to determine stuff outside of the [skill] so it can be checked. Anyways,
> it should be agentic first. ... Any final questions before we build with
> a goal?

> scale === skill, voice to text

-> Response: Wrote the spec, checked it with the advisor, and fixed what
the code contradicted (the Worker needs a redeploy; coverage checks must be
scoped because many sourced files have no footnotes; dream check needs a
no-git baseline; skill install is new work). Asked two final questions:
F1 (Worker redeploy) and F2 (the first real dream's commit policy).

---

### Prompt 6: Put it in ai-docs first

> The spec is good. Usually my projects I have this AI docs folder because
> it's never too late to start it.
>
> ai-docs/yyyy-mm-dd-slug - folder can be used to store this upgrade, maybe
> document things in separate files on my INTENT.md on the upgrade, and the
> actual upgrade spec, and other files you want, let's get those created
> first before we run the goal

> And then, yeah, then we might compact after between this and that. So
> yeah, make sure everything you need post-compaction or even new sessions
> written into AI docs. But yeah, we'll start a goal after we align on AI
> docs to basically follow the AI docs. And maybe definition of done should
> be written as a separate file with the same file. Anyways, we do need to
> have, if we run with a goal, right, maybe have a goal.md that specifies
> what the goal should be. ... do your best to kind of figure out how to
> make sure the goal is successful on the fairly new context window.
> Everything in your context window, again, that's worth anything should be
> written down.

-> Response: Took F1 and F2 as yes with "the spec is good". Created this
folder: GOAL.md, INTENT.md, DEFINITION-OF-DONE.md, the original proposal,
the spec, the decisions, the code map, the build plan, the dream skill and
eval design, and this log. Private rollout details went to the gitignored
`local-only/` folder at the engine root.
