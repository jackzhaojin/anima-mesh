# Local agent surfaces — talk to your mesh in a coding terminal

The persona IS the concept file. `bundle/agents/<name>.md` is the single
source of truth for who an agent is, on every tier:

| Tier | Wrapper | Context strategy |
|---|---|---|
| Heartbeat run | `buildPrompt` (harness/run-core.ts) | bundle excerpts inlined — L1 needs no tools |
| Direction run | `buildDirectionPrompt` (harness/direction-core.ts) | inlined + the inbound message |
| **Local interactive** | `anima-mesh export-local` → generated artifacts | the agent READS the live bundle itself — it has tools |

Since v0.12 the scheduled tiers state their context strategy to the agent
outright: every prompt carries a capability block (file reads, web search,
tools) that overrides the job description. The local tier's "reads the
live bundle itself" is the same contract seen from the other side —
`fileReads: true` is a *declared* capability on the subprocess providers
(`claude-code`, `opencode`, `claude-agent-sdk`), not an assumption.

`export-local` compiles an agent concept + the instance's identity
(`animamesh.config.json`) into two artifacts under the instance root:

- `.claude/agents/<slug>.md` — **Claude Code**: mention `@agent-<slug>` in
  any session, or run the whole session as the persona with
  `claude --agent <slug>` from the instance repo.
- `.opencode/agents/<slug>.md` — **opencode**: a `primary` agent for the
  hub (Tab-switch in the TUI) and `subagent` for spokes; headless via
  `opencode run --agent <slug> "<message>"`.

Both carry the SAME composed body: the concept's job description verbatim,
plus interactive session rules (read the live bundle first; open with a
stand-up; the bundle is read-only in sessions — work products go under the
drafts dir; gates/ladder/constitution bind unchanged; never echo secrets).
Tuning the personality = editing the concept file and re-running the
export. Never hand-edit the artifacts — the generated-file marker says so.

## Usage

```bash
anima-mesh export-local --instance <dir>              # the hub (default)
anima-mesh export-local --instance <dir> --agents a,b # specific agents
anima-mesh export-local --instance <dir> --all        # every activatable agent
```

- The hub (`delivery.deliverAgent`, default `chief-of-staff`) exports under
  the persona's first name (`identity.persona.name` → e.g. `quill`), because
  the persona rides the hub. Spokes export under their agent names.
- Commercial agents stay dual-gated (D11): naming one explicitly throws
  until the instance's activation gates open; `--all` skips them and says
  why. A local chat surface is still capability.
- `anima-mesh init` runs the export automatically when the roster has a
  hub — new instances start with local surfaces in place.

### Model mapping

The opencode artifact needs `provider/model`. Frontmatter models already in
that form pass through; bare names map: `kimi-for-coding`,
`kimi-for-coding-highspeed`, and `k3` → `kimi-code/<model>` (the
subscription endpoint), any other `kimi-*` → `moonshot/<model>`, and
`sonnet` → `anthropic/claude-sonnet-5-5` (`opus`/`haiku`/`claude-*` likewise
map to their Anthropic ids). Override per instance in the config:

```jsonc
"localAgents": {
  "agents": ["chief-of-staff"],        // default export set (optional)
  "opencodeModel": "kimi-code/k3",     // opencode artifact model
  "claudeModel": "sonnet"              // Claude Code artifact model (default: inherit)
}
```

The Claude Code artifact omits `model:` by default — it inherits whatever
the session runs.

## Engine skills in every brain (v3.2)

