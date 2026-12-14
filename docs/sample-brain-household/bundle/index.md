---
okf_version: "0.3"
x-animamesh-okf-profile: "3.2"
title: "Ortiz household brain"
description: "What the Ortiz household mesh knows, decided and is doing; read it before acting for Ortiz household."
---

# Ortiz household — bundle index

Single source of truth for the Ortiz household mesh, an OKF v0.3 bundle. One concept per
file; `type` required; this index and [log.md](log.md) (newest first) are reserved.

Memory is an area, then a calendar year (dated records) or a topic, then at
most one more level. Follow local indexes for details; runtime control
paths stay stable.

| Area | What it holds |
|---|---|
| [constitution.md](constitution.md) | Immutable hard limits — agents may not modify |
| [organization](organization/index.md) | Identity facts and document memory |
| [Operations](ops/index.md) | Calendar, watch-list, schedule and engine feedback |
| [Taxes](taxes/index.md) | One folder per tax year: evidence, claims, outputs |
| [Decisions](decisions/index.md) | Dated choices; the both-sign rule |
| [Events](events/index.md) | Dated, append-only history |
| [Agents](agents/index.md) | Roles and approved capabilities |
