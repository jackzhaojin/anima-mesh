---
type: claims
title: "What the price and the schedule assume"
description: "Every assumption behind the Alder County price and schedule, one section each: where it comes from, why it may be used, how far it goes and who confirmed it."
date: 2026-10-15
generated: { by: opencode/kimi-for-coding, at: "2026-10-15T15:05:00-04:00" }
verified:
  - { by: human:nora, at: "2026-10-15T16:50:00-04:00", note: "read E1 to E6 after the review fixes" }
  - { by: human:jordan, at: "2026-10-16T09:30:00-04:00", note: "read E1 to E6; my agent's review is in this folder" }
sources:
  - { id: ask, resource: "Priya, 2026-10-06: Nora owns the estimate: write down every assumption behind the price and the schedule, so the rest of us can check it", author: human:priya, x-animamesh-role: intent }
  - { id: rfp, resource: rfp.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-05 }
  - { id: inventory, resource: inventory.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-05 }
  - { id: closeout, resource: /firm/port-wren-2025-closeout.md, x-animamesh-role: evidence, x-animamesh-as-of: 2025-11-20 }
  - { id: rate, resource: /firm/rate-card.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-01-01 }
  - { id: capabilities, resource: /firm/capabilities.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-01 }
  - { id: fragile, resource: "Nora, 2026-10-13: for bound land ledgers I would plan on one page in twelve being too fragile for the feed scanner", author: human:nora, x-animamesh-role: evidence, x-animamesh-read-at: 2026-10-13 }
  - { id: per-box, resource: "worked out from the Port Wren closeout: 1,536,000 pages in 640 boxes is 2,400 pages a box", x-animamesh-premises: [closeout], x-animamesh-confirmed: { by: human:nora, at: "2026-10-14T16:30:00-04:00" } }
  - { id: price-sum, resource: "worked out: 820 boxes at 2,400 pages, one page in twelve by hand, at the 2026 rates", x-animamesh-premises: [inventory, closeout, fragile, rate], x-animamesh-confirmed: { by: human:jordan, at: "2026-10-15T16:40:00-04:00" } }
  - { id: weeks, resource: "worked out: the pages at the Port Wren scanning rates, for four operators on one shift", x-animamesh-premises: [inventory, closeout, fragile, capabilities], x-animamesh-confirmed: { by: human:nora, at: "2026-10-15T16:45:00-04:00" } }
  - { id: rule, resource: /decisions/2026/2026-10-06-each-signs-their-own-part.md, x-animamesh-role: guidance, x-animamesh-as-of: 2026-10-06 }
---

# What the price and the schedule assume

Every assumption behind the Alder County price and schedule. Each is its
own claim: where the number comes from, why it may be used here, how far
it goes, and who confirmed it
([our rule](../../decisions/2026/2026-10-06-each-signs-their-own-part.md)).
An assumption is a claim like any other. Some rest on a record, some
are worked out from records, and one is the estimator's own judgment,
and each says which.

Nora's agent wrote these on 2026-10-14 and fixed E3 on 2026-10-15, after
[Jordan's agent reviewed them](2026-10-15-review-of-the-claims.md).

## E1. The collection is 820 boxes

- Evidence: the county's inventory, attachment B of the request, counts
  820 boxes.[^inventory]
- Argument: it is the county's own count and the only one there is, so
  the estimate starts from it.
- Limits: as counted on 2026-10-05. The request does not say whether
  records stored outside the clerk's office are counted, and we have
  asked. If the count changes, so do the price and the schedule.
- Serves: requirement 4.4, a fixed price, and requirement 4.3, the 30
  weeks.[^rfp]
- Confirmed: Nora 2026-10-15

## E2. A box holds about 2,400 pages

- Evidence: Port Wren's 640 one-cubic-foot boxes held 1,536,000
  pages,[^closeout] which is 2,400 a box.[^per-box] The county's records
  are in boxes of the same size.[^rfp]
- Argument: with no page count from the county, the best figure we have
  is the one measured on our last job, in the same size of box.
- Limits: one job's average. Bound ledgers may run thicker or thinner
  than a historical society's papers.
- Serves: requirement 4.4, a fixed price.[^rfp]
- Confirmed: Nora 2026-10-15

## E3. About one page in twelve is too fragile for the feed scanner

- Evidence: Nora's estimate for bound land ledgers is one page in
  twelve.[^fragile] At Port Wren the share was one in eleven.[^closeout]
- Argument: nobody on the team has seen inside the county's boxes, so
  this is the estimator's judgment, set close to the one measured share
  we have.
- Limits: an assumption with no record of this collection behind it. The
  pilot in the first week measures it (approach claim A3). A fragile
  page costs five times a fed page, so the price is sensitive to it. It
  is listed in the proposal's assumptions.
- Serves: requirement 4.4, a fixed price.[^rfp]
- Confirmed: Nora 2026-10-15

## E4. A fed page is priced at 0.09 and a page scanned by hand at 0.45

- Evidence: the firm's rate card for 2026.[^rate]
- Argument: a fixed price is built from the rates the firm has approved
  for the year, with nothing added and nothing taken off.
- Limits: rates as of 2026-01-01.
- Serves: criterion 5.3, price.[^rfp]
- Confirmed: Jordan 2026-10-15

## E5. The fixed price is 236,160

- Evidence: 820 boxes[^inventory] at 2,400 pages a box[^per-box] is
  1,968,000 pages. One in twelve by hand[^fragile] is 164,000 pages at
  0.45, and the other 1,804,000 are fed at 0.09,[^rate] which comes to
  236,160.[^price-sum]
- Argument: the price is arithmetic on the four assumptions above, E1 to
  E4, and nothing else. No contingency and no discount were added.
- Limits: it moves with any of the four. It is good for the count of
  2026-10-05 and the rates of 2026.
- Serves: criterion 5.3, price, and requirement 4.4, a fixed
  price.[^rfp]
- Confirmed: Jordan 2026-10-15; Nora 2026-10-15

## E6. Four operators on one shift finish in 26 weeks

- Evidence: at Port Wren an operator fed 6,000 pages a day and scanned
  800 a day by hand.[^closeout] For 1,804,000 fed pages and 164,000 by
  hand,[^inventory][^fragile] that is 506 operator days. With four
  operators[^capabilities] it is 127 working days, 26 weeks.[^weeks]
- Argument: the scanning rates are measured ones from our last job, and
  the staffing is the firm's own, so the weeks follow from the page
  count. It is inside the 30 weeks the county requires.[^rfp]
- Limits: no allowance for holidays or for a scanner out of service.
  Four weeks to spare against requirement 4.3. It moves with the count
  and with the fragile share.
- Serves: requirement 4.3, finished within 30 weeks.[^rfp]
- Confirmed: Nora 2026-10-15; Tomas 2026-10-15

[^inventory]: The county's box count, as of 2026-10-05
[^closeout]: Port Wren, 2025: how the job turned out
[^rate]: Rate card for 2026
[^capabilities]: Capabilities, as of 2026-09-01
[^fragile]: Nora, 2026-10-13
[^per-box]: Worked out from the Port Wren closeout; Nora checked it on 2026-10-14
[^price-sum]: Worked out from E1 to E4; Jordan checked it on 2026-10-15
[^weeks]: Worked out from the page count and the Port Wren scanning rates; Nora checked it on 2026-10-15
[^rfp]: The request for proposals, sections 4 and 5
