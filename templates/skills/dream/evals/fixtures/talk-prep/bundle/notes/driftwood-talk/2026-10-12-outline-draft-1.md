---
type: reference
title: "Talk outline, draft 1"
memory-layer: working
date: 2026-10-12
generated: { by: human:ada, at: "2026-10-12T21:10:00-04:00" }
---

# Talk outline, draft 1

Driftwood DevConf 2026 accepted the talk for a 30-minute slot; the day and room are still to come. Working title: "Your Feature Flags Are Technical Debt".

Six sections, about 40 slides:

1. The 312 flags. In March 2026 we counted the feature flags in Fernway Freight's main shipping service: 312 of them, 207 older than 90 days, median age 94 days.
2. A short history of feature flags, from config files to flag services.
3. Why flags rot: nobody owns them, nothing reminds anyone, and removing one feels riskier than leaving it.
4. Expiry dates in code: every flag declares the day it should be gone.
5. Demo: the expiry bot.
6. What changed: stale flags went from 207 to 41 in six months.

Open: a live demo or a recording? And 40 slides is a lot for 30 minutes.