`export-local` also installs the engine's skills, and `init` does the same
for a new brain whose roster has a hub. The engine ships them in
`templates/skills/<name>/`. `dream` folds working and episodic notes into
fewer pages without losing lineage ([dreaming.md](dreaming.md)). `claims`
(v3.2.4) writes, converts and reviews a claims file, one section per
claim with its argument
([lineage.md](lineage.md#a-claim-as-its-own-section-v324)).

A brain whose roster has no hub agent (a household, a team with one
operations agent) exports no interactive agent by default and still gets
the skills (v3.2.4; it used to stop with an error before installing
them).

```bash
pnpm cli export-local --instance ../my-brain
# installed skill .claude/skills/claims
# installed skill .claude/skills/dream
# linked .agents/skills -> ../.claude/skills (Codex finds the skills there)
```

- **What is copied.** `SKILL.md`, `references/` and `scripts/`, never the
  skill's `evals/` (answer keys and fixtures stay in the engine).
- **The stamp.** Each installed skill carries `.anima-mesh-skill.json`
  (`{ "engine": "anima-mesh", "version": "<engine version>" }`, never a
  path). A rerun replaces only stamped folders. A folder of the same name
  without a stamp is the brain's own skill: it is left untouched, and
  `export-local` says so.
- **Codex.** `.agents/skills -> ../.claude/skills` is created only when
  `.agents/skills` is absent.
- **Wherever the brain runs.** The installed skill is plain files committed
  with the brain: git or a synced folder, local mode, any machine with
  Claude Code or Codex. Rerun `export-local` after each engine pin bump.
- **How its scripts find the engine.** `engine.localPath` in
  `animamesh.config.json`, relative to the brain (for example
  `"engine": { "localPath": "../anima-mesh" }`), then the
  `ANIMA_MESH_ENGINE` environment variable. They run the engine's built CLI,
  else its tsx; otherwise they print the exact command to run by hand. No
  committed file holds an absolute path.
- **Without the scripts.** On a laptop that runs nothing new, the agent
  follows the skill's references, which hold every rule the engine's check
  enforces, and the check runs wherever the engine runs for that brain.

## Sharing agent workflows with Codex

Claude remains the primary authoring surface for local assets. `export-local`
still generates the two artifacts above. To expose an existing agent to
both assistants, add a small `.claude/skills/<slug>/SKILL.md` that tells the
assistant to read `../../agents/<slug>.md` in full before working. Expose the
skills directory through `.agents/skills -> ../.claude/skills`. The reference
skill reads the current agent file, so persona changes flow through after
`export-local` without copying a prompt. Add or remove the wrapper with its
source agent. See the [subagent PoC wrappers](../references/poc/claude/agent-sdk-subagents-poc/.claude/skills/).

In Codex, invoke `$<slug>` or ask it to read the original agent file and adopt
the role in the current chat. Launch from the owning project to discover its
local skills. Delegating that workflow is a separate user request; pass the
same original source and constraints to the available subagent tool. Claude
continues to use its native agent entry points as well as the shared skills.
This matches OpenAI's [guidance for portable agent workflows](https://developers.openai.com/plugins/guides/submit-claude-plugin).

Claude `model:` and `tools:` metadata do not configure Codex. Use the current
session's model and permissions, honor the agent's restrictions, and report
missing capabilities before dependent work. Reading instructions does not
install a tool or create a separate permission sandbox.

Skills share their full directory, including scripts and references.
Portable commands should use that same shared skill directory. Hooks,
permissions, and MCP configuration need explicit mapping and a working check
in each tool. Do not link private settings or credentials between tools.

## Defect reports — the feedback loop into the engine

An agent whose whitelist carries `defect-report` reports engine bugs —
in the standard posture they **file directly as public engine-repo issues
in the same run**, with a private draft only as the fallback:

- **Scheduled/direction runs**: end output with a fenced block —

  ~~~
  ```defect-report
  title: <one line, engine-generic>
  ---
  <repro, expected vs actual, engine version if known>
  ```
  ~~~

  The harness gates it (ladder level + whitelist), then files it as an
  issue when it can (cap 2/run, ledgered `defect-filed`, title-deduped —
  a recurring bug is one issue, not one per beat) or writes
  `<drafts>/defects/<slug>.md` riding the run's own commit when it can't
  (ledgered `defect-drafted`; same title → same file, refreshed).
- **Interactive sessions**: the generated artifacts instruct the same
  capture, with filing as a separate step.

**The standard posture (v0.11.2, issue-first since v0.11.4) is a
standing instance PAT**: set the `GITHUB_DEFECTS_TOKEN` Worker secret
(Issues R/W on the engine repo; a year-long expiry is the intended shape
— put the renewal on a calendar) and runs file leak-clean reports
directly as issues, keeping **no draft** — the issue tracker is the
record. A draft appears only when filing can't happen: no token, an
identity-leak hit, or an API failure. One token per instance — every
brain that carries it can open issues.

**Tokenless tiers promote drafts deliberately:**

```bash
anima-mesh defect list  [--instance dir]          # what's captured, filed or leaky
anima-mesh defect file <slug> | --all [--instance dir]
```

`defect file` re-runs the **identity leak guard** on the CURRENT file
content — the engine repo is public, so a draft containing the principal's
or persona's names or emails is skipped, never filed, never rewritten
(D2/D13; clean it up by hand first). Clean drafts become issues (label
`defect`, title-deduped against open issues) and the URL is written back
into the draft's `filed:` frontmatter. Credential for this local step: env
`GITHUB_DEFECTS_TOKEN`/`GITHUB_TOKEN`, else the `gh` CLI session.

Grant the whitelist entry deliberately: it belongs on L3 agents whose
judgment you already trust with reversible actions. Shipped templates do
not include it — L1 report-only agents would only generate denials — but
granting it to the hub at its L3 promotion is the STANDARD posture for a
new instance, alongside minting the instance PAT. Interactive artifacts
compiled for a `defect-report` agent carry the same issue-first
instructions (file via the local `gh` session; draft only when filing
can't happen). Every step of the loop that must be trustworthy is
deterministic code, not model judgment: whitelist + ladder gate, the
identity-leak guard, title-dedup, the ledger entry. The model only writes
the report.
