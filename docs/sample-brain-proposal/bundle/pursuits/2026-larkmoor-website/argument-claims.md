---
type: claims
title: "What the proposal argues"
description: "The three things the Larkmoor proposal argues before it gives a price, each built on claims in the owners' files and on the part of the request it answers."
date: 2026-10-16
generated: { by: claude-code/claude-opus-5-5, at: "2026-10-16T13:30:00-04:00" }
verified:
  - { by: human:priya, at: "2026-10-16T14:00:00-04:00", note: "read T1 to T3 after the review fix" }
  - { by: human:nora, at: "2026-10-16T15:10:00-04:00", note: "read T1 to T3; my agent's review is in this folder" }
sources:
  - { id: ask, resource: "Priya, 2026-10-16: write down the three things the proposal argues before it gives a price, each on the claims under it and on the part of the request it answers", author: human:priya, x-animamesh-role: intent }
  - { id: rfp, resource: rfp.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-05 }
  - { id: client, resource: client-claims.md, x-animamesh-role: evidence, x-animamesh-claims: [C1, C2, C3], x-animamesh-as-of: 2026-10-15, last_modified: "2026-10-15T14:20:00-04:00" }
  - { id: limits, resource: client-claims.md, x-animamesh-role: evidence, x-animamesh-claims: [C4, C5, C6], x-animamesh-as-of: 2026-10-15, last_modified: "2026-10-15T14:20:00-04:00" }
  - { id: people, resource: qualifications-claims.md, x-animamesh-role: evidence, x-animamesh-claims: [Q1, Q3, Q4], x-animamesh-as-of: 2026-10-15, last_modified: "2026-10-15T15:40:00-04:00" }
  - { id: method, resource: approach-claims.md, x-animamesh-role: evidence, x-animamesh-claims: [A1, A2, A3], x-animamesh-as-of: 2026-10-15, last_modified: "2026-10-15T14:40:00-04:00" }
  - { id: know, resource: "taken together: C1, C2 and C3 answer criterion 5.1", x-animamesh-premises: [client, rfp], x-animamesh-confirmed: { by: human:nora, at: "2026-10-16T13:50:00-04:00" } }
  - { id: done, resource: "taken together: Q1, Q3 and Q4 answer criterion 5.2 and requirement 4.8", x-animamesh-premises: [people, rfp], x-animamesh-confirmed: { by: human:priya, at: "2026-10-16T13:55:00-04:00" } }
  - { id: build, resource: "taken together: A1, A2 and A3 are the method", x-animamesh-premises: [method], x-animamesh-confirmed: { by: human:tomas, at: "2026-10-16T13:40:00-04:00" } }
  - { id: fit, resource: "taken together: the method of A1 to A3 kept inside the limits of C4, C5 and C6", x-animamesh-premises: [method, limits, rfp], x-animamesh-confirmed: { by: human:nora, at: "2026-10-16T13:50:00-04:00" } }
  - { id: rule, resource: /decisions/2026/2026-10-06-each-signs-their-own-part.md, x-animamesh-role: guidance, x-animamesh-as-of: 2026-10-06 }
---

# What the proposal argues

The three things the Larkmoor proposal argues before it gives a price.
Each is a claim built on claims: it names the part of the request it
answers and the claims in the owners' files it takes, and a person
checked the step from those claims to this one ([our
rule](../../decisions/2026/2026-10-06-each-signs-their-own-part.md)).

Priya's agent wrote these on 2026-10-16, once the owners had signed
their files, and narrowed T1 the same day after [Nora's agent reviewed
them](2026-10-16-review-of-what-the-proposal-argues.md). The file is
Priya's, because she answers for the proposal. None of the three stands
on her evidence alone. The price and the date are argued in [her price
file](price-claims.md).

## T1. Fernhill already knows Larkmoor's site, the people who use it and the people who run it

- Evidence: Larkmoor scores understanding of its site and of the people
  who use it at 20 points of 100.[^rfp] Fernhill has kept the site
  running since 2022 (C1), can name what its users trip over most (C2),
  and knows of eleven regional sites that Larkmoor's own count leaves
  out (C3).[^client] Taken together.[^know]
- Argument: the request asks bidders to show they understand the site.
  We do not have to study it for the proposal: we have four years of its
  requests.
- Limits: all of it comes from one account and one desk. It is knowledge
  of the site as it is, not of the platform Larkmoor has chosen.
- Serves: criterion 5.1, understanding of Larkmoor's site.[^rfp]
- Confirmed: Nora 2026-10-16; Priya 2026-10-16

## T2. Fernhill has done this kind of work before, for a client Larkmoor may call, and the same architect would lead it

- Evidence: Larkmoor scores relevant experience at 20 points, and asks
  for a client it may call and for the names of the people who will
  lead.[^rfp] The Port Wren rebuild is finished and signed (Q1), its
  head of digital has agreed to be the reference (Q3), and the architect
  who led it would lead this one (Q4).[^people] Taken together.[^done]
- Argument: a finished job of the same kind, a client who will take the
  call, and the same person in charge of the build.
- Limits: one job, less than a third the size of this one.
- Serves: criterion 5.2, relevant experience, and requirement 4.8.[^rfp]
- Confirmed: Priya 2026-10-16

## T3. The plan is built around how Larkmoor works

- Evidence: Larkmoor scores approach and staffing at 25 points, and
  requires that every address keeps working and that its own team
  approves every page.[^rfp] Tomas's method is a tested redirect map
  (A1), the components first and the content after (A2), and a measured
  sample in the first two weeks (A3).[^method][^build] Nora's records
  set its limits: nothing goes live from 1 March to 31 May (C4), the
  content reaches Larkmoor's team no faster than it has approved before
  (C5), and the dealer managers see their pages before launch
  (C6).[^limits][^fit]
- Argument: Tomas knows how to build it, and Nora knows what Larkmoor
  will not accept. The plan is his method inside her limits, and the
  whole site goes live once, after the season.
- Limits: the season and the dealers' say are not in the request. They
  rest on what Nora holds. Tomas's first plan put the support section
  live in week 12, inside the season, and the review caught it.
- Serves: criterion 5.3, approach and staffing, and requirements 4.1,
  4.2 and 4.6.[^rfp]
- Confirmed: Tomas 2026-10-16; Nora 2026-10-16

[^client]: What we may say about Larkmoor, as signed 2026-10-15
[^limits]: What we may say about Larkmoor, as signed 2026-10-15
[^people]: What we may say about our experience and our people, as signed 2026-10-15
[^method]: What we may say about how we would do the work, as signed 2026-10-15
[^know]: Taken together; Nora checked it on 2026-10-16
[^done]: Taken together; Priya checked it on 2026-10-16
[^build]: Taken together; Tomas checked it on 2026-10-16
[^fit]: Taken together; Nora checked it on 2026-10-16
[^rfp]: The request for proposals, sections 4 and 5
