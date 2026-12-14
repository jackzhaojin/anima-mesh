---
okf_version: "0.3"
x-animamesh-okf-profile: "3.2"
title: "Casey Lund brain"
description: "What the Casey Lund mesh knows, decided and is doing; read it before acting for Casey Lund."
---

# Casey Lund — bundle index

Single source of truth for the Casey Lund mesh, an OKF v0.3 bundle. One concept per
file; `type` required; this index and [log.md](log.md) (newest first) are reserved.

Memory is an area, then a calendar year (dated records) or a topic, then at
most one more level. Follow local indexes for details; runtime control
paths stay stable.

| Area | What it holds |
|---|---|
| [constitution.md](constitution.md) | Immutable hard limits — agents may not modify |
| [personal](personal/index.md) | Identity facts and document memory |
| [Operations](ops/index.md) | Calendar, watch-list, schedule and engine feedback |
| [Events](events/index.md) | Dated, append-only history |
| [Agents](agents/index.md) | Roles and approved capabilities |
| [Finance](finance/index.md) | Money plans; marked `finance`, never shared |
| [Decisions](decisions/index.md) | Casey's own dated decisions |
| [Professional](professional/index.md) | Talks and public work, by year |

## Linked brains

| Brain | Relationship | What crosses |
|---|---|---|
| `copperline`, Copperline Labs | this brain is `member-of` it (owner) | from `copperline`: its advisory day rate, founder's talks, nags, calendar and latest brief; to `copperline`: [the talk records](professional/index.md) marked `share: [groups]`, as context only |

A linked brain is read-only. This brain may cite the company's shared concepts as `brain://copperline/<path>`: its one reader can open them. The company never cites this brain back; what it needs from here, Casey contributes as a copy.
[finance](finance/index.md) is marked and never crosses.
