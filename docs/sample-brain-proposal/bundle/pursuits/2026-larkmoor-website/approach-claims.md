---
type: claims
title: "What we may say about how we would do the work"
description: "The claims the Larkmoor proposal makes about how Fernhill would do the work, one section each, with the evidence, the argument and who confirmed it."
date: 2026-10-15
generated: { by: codex/gpt-6, at: "2026-10-15T14:40:00-04:00" }
verified:
  - { by: human:tomas, at: "2026-10-15T17:30:00-04:00", note: "read A1 to A3 after the review fixes" }
  - { by: human:nora, at: "2026-10-16T09:20:00-04:00", note: "read A1 to A3; my agent's review is in this folder" }
sources:
  - { id: ask, resource: "Tomas, 2026-10-13: write down how we would do Larkmoor's work, each claim with what it rests on", author: human:tomas, x-animamesh-role: intent }
  - { id: rfp, resource: rfp.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-05 }
  - { id: launch, resource: /evidence/tomas/launch-procedure.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-03-01 }
  - { id: launch-day, resource: /evidence/tomas/port-wren-2025-launch-day.md, x-animamesh-role: evidence, x-animamesh-as-of: 2025-11-11 }
  - { id: content-log, resource: /evidence/tomas/port-wren-2025-content-log.md, x-animamesh-role: evidence, x-animamesh-as-of: 2025-11-20 }
  - { id: jobs, resource: /evidence/priya/rebuilds-delivered.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-15 }
  - { id: order, resource: "Tomas, 2026-10-13: I have led two rebuilds and built both the same way, the components first and the content after, because a page cannot be moved until the components it is made of exist; I have not run a job any other way", author: human:tomas, x-animamesh-role: evidence, x-animamesh-read-at: 2026-10-13 }
  - { id: lessons, resource: /library/2025-port-wren/lessons.md, x-animamesh-role: guidance, x-animamesh-as-of: 2025-11-20 }
  - { id: old-proposal, resource: /library/2025-port-wren/proposal.md, x-animamesh-role: prior, x-animamesh-as-of: 2025-06-02 }
  - { id: rule, resource: /decisions/2026/2026-10-06-each-signs-their-own-part.md, x-animamesh-role: guidance, x-animamesh-as-of: 2026-10-06 }
---

# What we may say about how we would do the work

What the Larkmoor proposal says about how Fernhill would do the work.
Each claim is its own section ([our
rule](../../decisions/2026/2026-10-06-each-signs-their-own-part.md)).

Tomas's agent wrote these on 2026-10-13 and fixed A1 and A2 on
2026-10-15, after [Nora's agent reviewed
them](2026-10-15-review-of-approach-and-estimate.md). The file is
Tomas's. A2 rests on his own word, and since the review it also rests on
a register Priya keeps: he has built it one way, and she has seen seven
jobs put together.

## A1. Every address on the old site is listed in a redirect map, tested before launch and again the day after

- Evidence: the launch procedure Tomas keeps requires a redirect map of
  every old address, with every entry tested before launch and again the
  day after.[^launch] On Port Wren's launch day all 3,900 old addresses
  answered and none returned an error.[^launch-day]
- Argument: the procedure says what we do, and the launch record shows
  it done on a real job, so Larkmoor can be told this as practice and
  not as an intention.
- Limits: the procedure as of 2026-03-01, and one launch of 3,900
  addresses. Larkmoor has more than three times as many pages.
- Reused: the sentence is from section 3 of our 2025 proposal, word for
  word.[^old-proposal] It may be reused because the procedure it
  describes is still the one in force.
- Serves: requirement 4.2, every address still works after launch.[^rfp]
- Confirmed: Tomas 2026-10-15

## A2. The components are built first and the content is moved after

- Evidence: Tomas has led two rebuilds and built both this way, because
  a page cannot be moved until the components it is made of
  exist.[^order] Of the seven rebuilds Fernhill has delivered since
  2021, five were built this way, and the two that overlapped the build
  and the content move ran five and seven weeks late.[^jobs]
- Argument: the architect knows why the order matters on the job, and
  the sales lead's register shows what happened across seven jobs when
  it was not kept. Neither is enough alone: he has built it one way, and
  she has not built it at all.
- Limits: the order is Tomas's judgment. The register counts seven jobs,
  the largest of 3,900 pages, and does not say why the two ran late. No
  content is moved until the build is finished, so a late build has no
  slack behind it.
- Serves: criterion 5.3, approach, and requirement 4.3, live within 30
  weeks.[^rfp]
- Confirmed: Tomas 2026-10-15; Priya 2026-10-15, for the register

## A3. In the first two weeks we run our scripts on a sample of 500 pages and report the share that has to be moved by hand

- Evidence: on the Port Wren job the share of pages that had to be moved
  by hand was planned at one in fifteen and came in at one in
  six.[^content-log]
- Argument: last time the share was more than twice the plan, and it
  drives both the price and the schedule, so we measure it on Larkmoor's
  own pages before the bulk of the work.
- Limits: 500 pages is a sample, and it is taken after the price is
  fixed. We have asked Larkmoor for a sample before the proposal is due
  and have no answer yet. It tells Larkmoor early; it does not change
  the price by itself.
- Serves: criterion 5.3, approach.[^rfp]
- Confirmed: Tomas 2026-10-15

[^launch]: Launch procedure, as of 2026-03-01
[^launch-day]: Port Wren, 2025: launch day
[^content-log]: Port Wren, 2025: the content log
[^jobs]: The rebuilds we have delivered, 2021 to 2026
[^order]: Tomas, 2026-10-13
[^old-proposal]: Proposal to Port Wren Ferries, as sent 2025-06-02
[^rfp]: The request for proposals, sections 4 and 5
