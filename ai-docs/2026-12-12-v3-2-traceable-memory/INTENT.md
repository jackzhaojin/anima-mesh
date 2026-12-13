---
type: intent
title: "Intent: v3.2 traceable memory"
date: 2026-12-12
relates-to: [README.md, 01-upgrade-spec.md, 02-decisions.md, 04-build-plan.md]
author: claude-code (Opus 5.5), written from the operator's direction on 2026-12-12
status: agreed 2026-12-12; revised 2026-12-12 with the review fixes and the operator's new asks (02, R1 to R39)
---

# Intent: v3.2 traceable memory

What the operator wants from this release, and why, in their words where it
matters. The spec ([01-upgrade-spec.md](01-upgrade-spec.md)) says how; this
file says what it is for, so a later session can tell whether the build
still serves it.

## The ask

> We're giving a talk to AI Tinkerers and I want to advance the project a
> bit more with lineage, brain to brain, dreaming, and stuff. Also I have
> visions of deterministic and agentic goals of doing dreaming so lineage
> is maintained or even amplified. Facts might change over time as well,
> but sources of truth should always be dated.

The talk is a live demo at AI Tinkerers Columbus on 2027-01-04: 5 minutes
of show-the-build plus 4 minutes of questions. Its thesis is "whose agent
wrote this?": standards can sign a file, trace a run and tag a line of
code, but nothing records whose idea survived into a shared page, or keeps
that record when memory is compacted. v3.2 is the engine work behind that
thesis. The operator demos it on their own personal brain.

## What the operator wants

1. **Dreaming that keeps lineage, or adds to it.** A brain gets compacted
   ("dreamed") into fewer, better pages, and every line on a dreamed page
   still traces back to what it came from. A dream can also find and add
   missing evidence edges, so lineage comes out stronger than it went in.
2. **Agentic first.** "It should be agentic first... mostly an agentic
   process with code where it makes sense." The model does the writing and
   merging; code gives it guidance up front and checks the result after.
   "We need to determine stuff outside of the skill so it can be checked."
3. **A large, well-built dream skill with evals.** "A large one with lots
   of references... using the skill creator, make sure we create a really
   good skill." Quality is measured by agentic evals: "what's expected and
   what's good."
4. **Dated facts that can change.** Every source of truth carries a date.
   When a fact changes, the file is edited in place and keeps its history,
   including the previous value and its date. Claims built on the old value
   get flagged.
5. **No file sprawl.** "I don't love the idea of multiple files." Lineage
   and claims live in frontmatter and footnotes. The rule: each file has one
   common lineage, or else it should be split.
6. **OKF compliant.** Everything v3.2 writes passes the plain OKF profile.
7. **Optional, and it runs anywhere.** OpenTelemetry is "not forced, it
   should be an optional thing, just like everything else". Everything has
   to work on locked-down laptops that do not allow new executables.
8. **Existing brains upgrade cleanly.** "As long as the upgrade process is
   doable": every existing brain upgrades and is dreamable afterwards. The
   3.2 migration is opt-in, so a brain that only bumps its pin stays green
   (02, R8), and a brain tags its supporting notes before its first dream
   (02, R26).
9. **Brain to brain, both ways.** A person brain contributes to a company
   brain, and a company brain asks a person brain for work. (Scheduled as a
   v3.2.x patch after the tag.)
10. **Docs, incremental and updated.** The operator wants "incremental
    documentation as well as updating existing ones". Each work package
    updates the docs its change touches, in the same commit, and a full
    pass before the tag adds the new pages and brings the existing ones up
    to date (02, R29).
11. **The sample brain ships with the code and the skills.** "This is just
    a sample brain plus the code update and then all the skills and all
    that stuff." The release is the engine code, the skills, the sample
    brain and the docs together. The sample brain is part of the goal, not
    a side task (02, R30).
12. **Skills are what every brain uses, wherever it runs.** "The idea
    here is that, right, each brain, even if they run it locally or
    wherever, will use the skills." The engine ships the skills and
    installs them into each brain, and they still work on a locked-down
    laptop where their scripts cannot run (02, R18).
13. **One premium motion graphic that tells the upgrade story.** The
    operator wants "premium motion graphics... tell this upgrade in one
    good solid motion graphics that's not super long". The earlier docs
    used static images ("Before we had static images"), and planning made
    animated HTML artifacts in Claude; this film has to beat both ("not
    the cheaper motion graphics"). One short film, not several, and it
    never holds up the tag (02, R31; WP8).

## What good looks like

- A fact changes, the claim built on it flags, a dream keeps that flag, and
  the flag reaches whatever was built on it.
- A dreamed page passes `okf dream check`, and its evals show it is
  faithful, finds the facts the originals held, and cites sources that
  really support each sentence.
- The operator's own brain runs v3.2 before the talk, with a first real
  dream and before and after numbers. The dream comes after the tag
  (02, R28).
- A brain on a locked-down laptop, with no git and no network, can do all
  of it.
- The docs read as v3.2 once it is tagged: every package's commit updated
  the docs it touched, the new pages exist, and no existing page still
  describes the old behavior (02, R29).
- The sample brain in the engine shows every v3.2 feature, and a test
  loads it and checks each one (02, R30).
- Every brain that runs `export-local` has the engine's skills (`init`
  runs it when the roster has a hub), and an agent on a locked-down laptop
  can follow them without their scripts (02, R18).
- One short film tells the v3.2 story better than the earlier images and
  the planning animations, with every word and number on screen taken
  from the sample brain or real CLI output (02, R31).

## Not the goal

- Signing or watermarking content for detection outside the brain.
- Dreaming on a schedule in the cloud (later).
- Live telemetry export (later, and opt-in).
- Gating outward actions on claim tiers. Tiers are an honest, advisory
  report until identities can be signed.
