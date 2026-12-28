# templates/ — the shipped brain and agent shapes

Each agent file becomes a `bundle/agents/*.md` concept in a scaffolded brain. They
are **firm-agnostic by contract**: identity arrives only through placeholders.

`ops/engine-feedback.md` is the shared core feedback runbook. Init renders
it into every brain's `bundle/ops/` and links it from the README and index;
both hub variants declare it in `reads:`. It covers engine bugs and
requested enhancements, the narrow operator grant, the dedicated filing
credential on each runtime, privacy review, and outcome evidence. The
sample brain carries a rendered copy. Its `{{DATE}}` and `{{GENERATED}}`
placeholders receive the scaffolding date and provenance line.

## Placeholder contract

| Var | Meaning |
|---|---|
| `{{ORG_NAME}}` | The organization's name |
| `{{PRINCIPAL_NAME}}` | The human approval gate |
| `{{PERSONA_NAME}}` | The mesh's persona (falls back to "Chief of Staff") |
| `{{DEFAULT_MODEL}}` | Model id in the harness's vocabulary |
| `{{DEFAULT_HARNESS}}` | Provider registry name (`claude-code`, `opencode`, …) |

Rendering must leave no `{{` behind — the regression suite checks every
template.

Beyond the bundle, `init` also compiles the hub's **local interactive
surfaces** (`.claude/agents/` + `.opencode/agents/` — see
[docs/local-agents.md](../docs/local-agents.md)) from the scaffolded
concept, so a new instance can talk to its persona in a coding terminal on
day one. Hub jobs include engine feedback from day one. Templates ship
WITHOUT the `defect-report` whitelist
entry — at the shipped L1 it would only generate denials. But granting it
IS the standard path, not an exotic option: when the principal promotes
the hub to L3, add `defect-report` to its whitelist, and set the
instance's standing PAT (`GITHUB_DEFECTS_TOKEN`, see
`workers/heartbeat/wrangler.example.jsonc`) so the mesh reports engine
bugs as public issues on its own. The whole loop is deterministic
capability, not model discretion: code gates the whitelist + ladder
level, runs the identity-leak guard, title-dedups against open issues,
files, and ledgers — the model only writes the report.

## Kind variants (v2.0)

`templates/agents/<kind>/<name>.md` overrides the base template when a brain
of that kind is scaffolded (`init --kind <kind>`). Shipped today:

- **person/chief-of-staff** - the hub of one person's brain: leads with
  nags, the next two weeks from the principal's calendar, the few messages
  that need a reply, and what each linked brain needs from this person,
  merged into one priority order. Declares
  `context-sources: [brains, gmail, google-calendar]`; each is an honest gap until
  configured. Bound to keep the boundary between brains: it never suggests
  copying private material into an organization's brain.
- **person/compliance-ops** - "Life Admin": the personal obligations
  calendar (taxes, renewals, documents, enrollment windows, family dates),
  60/14/1-day horizons, and never an account number in a report.

A person brain's default roster is these two.

## Back office (active-eligible)

- **chief-of-staff** — the hub: single daily brief, judgment-based routing,
  holds no state. Deploy once a second agent makes coordination real. Once
  promoted with `schedule-update` whitelisted, it can wake other agents for
  the next beat via a `schedule-request` block (gated in code, ledgered).
  Two conditional duties ship in the job: CRM stewardship when the bundle
  has a `crm/` shelf (surface stale relationships and empty next-actions —
  propose, never write), and prep packs per open obligation once trusted
  with `draft-write` (an L3 promotion; packs live under the drafts dir
  only).
- **compliance-ops** — owns the calendar; 60/14/1-day horizons; triages
  official-looking mail by the instance's rules of engagement. Ships
  `web: 4` — enough to confirm the calendar's standing external status
  checks, not open-ended browsing.
- **bookkeeper** — continuous close; highest-trust spoke; never holds banking
  credentials (works from exports the principal provides).
- **librarian** — re-runnable document-store enrichment; flags contradictions
  between documents and recorded facts (its highest-value output).
- **governance** — quarterly minutes/snapshot/resolutions assembled from
  bundle + ledger.
- **research-watch** — watch-list digests; separates signal (changed decision
  premise) from churn (version bump). Ships `web: 8`, the roster's largest
  budget — external digesting is the one job the bundle alone cannot do, and
  this agent was the direct subject of engine issue #4: told to do web
  checks on a harness with no web capability, it reported a tool failure
  that was never a tool. Its job now says plainly what to do when the run
  refuses the budget.

## Commercial (dual-gated — `commercial: true`)

- **sales-qualification**, **lead-identification**, **inbound-triage** —
  designed capable, but `assertActivatable` refuses to run them until the
  instance's boundary map is verified AND a trigger/waiver is on file.

## Skills (`templates/skills/`, v3.2)

Engine skills that every brain gets: `export-local` (and `init`, for a hub
roster) copies each `templates/skills/<name>/` folder's `SKILL.md`,
`references/` and `scripts/` into the brain's `.claude/skills/<name>/`,
with a `.anima-mesh-skill.json` stamp ([docs/local-agents.md](../docs/local-agents.md)).

- **`dream/`** - folds working and episodic notes into fewer
  `memory-layer: semantic` pages without losing lineage, gated by
  `okf dream check` ([docs/dreaming.md](../docs/dreaming.md)). Built with
  skill-creator. Its `evals/` (the eval prompts, fictional fixtures, answer
  keys and the deterministic grader `grade.mjs`) stay in the engine; the
  eval workspace `dream-workspace/` is git-ignored.

Skill scripts are node with no dependencies, and are firm-agnostic like
every template: they read the brain's config for the engine path and never
write an absolute path into a brain.

## Frontmatter every agent template must carry

`type: agent`, `name`, `title`, `level: L1` (always — promotion is earned in
the instance, never shipped), `model`, `harness`, `heartbeat`, `whitelist: []`,
`commercial: true|false`. Optional: `web: <n>` — web searches the agent may
spend per run, honored only on harnesses that declare the `webSearch`
capability; the prompt states the grant — or the refusal — out loud, so an
unrun check is reported as a gap, never as "nothing changed".
Optional: `effort: low|medium|high|xhigh|max` — how hard the model
thinks, sent as the Messages API's `output_config.effort` by the
`anthropic-api` harnesses, as `effort` by the `claude-agent-sdk` ones, and
ignored by harnesses without that dial;
absent means the model's own default, which moves with the model: `high`
on Claude Sonnet 5.5, `medium` on Claude Sonnet 5.6. Set it where the
difference matters.
