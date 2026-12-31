# CLAUDE.md — anima-mesh (public engine)

Working agreements for AI sessions in this repo. Read [README.md](README.md)
first for what AnimaMesh is, then [docs/README.md](docs/README.md) — the
operator's shelf, with a read order for new sessions; this file is about how
to work on the code.

Planning for a release lives in `ai-docs/<yyyy-mm-dd>-<slug>/`: intent,
spec, decisions, build plan, definition of done, a goal file and prompt
logs. A session building a planned release starts at that folder's
`GOAL.md` (v3.2: [ai-docs/2026-12-12-v3-2-traceable-memory/](ai-docs/2026-12-12-v3-2-traceable-memory/GOAL.md)).
Private rollout notes that name real brains go in `local-only/`, which git
ignores.

## Claude and Codex

Claude remains the primary assistant. This file is the canonical working
agreement for both tools; [AGENTS.md](AGENTS.md) directs Codex here. Update
shared instructions here rather than maintaining a separate Codex copy.

- Skills live in `.claude/skills/`; `.agents/skills` is a relative symlink
  to that directory for Codex discovery. Edit only the originals. Codex
  supports this layout ([official documentation](https://learn.chatgpt.com/docs/build-skills)).
- `.claude/` is the primary home for skills, agents, commands, and supporting
  resources. Codex uses links or small reference wrappers, with no separate
  copy of the behavior to maintain.
- Agent workflows are exposed through skills in `.claude/skills/` that read
  the original `.claude/agents/<name>.md`. Add or remove a reference skill
  with its source agent; keep the workflow in the original. This follows
  OpenAI's [guidance for portable agent workflows](https://developers.openai.com/plugins/guides/submit-claude-plugin).
- The root has no Claude agent roster. Launch Codex in the subagent PoC to
  discover `$code-validator` and `$task-researcher`. These load the role in
  the current chat; delegation requires a user request and available agent
  tools. The skills PoC also exposes its local Claude skills through its own
  `.agents/skills` link.
- Claude settings, permissions, hooks, and MCP registrations need explicit
  Codex configuration. Never symlink `settings.local.json` or credentials
  into Codex config. No shared hooks, commands, or MCP config are currently
  tracked here. Future portable commands should use the shared skills;
  hooks or integrations need an adapter and a working check in each tool.
- Nested PoCs with a `CLAUDE.md` have a small `AGENTS.md` reference beside
  it. Read their local guidance when working there. Keep that guidance
  scoped to the PoC; the engine's invariants still apply.
- Instance personas and interactive agent artifacts are generated from
  instance concepts by `export-local`. A shared role skill reads the Claude
  artifact; persona edits still go upstream to the concept, followed by
  `export-local`. Repo instruction sharing does not change configured
  production models, providers, or harnesses.

## The one hard rule

**This repo is public and instance-agnostic.** It must never name, reference,
or leak any particular company, person's private data, or agent persona that
uses the engine. Identity is configuration (`{{PLACEHOLDER}}` vars in
templates, `animamesh.config.json` in instances) — never a literal in engine
code, templates, tests, or docs. Before any commit: scan the diff for instance
names, real emails, and secrets. `.env*` files never enter this repo.
When unsure whether knowledge is engine-general or instance-specific, run the
checklist in [docs/engine-vs-instance.md](docs/engine-vs-instance.md).
Platform lessons learned in production go in [docs/learnings/](docs/learnings/README.md)
— symptom-first, with evidence, de-identified.

## Commands

```bash
pnpm verify        # typecheck + test + BOTH Workers' install, typecheck + suites — green before every commit; CI runs it on every push
pnpm test          # vitest run (src suite)
pnpm typecheck     # tsc --noEmit (covers src/ AND test/)
pnpm typecheck:worker  # tsc -p workers/heartbeat (Workers types); test:worker runs its workerd suite
pnpm typecheck:web     # tsc -p workers/web; test:web runs its suite
pnpm test:live     # live seam gates (skipped without LIVE_* env)
pnpm cli <cmd>     # run the CLI from source (tsx src/cli.ts)
pnpm build         # emit dist/ (tsconfig.build.json)
```

## Architecture in one screen

```
src/
  okf/          OKF v0.3 (v3.0.0; docs/okf-v0.3.md). frontmatter parse/
                serialize · bundle loader · conformance (profiles: "okf" =
                SPEC §11, families as warnings; "animamesh" adds root index/
                log, constitution/agent rules) · trust.ts (Workers-safe:
                actors, trust tiers, lifecycle, stale_after, provenance,
                family checks, trustDigest) · log.ts (newest-first
                addLogEntry, checkLog, convertLegacyLog - every log writer
                goes through it) · migrate.ts (`okf migrate`: mechanical
                v0.1/v0.2→v0.3, never edits trust or frozen
                files, holds the version while a path is ambiguous) ·
                lineage.ts (`okf lineage`: typed backward edges via
                x-animamesh-role, per-edge snapshots) · upgrade-check.ts
                (`okf upgrade-check --since <rev>`: the upgrade gates
                against a git baseline, v3.0.1) · schema.ts
                (concept-type schemas: the ontology contract; `status` is
                reserved for lifecycle) · ontology.ts (derived type catalog
                + link graph) · v3.2: facts.ts (Workers-safe: dated sources
                of truth, x-animamesh-history, edge as-of, successors,
                the 3.2 marker, V32_RULES) · claims.ts (footnote coverage
                checks, derived claim tiers, okf credit; v3.2.4: in a
                `type: claims` file a heading that opens with an id and has
                Evidence/Argument/Limits/Serves lines under it is ONE claim, and
                `x-animamesh-claims` names the claims an output took;
                nothing else is read differently) · claims-check.ts
                (v3.2.4: `okf claims plan` and `okf claims check`, rules
                K1-K10 - the shape is whole and a rewrite lost nothing;
                the claims skill does the writing and the reviewing) ·
                request.ts (v3.3, Workers-safe: a request read as points,
                and what it cannot count; `x-animamesh-points` settles it) ·
                claims-answers.ts (v3.3, Workers-safe: `okf claims answers`,
                a request's numbered points against the claims that serve
                them and the outputs that took those; a point is left out
                only by a named person, `x-animamesh-left-out`) ·
                dream.ts (`okf
                dream plan` and `okf dream check`, rules D1-D16; the
                skill does the dreaming) · lineage.ts adds "fact changed
                since cited", "absorbed into" and "upstream changed via",
                and (v3.2.3) follows `brain://` sources through what a
                linked brain shares, where unshared reads the same as
                missing; migrate.ts adds `--to 3.2` (opt-in marker)
  ledger/       append-only JSONL ledger + integrity/completeness assertions;
                synced brains (v2.4) append per-machine shards, reads merge
                every shard and conflict copy, dedup exact lines, order by ts
  gates/        ApprovalStore (file-based needs-you) · gatekeeper (constitution
                gates + ladder enforcement — GateViolation on any breach)
  autonomy/     L1→L4 ladder; external actions ALWAYS gated, even at L4
  agents/       AgentConcept from concept files · D11 commercial dual-gate
  providers/    THE CHOKEPOINT: AgentWorkerProvider seam + registry.
                index.ts is the Workers-safe core (moonshot-api, anthropic-api,
                fake, CLOUD_HARNESSES, resolveProvider(harness, ctx?));
                node-providers.ts registers the subprocess ones on import
                (claude-code, claude-agent-sdk, opencode) — Node entrypoints only.
                Every adapter DECLARES capabilities (types.ts:
                ProviderCapabilities — fileReads/webSearch; undeclared reads
                as NO_CAPABILITIES) and the prompt states them to the agent;
                `web: <n>` frontmatter budgets server-side web search where
                granted (anthropic-api: web_search tool + pause_turn
                continuation + thinking-budget retry).
                anthropic-api = subscription OAuth over plain fetch; its system
                prompt SHAPE is load-bearing (docs/learnings/2026-07-12)
  instance/     config loading/resolution · storage-core.ts (v2.4: conflict
                copies, portable names, machine ids; Workers-safe) · atomic.ts
                (temp+rename writes; only ENOENT reads as missing) · doctor.ts
                (`anima-mesh doctor`) · local-mode.ts (v2.3.6: "mode":
                "local" refusals - console delivery, no network sources or web
                search, no public issues, no cloud tier) · THE STORAGE SEAM: store.ts
                interface, store-fs (local), store-github (tarball read,
                one commit per flush, never force) · tar.ts · github-auth.ts
                · env(-core).ts — the env-injection primitive every provider,
                source, and the defect filer read through
  harness/      run-core/heartbeat-core (Workers-safe; store required;
                tz-aware dates; cloudTier skips non-CLOUD_HARNESSES; the
                EFFECTIVE harness — after config cognition.overrides — is
                what's gated and recorded) with run.ts/heartbeat.ts Node
                wrappers · direction-core (inbound message → ONE agentic run;
                direction-* ledger actions so directions never eat the daily
                dedup; dot-named artifacts so brief delivery skips them) ·
                verifiers(-core) · the three propose/dispose write paths:
                schedule.ts (wakes/pauses/cadence + schedule-request),
                drafts.ts (path-jailed draft-request; v3.2.5: a full
                replacement is refused over an existing draft longer than
                a run is shown), defects.ts
                (defect-report → public engine issue, leak-guarded) · focus.ts (v2.3.5:
                ops/focus.md inlined first, Top-of-mind links inlined for the hub,
                the brief format, focus-update from the principal only)
  channels/     brief-core.ts (the three-line digest: ## Brief lines, ## Also
                list + report link) · delivery registry (registry.ts, Workers-safe: discord/notion/
                gmail/console, injected env) · index.ts fs wrapper
  brains/       the mesh of brains (v2.0): core.ts (Workers-safe) = brain
                identity, links declared on both sides, `share:` grants +
                mandatory `markings:`, computeExport (the EXPORTER decides),
                read-only linked stores, members/roles, inherited gates;
                local.ts/inspect.ts (Node) = sibling checkouts, `brains`
                view, `brains sync` (materialized parent constitutions) ·
                linked-core.ts (v3.2.3, Workers-safe) = what each linked
                brain SHARES, as bundles of shared concepts only, for
                cross-brain lineage (reads the export view, never a
                linked bundle) · links go up, copies come down: a shared
                brain never cites a member's brain (core.ts mayCiteAcross,
                `animamesh/source-not-open`, and the prompt's words per link)
  connect/      Node-only one-time consents: google.ts = loopback PKCE for
                the principal's gmail.readonly + calendar.readonly
  sources/      READ-ONLY external context (agents opt in via `sources:`
                frontmatter; inlined at prompt assembly; failures become
                honest sections, never aborted runs) · msgraph.ts = the
                'onedrive' cabinet source (refresh-token grant, bounded BFS
                listing, shortcut/remoteItem traversal, budgeted text-content
                inlining — README/index first then most-recent, per-file
                failures honest, not-read files marked; github-docs stays
                listing-only) ·
                github-docs.ts = git-hosted corpus (REST on Workers,
                local-files.ts working tree on Node) · brains.ts = what
                linked brains share (local checkout or per-link token) ·
                google.ts = the PRINCIPAL's gmail + google-calendar,
                redacted in code, framed untrusted · link-tokens.ts
                (v3.3.5, Workers-safe: a random string in a link goes,
                known document links stay; runs once, last) · mail-text.ts
                (v3.2.5, Workers-safe: an HTML mail body as text, by
                hand, so a full message read is the message) · registry.ts
  local/        the interactive tier: agents-core.ts composes any agent
                concept + instance identity into .claude/agents/ +
                .opencode/agents/ artifacts (export-local; init runs it
                when the roster has a hub) · skills.ts (v3.2) installs the
                engine's skills (templates/skills/<name>/, the dream skill)
                into .claude/skills/, stamped, never their evals/
  telemetry/    v3.2, opt-in: otlp-core.ts (Workers-safe OTLP/JSON built by
                hand: run spans from the ledger, one execute_tool span per
                edit-hook edit) · files.ts (Node: traces/ next to the
                ledger, okf trace, "written in" for okf lineage)
  defects/      report-core.ts (identity-leak guard, title dedup, 2/run cap,
                issue creation — Workers-safe) · file.ts (promote fallback
                drafts: `defect list|file`)
  a2a/          agent card: card-core.ts pure assembly · card.ts fs wrapper
  init/         interview (file/flags/interactive/agentic) · scaffoldBrain
                (acceptance test: its own output must pass conformance)
  cli.ts        init/validate/run/gate/report/deliver/heartbeat/card/
                export-local/defect/brains/ontology/okf/connect/templates -
                main(argv) → exit code,
                driven in-process by tests; `github:owner/repo#ref`
                instance scheme runs against a remote brain
workers/heartbeat/  the cloud tier: Worker + HeartbeatDO (DST-correct daily
                alarm, beat mutex) + DirectionDO (direction queue, Ed25519
                Discord interactions, optional Gmail poll, daily budget) —
                own workspace, pure Web platform; deploy config lives in the
                INSTANCE repo
workers/web/    the principal's dashboard Worker: in-Worker Google OIDC,
                email allowlist re-checked per request, narrow env (no
                cognition/persona secrets) — see workers/web/README.md
templates/agents/   the shipped roster (see templates/README.md)
templates/skills/   engine skills every brain gets via export-local (dream,
                    whose evals/ stay in the engine; claims, v3.2.4:
                    write, convert and review a claims file)
test/               regression suite (see test/README.md)
references/poc/     read-only PoC examples — NOT engine code, excluded from tsconfig
```

## Design invariants (do not regress)

1. **Safety in code, never prompts.** Gates, ladder, ledger, and verifiers are
   deterministic. If a safety property is only stated in a prompt, it doesn't
   exist.
2. **Deterministic code is confined to four jobs**: heartbeat plumbing, gate
   enforcement, ledger appends, verifiers. Don't add scripted business logic
   between wake-up and gate — that space belongs to model judgment.
3. **Providers only via the chokepoint.** New model/harness = new
   `AgentWorkerProvider` adapter + registry entry. Never scatter model calls.
4. **The ledger is append-only.** No truncation, no rewrites, anywhere.
5. **Conformance is the contract.** Anything that changes bundle expectations
   must update `okf/conformance.ts` AND its tests AND `init/scaffold.ts`
   together — init output must always pass the current checker.
6. **Every safety property gets a behavioral test.** A gate without a test
   proving it throws is not a gate.
7. **The Worker bundle is pure Web platform.** Nothing reachable from
   `workers/heartbeat/src/index.ts` may import `node:*`, subprocess
   providers, or fs-backed modules — `test/workers-imports.test.ts` enforces
   it. New shared code goes in a `*-core.ts` module; Node conveniences wrap
   it. The GitHub store never force-updates a ref, and global `fetch` must be
   wrapped, not aliased (Workers reject rebound `this`).

## Conventions

- ESM throughout (`"type": "module"`): imports use `.js` suffixes, no
  `require()`, no `__dirname` (use `fileURLToPath(import.meta.url)`).
- TypeScript strict + `noUncheckedIndexedAccess`; tests are typechecked too.
- Runtime deps: only `yaml`, `@anthropic-ai/claude-agent-sdk` (lazily
  imported by its provider) and `unpdf` (reads the text of a PDF in the cabinet). Adding one needs a strong reason.
- Tests build fixtures in temp dirs via `test/helpers.ts` (`makeTree`,
  `concept`, `minimalAnimaMeshFiles`) — no static fixture files, no network,
  no real model calls (use `FakeProvider`).
- Real-harness changes (claude-code/opencode adapters) can't run in CI —
  verify them against a live instance and record findings in the commit body.

## Releases

`private: true` guards against accidental npm publish (name unconfirmed).
Release = git tag `vX.Y.Z`; instances pin by tag and upgrade by deliberate ref
bump.

**Versioning policy (operator direction, 2026-08-02): patch is the default.**
Bug fixes AND incremental enhancements — including small capabilities that
extend the current line — ship as patch tags (`vX.Y.Z+1`). A minor bump
(`vX.Y+1.0`) is reserved for a truly new feature line, and it is **planned
and explicitly agreed with the operator before the work starts** — never
chosen opportunistically mid-session because a change feels feature-shaped.
When in doubt, it's a patch.

**2.0.0 (2026-10-10) was an operator-chosen major**: the mesh of brains
(layering + multi-player) changed what the engine is for. The pre-release
cuts v0.18.0/v0.18.1 were folded into it. The same policy continues from
2.0: patch by default (`v2.0.Z+1`), minors and majors planned and agreed.

**3.0.0 (2026-12-06) is an operator-chosen major**: OKF v0.3 changes what
the engine reports about existing brains (trust from current checks only,
path resolution, untyped files as errors in a brain) and adds the lineage
convention. Policy unchanged: patch by default, minors and majors agreed.

For every minor or major release, attempt to update [README.md](README.md) to
explain what changed and remove deprecated or no-longer-applicable material,
and update [CHANGELOG.md](CHANGELOG.md). Patch releases roll into their
minor's CHANGELOG section rather than getting their own.
