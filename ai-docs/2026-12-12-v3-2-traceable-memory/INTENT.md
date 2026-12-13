---
type: intent
title: "Intent: v3.2 traceable memory"
date: 2026-12-12
relates-to: [README.md, 01-upgrade-spec.md, 02-decisions.md]
author: claude-code (Opus 5.5), written from the operator's direction on 2026-12-12
status: agreed 2026-12-12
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
   to work on locked-down company laptops that do not allow new
   executables.
8. **Existing brains upgrade cleanly.** "As long as the upgrade process is
   doable": every existing brain upgrades and is dreamable afterwards.
9. **Brain to brain, both ways.** A person brain contributes to a company
   brain, and a company brain asks a person brain for work. (Scheduled as a
   v3.2.x patch after the tag.)

## What good looks like

- A fact changes, the claim built on it flags, a dream keeps that flag, and
  the flag reaches whatever was built on it.
- A dreamed page passes `okf dream check`, and its evals show it is
  faithful, finds the facts the originals held, and cites sources that
  really support each sentence.
- The operator's own brain runs v3.2 before the talk, with a first real
  dream and before and after numbers.
- A brain on a company laptop, with no git and no network, can do all of
  it.

## Not the goal

- Signing or watermarking content for detection outside the brain.
- Dreaming on a schedule in the cloud (later).
- Live telemetry export (later, and opt-in).
- Gating outward actions on claim tiers. Tiers are an honest, advisory
  report until identities can be signed.
