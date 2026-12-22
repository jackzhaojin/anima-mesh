---
type: deck
share: [members]
title: "Rebuilding Larkmoor's website"
description: "The proposal to Larkmoor as a deck, built only from the three members' signed claims, in the format of the decks that won; a draft, not sent."
date: {{DATE}}
stage: drafted
generated: { by: "{{ACTOR}}", at: "{{NOW}}" }
sources:
  - { id: ask, resource: "Priya, {{DATE}}: turn the proposal into a deck in our winning format, from our signed claims and nothing else", author: human:priya, x-animamesh-role: intent }
  - { id: client, resource: client-claims.md, x-animamesh-role: evidence, x-animamesh-claims: [C1, C2, C3, C4, C5, C6], x-animamesh-as-of: 2026-10-22 }
  - { id: approach, resource: approach-claims.md, x-animamesh-role: evidence, x-animamesh-claims: [A1, A2, A3, A5, A7, A8, A9, A10], x-animamesh-as-of: 2026-10-22 }
  - { id: quals, resource: qualifications-claims.md, x-animamesh-role: evidence, x-animamesh-claims: [Q1, Q2, Q3, Q4, Q5, Q6, Q8, Q9], x-animamesh-as-of: 2026-10-22 }
  - { id: format, resource: /evidence/priya/how-our-winning-decks-are-built.md, x-animamesh-role: guidance, x-animamesh-as-of: 2026-09-15 }
  - { id: rfp, resource: rfp.md, x-animamesh-role: guidance, x-animamesh-as-of: 2026-10-05 }
---

# Rebuilding Larkmoor's website

One section a slide: the finding as its title, the claims it rests on and
one exhibit. The format is Priya's.[^format] The pages follow the order
Larkmoor scores in.[^rfp]

## 1. One launch, after your season, at a fixed price

- Section: Proposal
- Rests on: (Q8, Q9, C4)[^quals][^client]
- Exhibit:
    kind: cover
    subtitle: "Rebuilding Larkmoor's website"
    from: Fernhill Web Studio
    meta: "In answer to RFP 2026-14, 30 October 2026"

## 2. We rebuild the whole site at a fixed price and go live once, after your season

- Section: Summary
- Rests on: (C3, Q8, Q9, C2, A9, Q1, Q3, C4, A10, A8)[^client][^quals][^approach]
- Exhibit:
    kind: summary
    figures:
      - { value: "20,000", label: "pages, with the eleven regional sites included" }
      - { value: "€1,416,000", label: "fixed, at our 2026 rate card" }
      - { value: "30 weeks", label: "from 11 January to one launch, on 9 August 2027" }
    points:
      - { head: "We know where to start", text: "Your requests since March 2022 point to the dealer locator and the manuals. We build them first." }
      - { head: "You can call our last client", text: "We rebuilt Port Wren Ferries in 2025, led by the architect who would lead yours." }
      - { head: "We plan around your season", text: "Nothing goes live from 1 March to 31 May. The whole site goes live after it." }
      - { head: "We need two decisions early", text: "Let dealer managers approve their own pages, and settle each design before we build it." }

## 3. Your requests point to the dealer locator first, and then to manuals that are out of date

- Section: "5.1 Understanding your site · 20 points"
- Rests on: (C2, C1, A9)[^client][^approach]
- Exhibit:
    kind: bars
    unit: "Requests our desk has answered, March 2022 to September 2026, by kind"
    items:
      - { label: "Corrections to text and prices", value: 292, muted: true, note: "your own upkeep" }
      - { label: "The dealer locator", value: 212, mark: true }
      - { label: "Manuals that no longer match", value: 187, mark: true }
      - { label: "Links to withdrawn products", value: 148 }
      - { label: "Pictures and downloads", value: 131 }
      - { label: "Search", value: 96 }
      - { label: "Forms", value: 74 }
    takeaway:
      value: "23"
      text: "requests are open today. The oldest, since July 2025, is the locator still listing dealers who have closed."
    aside: "Your own 1,140 requests show where to start, so the locator and the manual pages are the first things we build."

## 4. Your site is 20,000 pages, not 14,000, once the eleven regional sites are counted

