---
type: claims
title: "What we may say about the price and the date"
description: "The price and the date the Larkmoor proposal offers, and what each rests on: the rates, what the market has paid, why we lose bids, and the work as Tomas's estimate gives it."
date: 2026-10-15
generated: { by: claude-code/claude-opus-5-5, at: "2026-10-15T16:10:00-04:00" }
verified:
  - { by: human:priya, at: "2026-10-15T17:20:00-04:00", note: "read P1 to P5 after the review fixes" }
  - { by: human:tomas, at: "2026-10-16T09:15:00-04:00", note: "read P1 to P5; my agent's review is in this folder" }
sources:
  - { id: ask, resource: "Priya, 2026-10-14: work out the price and the date from the work Tomas's estimate gives, and write down what each rests on", author: human:priya, x-animamesh-role: intent }
  - { id: rfp, resource: rfp.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-05 }
  - { id: estimate, resource: estimate-claims.md, x-animamesh-role: evidence, x-animamesh-claims: [E5], x-animamesh-as-of: 2026-10-15, last_modified: "2026-10-15T15:05:00-04:00" }
  - { id: approach, resource: approach-claims.md, x-animamesh-role: evidence, x-animamesh-claims: [A2], x-animamesh-as-of: 2026-10-15, last_modified: "2026-10-15T14:40:00-04:00" }
  - { id: people, resource: qualifications-claims.md, x-animamesh-role: evidence, x-animamesh-claims: [Q2], x-animamesh-as-of: 2026-10-15, last_modified: "2026-10-15T15:40:00-04:00" }
  - { id: rate, resource: /evidence/priya/rate-card.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-01-01 }
  - { id: awards, resource: /evidence/priya/award-notices.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-20 }
  - { id: bids, resource: /evidence/priya/bid-register.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-09-15 }
  - { id: lowest, resource: "Priya, 2026-10-14: in the bids I have worked on, a buyer with three prices in front of them sets the lowest aside as a risk before reading it", author: human:priya, x-animamesh-role: evidence, x-animamesh-read-at: 2026-10-14 }
  - { id: price-sum, resource: "worked out: 900 days of engineering at 1,200 and 294 days of content work at 800", x-animamesh-premises: [estimate, rate], x-animamesh-confirmed: { by: human:priya, at: "2026-10-15T16:40:00-04:00" } }
  - { id: weeks, resource: "worked out: 900 days for ten engineers and 294 days for six content specialists, the components first and then the content, from 2027-01-11", x-animamesh-premises: [estimate, people, approach, rfp], x-animamesh-confirmed: { by: human:tomas, at: "2026-10-15T16:45:00-04:00" } }
  - { id: rule, resource: /decisions/2026/2026-10-06-each-signs-their-own-part.md, x-animamesh-role: guidance, x-animamesh-as-of: 2026-10-06 }
---

# What we may say about the price and the date

The price and the date the Larkmoor proposal offers, and what each rests
on. Each claim is its own section ([our
rule](../../decisions/2026/2026-10-06-each-signs-their-own-part.md)).

