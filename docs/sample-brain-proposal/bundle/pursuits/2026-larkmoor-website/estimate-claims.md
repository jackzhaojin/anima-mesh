---
type: claims
title: "What the price and the schedule assume"
description: "Every assumption behind the Larkmoor price and schedule, one section each: where it comes from, why it may be used, how far it goes and who confirmed it."
date: 2026-10-15
generated: { by: opencode/kimi-for-coding, at: "2026-10-15T15:05:00-04:00" }
verified:
  - { by: human:nora, at: "2026-10-15T16:50:00-04:00", note: "read E1 to E7 after the review fix" }
  - { by: human:priya, at: "2026-10-16T09:30:00-04:00", note: "read E1 to E7; my agent's review is in this folder" }
sources:
  - { id: ask, resource: "Nora, 2026-10-14: write down every assumption behind the price and the schedule, each as a claim of its own, so the other two can check it", author: human:nora, x-animamesh-role: intent }
  - { id: rfp, resource: rfp.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-05 }
  - { id: inventory, resource: inventory.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-05 }
  - { id: build-log, resource: /evidence/tomas/port-wren-2025-build-log.md, x-animamesh-role: evidence, x-animamesh-as-of: 2025-11-20 }
  - { id: content-log, resource: /evidence/nora/port-wren-2025-content-log.md, x-animamesh-role: evidence, x-animamesh-as-of: 2025-11-20 }
  - { id: rate, resource: /evidence/priya/rate-card.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-01-01 }
  - { id: engineers, resource: /evidence/tomas/engineering-team.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }
  - { id: content-team, resource: /evidence/nora/content-team.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }
  - { id: by-hand, resource: "Nora, 2026-10-13: I have moved two product catalogues, and the scripts carried about nine pages in ten; for this one I would plan on one page in eight having to be moved by hand", author: human:nora, x-animamesh-role: evidence, x-animamesh-read-at: 2026-10-13 }
  - { id: per-component, resource: "worked out from Tomas's build log: 1,920 hours for 80 components is 24 hours a component", x-animamesh-premises: [build-log], x-animamesh-confirmed: { by: human:tomas, at: "2026-10-14T16:30:00-04:00" } }
  - { id: price-sum, resource: "worked out: 300 components at 24 hours, and 14,000 pages and 49,000 assets at the rates in Nora's content log with one page in eight by hand, at the 2026 day rates", x-animamesh-premises: [inventory, build-log, content-log, by-hand, rate], x-animamesh-confirmed: { by: human:priya, at: "2026-10-15T16:40:00-04:00" } }
  - { id: weeks, resource: "worked out: the days of work for ten engineers and six content specialists, the components first and then the content", x-animamesh-premises: [inventory, build-log, content-log, by-hand, engineers, content-team], x-animamesh-confirmed: { by: human:nora, at: "2026-10-15T16:45:00-04:00" } }
  - { id: rule, resource: /decisions/2026/2026-10-06-each-signs-their-own-part.md, x-animamesh-role: guidance, x-animamesh-as-of: 2026-10-06 }
---

# What the price and the schedule assume

Every assumption behind the Larkmoor price and schedule. Each is its
own claim: where the number comes from, why it may be used here, how
far it goes, and who confirmed it
([our rule](../../decisions/2026/2026-10-06-each-signs-their-own-part.md)).
An assumption is a claim like any other. Some rest on a record, some
are worked out from records, and one is a person's own judgment, and
each says which.

