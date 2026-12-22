---
type: claims
share: [members]
title: "What we may say about the approach and the estimate"
description: "How Fernhill would do the Larkmoor work and what the work takes, every assumption a claim of its own, with the evidence, the argument and who confirmed it."
date: {{DATE}}
generated: { by: "{{ACTOR}}", at: "{{NOW}}" }
sources:
  - { id: ask, resource: "Tomas, {{DATE}}: write down how we would do Larkmoor's work and what it takes, every assumption a claim of its own", author: human:tomas, x-animamesh-role: intent }
  - { id: addendum, resource: addendum-1.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-21 }
  - { id: rfp, resource: rfp.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-05 }
  - { id: launch, resource: /evidence/tomas/launch-procedure.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-03-01 }
  - { id: launch-day, resource: /evidence/tomas/port-wren-2025-launch-day.md, x-animamesh-role: evidence, x-animamesh-as-of: 2025-11-11 }
  - { id: content-log, resource: /evidence/tomas/port-wren-2025-content-log.md, x-animamesh-role: evidence, x-animamesh-as-of: 2025-11-20 }
  - { id: build-log, resource: /evidence/tomas/port-wren-2025-build-log.md, x-animamesh-role: evidence, x-animamesh-as-of: 2025-11-20 }
  - { id: scripts, resource: /evidence/tomas/content-scripts.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-02-10 }
  - { id: museums, resource: /evidence/tomas/museums-2022-closing-note.md, x-animamesh-role: evidence, x-animamesh-as-of: 2022-11-04 }
  - { id: inventory, resource: inventory.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-21 }
  - { id: pages, resource: /evidence/nora/larkmoor-pages-opened.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-30 }
  - { id: log, resource: /evidence/nora/larkmoor-request-log.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-30 }
  - { id: first, resource: "Tomas, 2026-10-13: the locator and the manual pages are the first components I build", author: human:tomas, x-animamesh-role: evidence, x-animamesh-read-at: 2026-10-13 }
  - { id: day, resource: "Tomas, 2026-10-13: I count a day of work as eight hours", author: human:tomas, x-animamesh-role: evidence, x-animamesh-read-at: 2026-10-13 }
  - { id: order, resource: "Tomas, 2026-10-13: I have led two rebuilds and built both the same way, the components first and the content after, because a page cannot be moved until the components it is made of exist; I have not run a job any other way", author: human:tomas, x-animamesh-role: evidence, x-animamesh-read-at: 2026-10-13 }
  - { id: rule, resource: /decisions/2026/2026-10-06-each-signs-their-own-part.md, x-animamesh-role: guidance, x-animamesh-as-of: 2026-10-06 }
---

# What we may say about the approach and the estimate

What the Larkmoor proposal may say about how Fernhill would do the work
and what the work takes. An assumption is a claim like any other, so
each has a section of its own. A5 and A9 stand on two people's records.

## A1. Every address on the old site is listed in a redirect map, tested before launch and again the day after

- Evidence: the launch procedure Tomas keeps requires a redirect map of
  every old address, with every entry tested before launch and again the
  day after.[^launch] On Port Wren's launch day all 3,900 old addresses
  answered and none returned an error.[^launch-day]
- Argument: the procedure says what we do, and the launch record shows
  it done on a real job, so Larkmoor can be told this as practice and
  not as an intention.
- Limits: the procedure as of 2026-03-01, and one launch of 3,900
  addresses. Larkmoor has five times as many pages.
- Serves: requirement 4.2, every address still works after launch.[^rfp]

## A2. The components are built first and the content is moved after

- Evidence: Tomas has led two rebuilds and built both this way, because
  a page cannot be moved until the components it is made of
  exist.[^order] A picture or a download has no components, so the
  assets are moved while the components are built.[^scripts]
- Argument: the architect who would lead the work knows why the order
  matters, from the two jobs he has led from the first day to the launch.
- Limits: the order is Tomas's judgment, from two jobs built one way. No
  page is moved until the build is finished, so a late build has no
  slack behind it.
- Serves: criterion 5.3, approach, and requirement 4.3, live within 30
  weeks.[^rfp]

## A3. In the first two weeks we run our scripts on a sample of 500 pages and report the share that has to be moved by hand

- Evidence: on the Port Wren job the share of pages that had to be moved
  by hand was planned at one in fifteen and came in at one in
  six.[^content-log]
- Argument: last time the share was more than twice the plan, and it
  drives both the price and the schedule, so we measure it on Larkmoor's
  own pages before the bulk of the work.