- Section: "5.1 Understanding your site · 20 points"
- Rests on: (C3)[^client]
- Exhibit:
    kind: stack
    unit: "Pages to rebuild"
    columns:
      - label: "As counted in attachment B"
        parts:
          - { label: "Main site", value: 14000 }
      - label: "As confirmed in addendum 1"
        parts:
          - { label: "Main site", value: 14000 }
          - { label: "Eleven regional sites", value: 6000, mark: true }
    takeaway:
      value: "6,000"
      text: "pages we asked about before we priced. They are in this price and in this plan."
    aside: "Each regional site is hosted apart and edited by its own dealer manager. None of the eleven is in attachment B."

## 5. We rebuilt the Port Wren Ferries website, and its head of digital will take your call

- Section: "5.2 Relevant experience · 20 points"
- Rests on: (Q1, Q3, Q4)[^quals]
- Exhibit:
    kind: reference
    quote: "Yes, name me as your reference. I am happy to take a call from Larkmoor."
    who: "Head of digital, Port Wren Ferries, 15 October 2026"
    facts:
      - { value: "80", label: "web components built" }
      - { value: "3,900", label: "pages moved" }
      - { value: "12,000", label: "assets moved" }
    aside: "It is a fifth the size of yours. It was planned for 16 weeks and took 22, on a count 900 pages short, so this time we asked about the count before we priced."

## 6. Eighteen weeks to build, twelve to move the pages, and one launch on 9 August 2027

- Section: "5.3 Approach and staffing · 25 points"
- Rests on: (Q9, A2, A3, A1, C4, C5)[^quals][^approach][^client]
- Exhibit:
    kind: timeline
    start: 2027-01-11
    weeks: 30
    rows:
      - { label: "Test our scripts on 500 pages", from: 1, to: 2 }
      - { label: "Build and test 300 components", from: 1, to: 18, note: "ten engineers" }
      - { label: "Move 70,000 assets", from: 1, to: 18, note: "alongside the build" }
      - { label: "Move 20,000 pages", from: 19, to: 30, mark: true, note: "six content specialists" }
      - { label: "You approve pages as they arrive", from: 19, to: 30 }
    band: { label: "Your season: nothing goes live", from: "1 March", to: "31 May" }
    milestone: { label: "Launch, 9 August", week: 30 }
    aside: "Every old address is tested before the launch, and again the day after."

## 7. Approval fits our twelve weeks only if dealer managers approve their own pages

- Section: "5.3 Approach and staffing · 25 points"
- Rests on: (A10, Q9, C5, C3)[^approach][^quals][^client]
- Exhibit:
    kind: bars
    unit: "Weeks to approve every page, at the 1,500 pages a week your team managed in 2024"
    items:
      - { label: "Your web team approves all 20,000 pages", value: 13.3 }
      - { label: "Your web team approves 14,000, dealer managers the rest", value: 9.3, mark: true }
    limit: { value: 12, label: "12 weeks: moving the pages" }
    takeaway:
      head: "What we ask"
      text: "Let each dealer manager approve the regional pages they already edit. They would work alongside your web team."
    aside: "This changes requirement 4.6, so it is yours to agree. Nobody has measured how fast a dealer manager approves."

## 8. Three checks protect the launch: every address, our own scripts, and your dealers

- Section: "5.3 Approach and staffing · 25 points"
- Rests on: (A1, A3, C6, C3)[^approach][^client]
- Exhibit:
    kind: proof
    items:
      - { value: "3,900 of 3,900", label: "old addresses answered on Port Wren's launch day", text: "Testing the week before found 14 entries that failed. All 14 were fixed before launch." }
      - { value: "500 pages", label: "go through our scripts in the first two weeks", text: "You learn how many pages have to be moved by hand before the bulk of the work starts." }
      - { value: "11 managers", label: "see their own dealer pages before launch", text: "The director of your dealer network signs off anything a dealer will see." }

## 9. The architect who led Port Wren leads your build, and the desk you know stays with you

- Section: "5.3 Approach and staffing · 25 points"
- Rests on: (Q4, Q2, C1)[^quals][^client]
- Exhibit:
    kind: team
    people:
      - { name: "Tomas Reyes", role: "Leads the build and the content move", text: "Led both on the Port Wren Ferries rebuild in 2025." }
      - { name: "Nora Bell", role: "Your account lead, as now", text: "Her desk has answered 1,140 of your requests since March 2022." }
      - { name: "Priya Nair", role: "Answers for this proposal", text: "She is answerable for the price and the date." }
    groups:
      - { value: "10", label: "front-end engineers" }
      - { value: "6", label: "content specialists" }
    aside: "All sixteen are our own people, and free from January 2027."

