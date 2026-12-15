---
type: claims
title: "What the work takes"
description: "Every assumption behind the work of the Larkmoor rebuild, one section each: where it comes from, why it may be used, how far it goes and who confirmed it."
date: 2026-10-15
generated: { by: codex/gpt-6, at: "2026-10-15T15:05:00-04:00" }
verified:
  - { by: human:tomas, at: "2026-10-15T16:50:00-04:00", note: "read E1 to E5 after the review fix" }
  - { by: human:nora, at: "2026-10-16T09:25:00-04:00", note: "read E1 to E5; my agent's review is in this folder" }
sources:
  - { id: ask, resource: "Tomas, 2026-10-13: write down every assumption behind the work, each as a claim of its own, so the other two can check it", author: human:tomas, x-animamesh-role: intent }
  - { id: rfp, resource: rfp.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-05 }
  - { id: inventory, resource: inventory.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-05 }
  - { id: build-log, resource: /evidence/tomas/port-wren-2025-build-log.md, x-animamesh-role: evidence, x-animamesh-as-of: 2025-11-20 }
  - { id: content-log, resource: /evidence/tomas/port-wren-2025-content-log.md, x-animamesh-role: evidence, x-animamesh-as-of: 2025-11-20 }
  - { id: scripts, resource: /evidence/tomas/content-scripts.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-02-10 }
  - { id: museums, resource: /evidence/tomas/museums-2022-closing-note.md, x-animamesh-role: evidence, x-animamesh-as-of: 2022-11-04 }
  - { id: pages, resource: /evidence/nora/larkmoor-pages-opened.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-30 }
  - { id: regional, resource: /evidence/nora/larkmoor-regional-sites.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-06 }
  - { id: per-component, resource: "worked out from Tomas's build log: 1,920 hours for 80 components is 24 hours a component", x-animamesh-premises: [build-log], x-animamesh-confirmed: { by: human:tomas, at: "2026-10-14T16:30:00-04:00" } }
  - { id: work-sum, resource: "worked out: 300 components at 24 hours, and 14,000 pages and 49,000 assets at the rates in the content log with one page in eight by hand", x-animamesh-premises: [inventory, build-log, content-log, pages], x-animamesh-confirmed: { by: human:tomas, at: "2026-10-15T16:40:00-04:00" } }
  - { id: rule, resource: /decisions/2026/2026-10-06-each-signs-their-own-part.md, x-animamesh-role: guidance, x-animamesh-as-of: 2026-10-06 }
---

# What the work takes

Every assumption behind the work of the Larkmoor rebuild. Each is its
own claim: where the number comes from, why it may be used here, how far
it goes, and who confirmed it ([our
rule](../../decisions/2026/2026-10-06-each-signs-their-own-part.md)). An
assumption is a claim like any other.

Tomas's agent wrote these on 2026-10-13 and fixed E3 on 2026-10-15,
after [Nora's agent reviewed
them](2026-10-15-review-of-approach-and-estimate.md). The file is
Tomas's: the hours and the rates are from the logs he kept. E1 is
Larkmoor's own count, and E3 stands on two people's records, his and
Nora's. The price and the date are not here. They are
[Priya's](price-claims.md), worked out from E5.

## E1. The site is 14,000 pages, 300 web components and 49,000 assets

- Evidence: Larkmoor's inventory, attachment B of the request, counts
  14,000 pages, 300 web components and 49,000 assets.[^inventory]
- Argument: it is Larkmoor's own count and the only one there is, so the
  estimate starts from it.
- Limits: as counted on 2026-10-05. It does not list the eleven regional
  sites our desk supports,[^regional] and we have asked whether they are
  in scope. If the count changes, so do the price and the date.
- Serves: requirement 4.4, a fixed price, and requirement 4.3, live
  within 30 weeks.[^rfp]
- Confirmed: Tomas 2026-10-15

## E2. A web component takes about 24 hours to build and test

- Evidence: Tomas's build log for Port Wren shows 80 components took
  1,920 hours to build and test,[^build-log] which is 24 hours
  each.[^per-component]
- Argument: nothing has been built for Larkmoor yet, so the best figure
  we have is the one the architect measured on our last job.
- Limits: one job's average, over 80 components that took from 6 hours
  to 110. No hours were logged on the other rebuild he led.[^museums]
  Nobody here has seen Larkmoor's designs.
- Serves: requirement 4.4, a fixed price.[^rfp]
- Confirmed: Tomas 2026-10-15

## E3. About one page in eight has to be moved by hand

- Evidence: on the Port Wren job every page the scripts could not move
  had been built by hand, outside a template,[^content-log] and the
  scripts cannot read such a page.[^scripts] Of the 640 pages of
  Larkmoor's site that our support desk has opened, 80 were built by
  hand: one in eight.[^pages]
- Argument: Tomas's records say which pages the scripts cannot move.
  Nora's record says how many of Larkmoor's pages are like that. Neither
  of them could have said this alone.
- Limits: her 640 pages are the ones that needed fixing, not a sample of
  the whole site, and campaign pages are over-counted among them. The
  sample in the first two weeks measures it (approach claim A3). A page
  moved by hand takes more than seventeen times as long as one the
  scripts move, so the price and the date are sensitive to it.
- Serves: requirement 4.4, a fixed price.[^rfp]
- Confirmed: Tomas 2026-10-15; Nora 2026-10-15, for the count of pages

## E4. A content specialist moves 10 pages a day by hand, checks 175 pages a day that the scripts moved, and moves 1,000 assets a day

- Evidence: the content log for Port Wren records all three
  rates.[^content-log]
- Argument: they are measured on our last job, with the same scripts and
  the same kind of work, and not hoped for.
- Limits: one job's rates. In its first two weeks the team moved half as
  many pages a day. A different site may go slower.
- Serves: requirement 4.3, live within 30 weeks, and requirement 4.4, a
  fixed price.[^rfp]
- Confirmed: Tomas 2026-10-15

## E5. The work is 900 days of engineering and 294 days of content work

- Evidence: 300 components (E1)[^inventory] at 24 hours each
  (E2)[^per-component] is 7,200 hours, 900 days of engineering. Of
  14,000 pages, one in eight by hand (E3)[^pages] is 1,750 pages and 175
  days; at the measured rates (E4), checking the other 12,250 is 70 days
  and moving 49,000 assets is 49 days,[^content-log] 294 days of content
  work in all.[^work-sum]
- Argument: the work is arithmetic on the four assumptions above and
  nothing else. No contingency was added.
- Limits: it moves with any of the four. It is good for the count of
  2026-10-05.
- Serves: requirement 4.4, a fixed price, and requirement 4.3, live
  within 30 weeks.[^rfp]
- Confirmed: Tomas 2026-10-15

[^inventory]: The size of Larkmoor's site, as of 2026-10-05
[^build-log]: Port Wren, 2025: the build log
[^content-log]: Port Wren, 2025: the content log
[^scripts]: The content scripts, notes of 2026-02-10
[^museums]: A museums rebuild, 2022: the closing note
[^pages]: Larkmoor: the pages we have opened, to 2026-09-30
[^regional]: Larkmoor's regional sites, as of 2026-10-06
[^per-component]: Worked out from Tomas's build log; Tomas checked it on 2026-10-14
[^work-sum]: Worked out from E1 to E4; Tomas checked it on 2026-10-15
[^rfp]: The request for proposals, section 4