Priya's agent wrote these on 2026-10-14 and fixed P2 and P5 on
2026-10-15, after [Tomas's agent reviewed
them](2026-10-15-review-of-experience-and-price.md). The file is
Priya's: she answers for the price. P4 and P5 are where the three meet.
The days are from [Tomas's estimate](estimate-claims.md), which stands
on his logs, on Nora's count of pages built by hand and on Larkmoor's
own count. The rates, the people and the check against the market are
hers.

## P1. A day of an engineer's work is priced at 1,200 and a day of a content specialist's at 800

- Evidence: the firm's rate card for 2026, which Priya keeps.[^rate]
- Argument: a fixed price is built from the rates the firm has approved
  for the year, with nothing added and nothing taken off. The rates
  include the time of the architect and of the person who leads the job.
- Limits: rates as of 2026-01-01.
- Serves: criterion 5.4, price.[^rfp]
- Confirmed: Priya 2026-10-15

## P2. Three rebuilds of this size were awarded for between 1.1 and 1.6 million, and a price inside that range is not set aside as a risk

- Evidence: public notices show three awards in 2024 and 2025 for
  rebuilds of 12,000 to 24,000 pages: 1,120,000, 1,390,000 and
  1,640,000.[^awards] Priya's judgment, from thirty-one bids, is that a
  buyer sets the lowest of three prices aside as a risk.[^lowest]
- Argument: the notices say what this market has paid. Only someone who
  has sat through the debriefs can say how a buyer reads a price.
- Limits: a notice gives a total and not what was in it or how long the
  work took. How a buyer treats the lowest price is one person's
  judgment and not a record.
- Serves: criterion 5.4, price.[^rfp]
- Confirmed: Priya 2026-10-15

## P3. We lose more bids on understanding than on price

- Evidence: of the nine rebuild bids Fernhill has lost since 2023, the
  buyer's debrief named "did not show they understood our site" four
  times, price three times and doubt about the dates twice.[^bids]
- Argument: so the proposal opens with what we know about Larkmoor, and
  the price is not cut to win.
- Limits: nine debriefs. What a buyer says is not always why.
- Serves: criterion 5.1, understanding, and criterion 5.4, price.[^rfp]
- Confirmed: Priya 2026-10-15

## P4. The fixed price is 1,315,200

- Evidence: the work is 900 days of engineering and 294 days of content
  work (E5).[^estimate] At 1,200 and 800 a day (P1)[^rate] that is
  1,080,000 and 235,200, which makes 1,315,200.[^price-sum]
- Argument: the price is the work at the card rates and nothing else. No
  contingency was added and nothing was taken off to win (P3). It sits
  inside what three rebuilds of this size were awarded for (P2).
- Limits: it moves with the work, so with the count of 2026-10-05 and
  with the share of pages moved by hand. Design, hosting and the
  platform's licence are Larkmoor's and are not in it.
- Serves: criterion 5.4, price, and requirement 4.4, a fixed
  price.[^rfp]
- Confirmed: Priya 2026-10-15; Tomas 2026-10-15, for the work

## P5. Ten engineers and six content specialists finish in 28 weeks, and the site is live on 2027-07-26

- Evidence: 900 days of engineering (E5)[^estimate] for ten engineers
  (Q2)[^people] is 90 working days, 18 weeks. 294 days of content work
  for six content specialists is 49 working days, 10 weeks. The content
  is moved once the components are built (A2),[^approach] so it is 28
  weeks in all. From the start on 2027-01-11[^rfp] that is
  2027-07-26.[^weeks]
- Argument: the days are the architect's, the people are the firm's own
  and free on the day the work starts, and the order is the one he
  builds in. It is two weeks inside the 30 that Larkmoor requires.
- Limits: no allowance for holidays or sickness, and no content is moved
  before the build is finished. Two weeks to spare. It moves with the
  count and with the share of pages moved by hand.
- Serves: requirement 4.3, live within 30 weeks, and requirement 4.5,
  the start.[^rfp]
- Confirmed: Tomas 2026-10-15; Priya 2026-10-15

[^estimate]: What the work takes, as signed 2026-10-15
[^approach]: What we may say about how we would do the work, as signed 2026-10-15
[^people]: What we may say about our experience and our people, as signed 2026-10-15
[^rate]: Rate card for 2026
[^awards]: What similar jobs were awarded for
[^bids]: Bids for website rebuilds, 2023 to 2026
[^lowest]: Priya, 2026-10-14
[^price-sum]: Worked out from E5 and the rate card; Priya checked it on 2026-10-15
[^weeks]: Worked out from E5, Q2 and A2; Tomas checked it on 2026-10-15
[^rfp]: The request for proposals, sections 4 and 5