## 10. The price is €1,416,000, built from days of work at our rate card

- Section: "5.4 Price · 35 points"
- Rests on: (Q8, Q5, A7, A5)[^quals][^approach]
- Exhibit:
    kind: waterfall
    unit: "Euros"
    items:
      - { label: "Build and test", value: 1080000, note: "900 days at 1,200" }
      - { label: "Pages by hand", value: 200000, note: "250 days at 800" }
      - { label: "Pages by script", value: 80000, note: "100 days at 800" }
      - { label: "Assets", value: 56000, note: "70 days at 800" }
    total: "Fixed price"
    takeaway:
      head: "What you do not carry"
      text: "If more than one page in eight has to be moved by hand, the cost is ours. What it does to the date is on the last page."
    aside: "Design, hosting and the platform's licence stay with you, as the request says."

## 11. €1,416,000 is inside the range awarded for rebuilds of 12,000 to 24,000 pages

- Section: "5.4 Price · 35 points"
- Rests on: (Q6, Q8, C3)[^quals][^client]
- Exhibit:
    kind: columns
    unit: "Award in euros, by pages rebuilt"
    items:
      - { label: "12,000 pages", value: 1120000, note: "2024" }
      - { label: "18,000 pages", value: 1390000, note: "2025" }
      - { label: "20,000 pages", value: 1416000, note: "this proposal", mark: true }
      - { label: "24,000 pages", value: 1640000, note: "2025" }
    aside: "From public notices. A notice gives a total and not what was in it, so read these as a range."

## 12. We can meet all eight of your requirements if you agree to change one

- Section: "Your requirements"
- Rests on: (C3, A1, Q9, Q8, Q2, A10, A8, Q4)[^client][^approach][^quals]
- Exhibit:
    kind: checklist
    items:
      - { id: "4.1", ask: "Rebuilt on your platform, all content moved", answer: "All 20,000 pages and 70,000 assets", status: "Met" }
      - { id: "4.2", ask: "Every address still works", answer: "A redirect map, tested before launch and the day after", status: "Met" }
      - { id: "4.3", ask: "Live within 30 weeks", answer: "9 August 2027, if the three points on the last page hold", status: "On conditions" }
      - { id: "4.4", ask: "A fixed price, in euros", answer: "€1,416,000", status: "Met" }
      - { id: "4.5", ask: "Work starts on 11 January 2027", answer: "The whole team is free from January 2027", status: "Met" }
      - { id: "4.6", ask: "Your web team approves every page", answer: "Dealer managers approve the 6,000 regional pages", status: "Change asked", mark: true }
      - { id: "4.7", ask: "Design, hosting and licence are yours", answer: "Not in the price", status: "Met" }
      - { id: "4.8", ask: "The people who lead are named", answer: "Tomas Reyes and Nora Bell", status: "Met" }

## 13. Three people signed this proposal, each for the part they know

- Section: "Who stands behind it"
- Exhibit:
    kind: signed

## 14. Three things hold the date, and two of them are yours to decide

- Section: "What we need from you"
- Rests on: (A10, A8, A5, A3, Q9)[^approach][^quals]
- Exhibit:
    kind: table
    columns: ["What has to hold", "Who decides", "By when", "If it does not"]
    rows:
      - ["Dealer managers approve their own regional pages", "You", "Before the start, 11 January 2027", "Approval takes 13.3 weeks and holds the launch"]
      - ["A design settles before its component is built", "You", "As each component starts", "It is built twice, as 9 of 80 were at Port Wren, and the price holds one build"]
      - ["About one page in eight is moved by hand", "We measure it", "The first two weeks, on 500 pages", "At one in six, the pages take 15 weeks and not 12"]
    aside: "There is no slack in the 30 weeks, and six of the seven rebuilds we have delivered ran later than planned. So we ask you to settle the first two before the start."

[^client]: What we may say about Larkmoor, as signed
[^approach]: What we may say about the approach and the estimate, as signed
[^quals]: What we may say about our experience, our price and our date, as signed
[^format]: How our winning decks are built, as of 2026-09-15
[^rfp]: The request for proposals, sections 4 and 5