- Limits: 500 pages is a sample, and it is taken after the price is
  fixed: Larkmoor gives no sample before the award.[^addendum] It tells
  Larkmoor early; it does not change the price.
- Serves: criterion 5.3, approach.[^rfp]

## A4. A web component takes about 24 hours to build and test

- Evidence: on the Port Wren job 80 components took 1,920 hours to build
  and test,[^build-log] which is 24 hours each.
- Argument: nothing has been built for Larkmoor yet, so the best figure
  we have is the one the architect measured on our last job.
- Limits: one job's average, over components that took from 6 hours to
  110. No hours were logged on the other rebuild he led.[^museums]
- Serves: requirement 4.4, a fixed price.[^rfp]

## A5. About one page in eight has to be moved by hand

- Evidence: every page our scripts could not move on the Port Wren job
  had been built by hand, outside a template,[^content-log] because the
  scripts have nothing to read on such a page.[^scripts] Of the 640
  pages of Larkmoor's site our desk has opened, 80 were built by hand:
  one in eight.[^pages]
- Argument: Tomas's records say which pages the scripts cannot move.
  Nora's record says how many of Larkmoor's pages are like that. Neither
  of them could have said this alone.
- Limits: her 640 are pages that needed fixing, not a sample. If it
  comes in at one in six, as at Port Wren, moving the pages is 429 days
  of work and not 350. The sample in the first two weeks measures it
  (A3).
- Serves: requirement 4.4, a fixed price, and requirement 4.3.[^rfp]

## A6. A content specialist moves 10 pages a day by hand, checks 175 pages a day that the scripts moved, and moves 1,000 assets a day

- Evidence: the content log for Port Wren records all three
  rates.[^content-log]
- Argument: they are measured on our last job, with the same scripts and
  the same kind of work, and not hoped for.
- Limits: one job's rates. In its first two weeks the team moved half as
  many pages a day as it did later.[^content-log]
- Serves: requirement 4.3 and requirement 4.4.[^rfp]

## A7. The work is 900 days of engineering and 420 days of content work

- Evidence: 300 components[^inventory] at 24 hours each (A4) is 7,200
  hours, 900 days of eight hours.[^day] Of 20,000 pages,[^inventory] one
  in eight by hand (A5) is 2,500 pages and 250 days; checking the other
  17,500 is 100 days; moving 70,000 assets[^inventory] is 70 days (A6).
  That is 350 days for the pages and 420 in all.
- Argument: it is arithmetic on Larkmoor's own count and the three
  claims above, and nothing else. No contingency was added.
- Limits: it moves with any of them, and most with the share of pages
  moved by hand.
- Serves: requirement 4.4, a fixed price, and requirement 4.3.[^rfp]

## A8. A design changed after its component is built is paid for twice

- Evidence: on the Port Wren job 9 of the 80 components were built a
  second time after the client changed a design.[^build-log]
- Argument: the price holds one build of each component, so Larkmoor
  should know what settles before the build and what it costs after.
- Limits: one job. Design is Larkmoor's under the request, and we have
  not seen it.
- Serves: requirement 4.7, design is Larkmoor's, and requirement
  4.3.[^rfp]

## A9. We build the dealer locator and the manual pages first

- Evidence: of the 1,140 requests Larkmoor's site has drawn, 212 were
  about the dealer locator and 187 about manuals that no longer
  match.[^log] Tomas has put both at the head of the build.[^first]
- Argument: they are what visitors trip over most, so they get the
  longest time to be tested and seen before the launch.
- Limits: first built, not first live: the whole site goes live once. The
  order is Tomas's decision; the reason for it is in Nora's log.
- Serves: criterion 5.3, approach.[^rfp]

[^launch]: Launch procedure, as of 2026-03-01
[^launch-day]: Port Wren, 2025: launch day
[^content-log]: Port Wren, 2025: the content log
[^build-log]: Port Wren, 2025: the build log
[^scripts]: The content scripts, notes of 2026-02-10
[^museums]: A museums rebuild, 2022: the closing note
[^inventory]: The size of Larkmoor's site, as of 2026-10-21
[^pages]: Larkmoor: the pages we have opened, to 2026-09-30
[^log]: Larkmoor: the request log, to 2026-09-30
[^first]: Tomas, 2026-10-13
[^day]: Tomas, 2026-10-13
[^order]: Tomas, 2026-10-13
[^rfp]: The request for proposals, sections 4 and 5
[^addendum]: Addendum 1: Larkmoor's answers, 2026-10-21