Nora's agent wrote these on 2026-10-14 and fixed E3 on 2026-10-15, after
[Priya's agent reviewed them](2026-10-15-review-of-approach-and-estimate.md).
The file is Nora's, and it is where the three meet: the hours are from
Tomas's build log, the rates of content work from her own log, and the
day rates from Priya's rate card. No one of them could have written it
alone.

## E1. The site is 14,000 pages, 300 web components and 49,000 assets

- Evidence: Larkmoor's inventory, attachment B of the request, counts
  14,000 pages, 300 web components and 49,000 assets.[^inventory]
- Argument: it is Larkmoor's own count and the only one there is, so
  the estimate starts from it.
- Limits: as counted on 2026-10-05. The request does not say whether
  sites hosted outside the main platform are counted, and we have
  asked. If the count changes, so do the price and the schedule.
- Serves: requirement 4.4, a fixed price, and requirement 4.3, live
  within 30 weeks.[^rfp]
- Confirmed: Nora 2026-10-15

## E2. A web component takes about 24 hours to build and test

- Evidence: Tomas's build log for Port Wren shows 80 components took
  1,920 hours to build and test,[^build-log] which is 24 hours
  each.[^per-component]
- Argument: nothing has been built for Larkmoor yet, so the best figure
  we have is the one the engineering lead measured on our last job.
- Limits: one job's average, over 80 components that took from 6 hours
  to 110. Nobody here has seen Larkmoor's designs, and its components
  may be simpler or harder.
- Serves: requirement 4.4, a fixed price.[^rfp]
- Confirmed: Nora 2026-10-15; Tomas 2026-10-15

## E3. About one page in eight has to be moved by hand

- Evidence: Nora's estimate for a product catalogue is one page in
  eight, from the two she has moved before.[^by-hand] At Port Wren her
  log shows the share was one in six.[^content-log]
- Argument: nobody on the team has seen inside Larkmoor's site, so this
  is the content lead's judgment. It is set a little under the one
  share we have measured, because a product catalogue is more regular
  than a ferry timetable.
- Limits: an assumption with no record of this site behind it. The
  sample in the first two weeks measures it (approach claim A3). A page
  moved by hand takes more than seventeen times as long as one the
  scripts move, so the price and the schedule are sensitive to it. It
  is listed in the proposal's assumptions.
- Serves: requirement 4.4, a fixed price.[^rfp]
- Confirmed: Nora 2026-10-15

## E4. A content specialist moves 10 pages a day by hand, checks 175 pages a day that the scripts moved, and moves 1,000 assets a day

- Evidence: Nora's content log for Port Wren records all three
  rates.[^content-log]
- Argument: they are measured on our last job, with the same scripts
  and the same kind of work, and not hoped for.
- Limits: one job's rates. A different site on a different platform may
  go slower, above all in the first weeks.
- Serves: requirement 4.3, live within 30 weeks, and requirement 4.4, a
  fixed price.[^rfp]
- Confirmed: Nora 2026-10-15

## E5. A day of an engineer's work is priced at 1,200 and a day of a content specialist's at 800

- Evidence: the firm's rate card for 2026, which Priya keeps.[^rate]
- Argument: a fixed price is built from the rates the firm has approved
  for the year, with nothing added and nothing taken off.
- Limits: rates as of 2026-01-01.
- Serves: criterion 5.3, price.[^rfp]
- Confirmed: Nora 2026-10-15; Priya 2026-10-15

## E6. The fixed price is 1,315,200

- Evidence: 300 components[^inventory] at 24 hours each[^per-component]
  is 7,200 hours, 900 days of engineering. Of 14,000 pages, one in
  eight by hand[^by-hand] is 1,750 pages and 175 days; checking the
  other 12,250 is 70 days and moving 49,000 assets is 49
  days,[^content-log] 294 days of content work in all. At 1,200 and 800
  a day[^rate] that comes to 1,315,200.[^price-sum]
- Argument: the price is arithmetic on the five assumptions above, E1
  to E5, and nothing else. No contingency and no discount were added.
- Limits: it moves with any of the five. It is good for the count of
  2026-10-05 and the rates of 2026. Design, hosting and the platform
  itself are Larkmoor's and are not in it.
- Serves: criterion 5.3, price, and requirement 4.4, a fixed
  price.[^rfp]
- Confirmed: Priya 2026-10-15; Nora 2026-10-15

## E7. Ten engineers and six content specialists finish in 28 weeks

- Evidence: 900 days of engineering[^inventory][^per-component] for ten
  engineers[^engineers] is 90 working days, 18 weeks. 294 days of
  content work[^by-hand][^content-log] for six content
  specialists[^content-team] is 49 working days, 10 weeks. A page is
  moved once its components are built, so it is 28 weeks in
  all.[^weeks]
- Argument: the rates of work are measured ones from our last job and
  the people are the firm's own, so the weeks follow from the counts.
  It is inside the 30 weeks Larkmoor requires.[^rfp]
- Limits: no allowance for holidays or sickness, and no content is
  moved before the build is finished. Two weeks to spare against
  requirement 4.3. It moves with the count and with the share moved by
  hand.
- Serves: requirement 4.3, live within 30 weeks.[^rfp]
- Confirmed: Nora 2026-10-15; Tomas 2026-10-15

[^inventory]: The size of Larkmoor's site, as of 2026-10-05
[^build-log]: Port Wren, 2025: the build log
[^content-log]: Port Wren, 2025: the content log
[^rate]: Rate card for 2026
[^engineers]: The engineering team, as of 2026-09-01
[^content-team]: The content team, as of 2026-09-01
[^by-hand]: Nora, 2026-10-13
[^per-component]: Worked out from Tomas's build log; Tomas checked it on 2026-10-14
[^price-sum]: Worked out from E1 to E5; Priya checked it on 2026-10-15
[^weeks]: Worked out from the counts and the rates in the two logs; Nora checked it on 2026-10-15
[^rfp]: The request for proposals, sections 4 and 5
