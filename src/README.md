# src/ — architecture map

Read [../CLAUDE.md](../CLAUDE.md) for working agreements. This is the
module-by-module tour, in dependency order (each layer only imports from the
ones above it).

## okf/ — the knowledge layer

- `frontmatter.ts` — parse/serialize one concept file (YAML frontmatter +
  markdown body). Returns `null` for no-frontmatter files, **throws** on
  malformed YAML — silent repair would mask corruption in an organization's
  knowledge.
- `bundle.ts` — walk a bundle dir into `{root, concepts[]}`. Tolerant loader:
  parse problems are *recorded* on the concept (`missingFrontmatter`,
  `parseError`) so conformance can report them all at once.
- `bundle-core.ts` — the bundle types + pure helpers (`getConcept`,
  `conceptsByType`), Workers-safe: the okf/ instance of the core/node split
  (disk walking stays in `bundle.ts`; remote loading in
  `instance/store-github.ts`).
- `conformance.ts` — the validator. Profile `okf` = OKF v0.3 SPEC §11: every
  frontmatter block parses; a `.md` without frontmatter or `type` is not a
  concept (a warning); `index.md`/`log.md` (reserved at any level) are
  structure, not concepts; the families, path fields (§6.2, with the §12.1
  root fallback for v0.2 bundles), index/log shape, and the root
  `okf_version` are warnings (the spec forbids rejecting on them). Profile
  `animamesh` adds: every bundle `.md` is a concept (`animamesh/untyped-md`),
  document-store paths carry a scheme (`animamesh/store-path`), root index +
  log present, constitution
  present and `immutable: true`, decisions/events dated, agent concepts
  declare `model`/`harness`/`level` (and warns on read-source opt-ins still
  under `sources:`). Broken links, relative or `/bundle-relative`, are
  warnings, not errors.
- `trust.ts` - OKF v0.3 consumer side (v2.2.0, v0.3 rules since v3.0.0),
  Workers-safe: `parseActor` (any `<scheme>:<id>`, only `human:` is human,
  or `<producer>/<version>`), `trustTier` (from CURRENT verifications only:
  `at` >= `generated.at`; a bare mapping is a one-element list),
  `lifecycle` (unknown status is not stable), `supersededBy`, `isStale`
  (unparseable is never fresh), `provenance`, `generatedAt` (falls back to
  v0.1 `timestamp` only when `generated` is absent), date-only timestamps
  (UTC midnight), the lineage role vocabulary,
  `checkFamilies` (the warnings), `trustDigest` (behind `okf trust` and the
  harness's *Knowledge trust* section).
- `log.ts` - OKF log files: `addLogEntry` (newest first, top of the
  day's `## YYYY-MM-DD` group; every engine log writer uses it), `checkLog`,
  and `convertLegacyLog` (moves entries, never rewrites their words).
- `migrate.ts` - `okf migrate`: the mechanical v0.1/v0.2→v0.3 rewrite,
  line-level so YAML comments and CRLF survive; keeps root bundle metadata;
  prefixes root-only bare paths with `/` and holds `okf_version` while any
  path is ambiguous; never edits trust, timestamps or frozen files;
  everything needing judgment (who verified, verifications v0.3 no longer
  counts, store paths, domain `status`) is reported, never guessed.
- `upgrade-check.ts` - `okf upgrade-check` (v3.0.1), pure: twelve gates (U0-U11)
  comparing the bundle at a baseline (a git revision, or since v3.0.2 a copy of
  the brain's folder) with the bundle now (FAIL exits 1).
- `lineage.ts` - `okf lineage` (v3.0.0), Workers-safe: v0.3 path-field
  resolution, typed backward edges (`x-animamesh-role` on `sources`),
  computed downstream, "upstream changed" against the edge's
  `last_modified` snapshot.
- `schema.ts` - the ontology layer (v2.0): `concept-type` concepts declare a
  type's properties (kinds, required, enums, lists, typed links);
  `checkSchemas` enforces them (warnings, errors when `strict: true`) and
  validates the schemas themselves. Runs inside `checkConformance` (rule R5)
  for both profiles; opt-in per type.
- `ontology.ts` - `buildOntology`/`formatOntology`: the derived view (type
  catalog, schema coverage, link types between concept types, `brain://`
  references). Pure; behind `anima-mesh ontology`.
- `conformance-fs.ts` — `diskLinkChecker`, the Node-only link checker the CLI
  passes into `checkConformance`: disk fidelity, resolved against the
  concept's absolute path.

## ledger/ — the audit seam

`Ledger` appends JSONL, never truncates. `integrity()` (every line parses) and
`assertRunLogged()` (every declared action appeared) are the deterministic
assertions verifiers build on.

## gates/ + autonomy/ — the safety layer

- `autonomy/ladder.ts` — L1 report → L2 +draft → L3 +whitelisted reversible →
  L4 +external. `requiresGate("external")` is `true` unconditionally: L4 never
  exempts an action from its gate.
- `gates/approvals.ts` — file-based approval records (`<id>.json`), one per
  consequential action. Decisions are terminal (no un-approving).
- `gates/gatekeeper.ts` — `assertActionAllowed` throws `GateViolation` unless
  (1) the ladder allows the category, (2) reversible actions are whitelisted,
  (3) gated types carry a *matching approved* record. Gated-type vocabulary
  loads from the constitution concept as a **union with the built-in floor** —
  a constitution can add gates, never remove them.

## agents/ + instance/ — configuration as knowledge

- `agents/concept.ts` — an agent IS its concept file: `level`, `model`,
  `harness`, `whitelist`, `commercial` in frontmatter; the job description is
  the body. `assertActivatable` enforces the commercial dual gate
  (boundary map verified AND trigger/waiver) from `animamesh.config.json`.
- `instance/config.ts` — resolve an instance root (config + bundle + ledger +
  approvals + reports + drafts paths). Shape/defaults live in `config-core.ts`
  (Workers-safe).
- `instance/env.ts` / `env-core.ts` — the env-injection primitive every
  provider, source, channel, and the defect filer read through: `getEnv`
  (injected env first, `process.env` fallback, guarded for Workers) in core;
  `loadInstanceEnv` — the dependency-free `.env`/`.env.local` reader — in the
  Node half. It is what makes `run --instance github:…` work from a laptop
  checkout, and values never leave the process: callers read what they need
  by name and nothing logs them.
- **`instance/store.ts` — the storage seam.** Everything the harness touches
  at run time (`loadConfig`/`loadBundle`/reports/ledger/approvals/`flush`)
  behind one async interface, with read-your-writes semantics. The
  implementations:
  - `store-overlay.ts` - v3.0.1: wraps any store and keeps every write in
    memory (`anima-mesh prompt` renders a real prompt through it, writing nothing);
  - `store-fs.ts` — the local-directory behavior, extracted verbatim;
    `flush()` is a no-op (writes were immediate).
  - `store-github.ts` — the instance over HTTPS: one tarball snapshot at a
    pinned commit (`tar.ts`, a Workers-safe ~100-line reader), writes
    buffered in memory (full-file writes + replayable ledger appends), then
    **exactly one commit per `flush()`** via the git data API —
    `force: false`, one re-snapshot retry on a moved ref, then a loud
    failure. Committer identity `animamesh-cloud` so `git log` attributes
    the writer. `github-auth.ts` isolates token minting: GitHub App
    installation tokens (RS256 JWT via WebCrypto, cached ~55 min, loud fail
    on partial config) with a PAT path when no App var is set — the swap
    landed in v0.8 and touched only that file, as designed.

## providers/ — the chokepoint

`AgentWorkerProvider` = `{name, capabilities?, assertConfigured(), run(opts)}`.
Everything model-related crosses this seam and nothing else does.

- `types.ts` — the contract, including the v0.12 capability seam:
  `ProviderCapabilities` (`fileReads`, `webSearch`) declared per provider,
  read through `providerCapabilities()` — an undeclared provider is
  `NO_CAPABILITIES`, nothing claimed, nothing offered. The harness states
  the capabilities to the agent in its prompt AFTER the job description and
  says they win — a job is written once, capabilities change with every
  harness swap and override (engine issue #4: an agent told to "budget ~8
  web fetches" on a tool-less harness reported a tool failure that had never
  been a tool). `web: <n>` in an agent's frontmatter budgets searches per
  run; the harness grants it only when the effective harness declares
  `webSearch`, and refuses it OUT LOUD in the prompt otherwise.
- `index.ts` — the registry **core** (Workers-safe): only fetch-based
  providers imported here. Exports `CLOUD_HARNESSES` — the single definition
  of what a cloud beat may run — and `resolveProvider(harness, ctx?)`, where
  `ctx` (`ApiProviderContext`: injected env + fetchImpl) binds API providers
  to Worker secrets or an instance's `.env` files.
- `moonshot-api.ts` — OpenAI-compatible chat completions by pure fetch.
  `MOONSHOT_BASE_URL` overrides the endpoint (subscription keys are
  endpoint-scoped); 429/5xx backoff; no `temperature` (some models
  hard-reject non-defaults); tokens surfaced to the ledger. Declares zero
  capabilities (`fileReads: false, webSearch: false`) — deliberately, until
  Moonshot's `$web_search` builtin is wired: claiming web here would
  recreate issue #4 on this harness.
- `anthropic-api.ts` — Claude Messages API by pure fetch on a subscription
  OAuth token (`CLAUDE_CODE_OAUTH_TOKEN`): Workers-capable Claude cognition,
  no SDK, no subprocess, no metered key. **The system prompt shape is
  load-bearing**: identity sentence as its own first block, or the gateway
  rejects large requests (docs/learnings/2026-07-12). Error paths
  distinguish quota 429s (window status + reset time appended) from
  request-shape 429s, and name HTML block pages instead of spraying markup.
  Web search is server-side (`web_search_20250305` in the SAME Messages call
  — no client tool loop, so it runs unchanged on Workers), with `pause_turn`
  continuation up to MAX_TURNS=6 and a never-converging sweep returned as
  partial output, flagged `degraded`. A gateway that refuses the tool
  degrades the run instead of failing the beat: retry without tools, a
  capability correction appended mid-prompt ("say which checks could not
  run"), `degraded` on the result. A thinking-only `max_tokens` response
  retries once with thinking disabled
  ([docs/learnings/2026-07-18-adaptive-thinking-output-budget.md](../docs/learnings/2026-07-18-adaptive-thinking-output-budget.md)).
- `node-providers.ts` — the subprocess providers, registered as an import
  side effect by Node entrypoints only (never by `workers/`):
  - `claude-code.ts` — spawns `claude -p … --output-format text`. Declares
    `{fileReads: true, webSearch: false}`.
  - `subprocess-env.ts` - what the CLI harnesses inherit: the shell env plus
    ONLY their auth keys from the instance env (`CLI_AUTH_ENV`), and the
    failure text (stderr, else stdout - `claude -p` prints auth errors on
    stdout).
  - `claude-agent-sdk.ts` — Claude via `@anthropic-ai/claude-agent-sdk`
    (lazy import; read-only tools, no settings bleed). Two harnesses:
    `claude-agent-sdk` on `CLAUDE_CODE_OAUTH_TOKEN` (the subscription) and
    `claude-agent-sdk-api-key` on `ANTHROPIC_API_KEY` (credits). Each strips
    the other's credential and refuses a run the SDK reports as on the other
    bill. Laptop-only by architecture: the SDK spawns a bundled CLI. Declares
    `{fileReads: true, webSearch: true}` — it whitelists its own tools, so
    both answers are facts, not guesses. With `tools: "none"` (the
    multiplayer harness) the model gets its prompt and nothing of the
    machine, and both are false.
  - `opencode.ts` — long-lived `opencode serve` **per working directory**
    (the session's relative reads must resolve against the instance), REST
    session + message, SSE `/event` tap for live tool-firing progress.
    Declares `{fileReads: true, webSearch: false}`.

  The two CLI harnesses under-claim web deliberately: they run with the
  local install's default permissions, so web access varies by machine and
  is not something this seam can promise. Under-claiming costs a sentence
  of prompt; over-claiming costs a fabricated research week.
- `fake.ts` — deterministic, records calls; the regression suite's provider.

## harness/ — one heartbeat

Core/node split throughout: the `*-core.ts` modules are Workers-safe (store
required, no filesystem); the unsuffixed modules are Node wrappers that
default the store to the local directory and register subprocess providers.

- `run-core.ts` — `runAgentCore`: load via store → find agent → activation +
  ladder checks → assemble prompt (job + inlined `index.md`/`ops/*` incl. the
  `ops/nags.md` persistent-reminder surface + latest mesh reports + pending
  approvals) → provider.run with **cwd = bundle root** (fs stores) → harness
  writes the report artifact (L1 contract: the agent causes no side effects)
  → ledger appends → verifiers → flush (`per-run` default; `caller` batches a
  whole beat into one commit). Injected `now` freezes all timestamps;
  injected `timeZone` keeps datestamps and daily dedup honest on UTC runtimes.
- `heartbeat-core.ts` — the scheduled wake: **daily = "not yet today"
  (calendar, tz-aware — a late-night manual run never eats the morning
  brief)**; weekly/monthly/quarterly are hour-thresholds under-period for
  cron drift; spokes first, hub last; **one spoke's failure never aborts the
  beat**; commercial agents skip while dual-gated; `cloudTier: true` skips
  any harness not in `CLOUD_HARNESSES`, with reason.
- `schedule.ts` — the `ops/schedule.md` surface (`SCHEDULE_RELPATH`): `wake:`
  (run at the next beat regardless of cadence, consumed in the beat's own
  commit), `pause:` (skipped until removed — pause beats wake, and the
  contradiction stays on file), `cadence:` (per-agent overrides of declared
  `heartbeat:` — declared vs. effective, the cognition-overrides pattern).
  `scheduleFromBundle` reads it tolerantly; `effectiveCadence` feeds the due
  decision; `mutateSchedule` applies edits through the store; and
  `parseScheduleRequest` is the gated path — a hub with `schedule-update`
  whitelisted may end its report with a `schedule-request` block that wakes
  other agents (model proposes, code disposes, ledgered).
- `direction-core.ts` — `runDirectionCore`: the second entry point beside the
  heartbeat. An inbound principal message (Discord interaction, polled email)
  becomes ONE agentic run with full bundle context; the model decides the
  disposition itself (answer / recommend / flag / "nothing to do") — no
  keyword routing. Ledger actions are `direction-*` (never `run-*`, so a
  midday direction can't eat tomorrow's daily dedup); the artifact is
  `{date}-{agent}.direction-{runid}.md` (the dot keeps brief delivery blind
  to it); replies are cut at 1900 chars for channel limits. Sender gating
  and budgets live at the channel edge (the Worker), not here.
- `drafts.ts` — `draft-request` fenced blocks: parse → gate (level +
  `draft-write` whitelist) → path-jail to the drafts dir → write in the
  run's own flush → ledger. Model proposes, code disposes.
- `defects.ts` — `defect-report` fenced blocks: parse → gate (level +
  `defect-report` whitelist) → issue-first (v0.11.4): with the instance's
  standing PAT (`GITHUB_DEFECTS_TOKEN`) a leak-clean report files
  directly as a public engine-repo issue (ledger `defect-filed`, no
  draft); only when filing can't happen (no token, leak, API failure)
  does it capture as `<drafts>/defects/<slug>.md` via the store (rides
  the run's commit — NO extra credential; same title → same file; ledger
  `defect-drafted`). Tokenless instances promote drafts via the
  `defect file` CLI step (`defects/file.ts`); the identity-leak guard
  runs at the public boundary on every path (leaky ⇒ skipped + ledgered,
  never rewritten).
- `verifiers-core.ts` / `verifiers.ts` — the three seam checks
  (+ conformance): expected outputs exist, no gated ledger entry without its
  approval, all declared actions logged, bundle still conformant. Store-aware
  variants in core; disk-fidelity wrappers for the CLI.
- Cognition routing: `effectiveCognition(agent, config)` (in `agents/`)
  applies `config.cognition.overrides` — the declared harness/model stays
  the agent's identity; the override is what actually runs, is what the
  cloud gate judges, and is what evidence records.

## channels/ + a2a/ — reaching the principal, and the world

- `channels/registry.ts` (Workers-safe) — channel registry (discord bot-DM /
  webhook, slack bot / webhook, notion, gmail, console; all pure fetch with injected env) +
  `deliverLatestReportFromStore`. `channels/index.ts` adds the fs wrapper.
  Discord delivery never truncates a long report: it splits into sequential
  messages at paragraph boundaries (`CONTENT_LIMIT` 1900, with a runaway cap
  that clips only a pathological tail), so a brief arrives whole and in
  reading order.
  Slack delivery (`channels/slack.ts`, v2.3) posts the report as a `markdown`
  block (Slack renders standard Markdown, no conversion layer); in bot mode a
  long brief puts its head in the channel and the rest in that message's
  thread. The same module carries the inbound helpers the Worker's Events
  API edge uses (`cleanSlackText`, `slackConversationContext`) and the
  polled finder (`findSlackMentions`) behind the laptop tier's
  `harness/slack-listen.ts` (`anima-mesh slack listen`, v2.3.1).
- `a2a/card-core.ts` — the mesh's Agent Card assembled from a loaded bundle
  (`streaming: false` — short connections by design; dual-gated commercial
  agents are not advertised). `a2a/card.ts` is the fs wrapper.

## sources/ — external READ context

The inverse of channels: document stores an agent's prompt is assembled
*from*, read-only by construction (adapters expose listing + content reads,
nothing else). Agents opt in per-concept via `context-sources:` frontmatter;
`run-core` inlines each declared source's section at prompt-assembly time, so
L1 runs still need no tool access. Failure posture: unconfigured or
unreachable sources become honest prompt sections ("do not guess at cabinet
contents"), never aborted runs.

- `sources/msgraph.ts` — the `onedrive` source: Microsoft Graph via OAuth
  refresh token (secret optional — device-code public clients have none),
  bounded breadth-first cabinet listing that follows Teams/SharePoint
  shortcuts (`remoteItem`) into their remote drives, and clipped text-only
  file reads. Env contract in the module header; delegated read scopes only.
- `sources/github-docs.ts` — the `github-docs` source: a git-hosted document
  repo as read context. One corpus, two access paths: GitHub REST (one
  recursive git-trees call — pure fetch, runs on Workers) or a local working
  tree when `GITHUB_DOCS_LOCAL_PATH` is set AND the harness injected the
  `SourceFs` capability (Node tier — fresher, tokenless). Env contract in
  the module header; token falls back `GITHUB_DOCS_TOKEN` → `GITHUB_TOKEN`.
- `sources/local-files.ts` — the Node `SourceFs` implementation (bounded
  deterministic walk + root-escape-proof reads). Imports node built-ins, so
  it lives OUTSIDE the Worker import graph: `run.ts`/`heartbeat.ts` inject
  it; `workers-imports.test.ts` bans it from Worker entries.
- `sources/brains.ts` - the `brains` source (v2.0): what LINKED brains
  share with this one, opened read-only over a local checkout (Node, via the
  injected `openLocalBrain`) or the linked repo with the link's own
  `BRAIN_LINK_<ID>_TOKEN` (never `GITHUB_TOKEN`). Verifies the relationship
  from both sides before inlining anything; `readBrainPath` serves
  `brains: [<id>/<path>]` read-requests without becoming an existence
  oracle.
- `sources/google.ts` - the `gmail`, `google-calendar`, and `google-drive`
  sources: the PRINCIPAL's own account (not the persona's mailbox),
  read-only scopes on one OAuth client, `redactSensitive` applied in code to
  inlined text (`link-tokens.ts` takes the tokens out of sign-in links), every section framed as untrusted third-party data.
  Drive's recent listing states its window and pagination; `searchDrive`
  serves structured name/folder/MIME searches across all dates.
  `readDriveFile` serves text/PDF reads; explicit `readDriveImage` returns
  bounded, ephemeral pixels for vision providers. The shared retrieval
  loop in `harness/read-requests.ts` supports bounded search-to-image
  continuations for Drive agents on both beat and direction paths; it
  redacts subsequent model text and ledgers counts, never payloads.
  Env contract in the module header.
- `sources/registry.ts` — `sourceSections(names, ctx)`, the harness's one
  entry point.

## brains/ - the mesh of brains (v2.0)

- `core.ts` (Workers-safe) - brain identity, links and relations, members
  and roles (`effectiveMembers`, `assertMayDecide`), `share:` grants and
  `markings:` restrictions, `computeExport` (what a brain gives a reader,
  from the EXPORTER's config and markings only), `readOnlyStore`,
  `brainIssues` (config-aware checks for `validate`), and the inherited-gate
  helper the gatekeeper unions.
- `local.ts` (Node) - `localBrainOpener`: sibling checkouts for the `brains`
  source, injected by `run.ts`/`heartbeat.ts`.
- `inspect.ts` (Node) - `inspectBrains` (the "who can see what" view behind
  `anima-mesh brains`) and `syncInherited` (`brains sync`: materialize the
  ancestor constitutions under `bundle/inherited/`).

## connect/ - one-time consents (Node)

- `google.ts` - `anima-mesh connect google`: loopback PKCE consent for
  `gmail.readonly` + `calendar.readonly` + `drive.readonly`, refusing a
  token with any wider scope and warning on any the principal left out; the refresh token goes straight into `.env.local` (mode 600) and is
  never printed.

## workers/ — the cloud tier (repo root, own workspaces)

`workers/heartbeat/`: a Cloudflare Worker + two Durable Objects. `HeartbeatDO`
holds the DST-correct daily alarm (`alarm-time.ts`) and beat mutex;
`runCloudBeat` = `heartbeatCore` over a `GitHubInstanceStore` with fetch-based
cognition (`CLOUD_HARNESSES`), one commit per beat, brief delivery + failure
DM ("silence must mean success"). `DirectionDO` owns the inbound side:
Ed25519-verified Discord interactions (`interactions.ts`), sender allowlist,
per-day budget, optional Gmail poll, queue + immediate alarm drain →
`runDirectionCore`, deferred replies sent only after the evidence commit.
Routes: `/healthz`, token-gated `POST /beat`, `POST /interactions`,
`/.well-known/agent-card.json`. `test/workers-imports.test.ts` walks the
import graph and fails on any `node:*` or subprocess module. Deploy config
lives in the instance repo; `wrangler.example.jsonc` here is a template.

`workers/web/`: the principal's dashboard (in-Worker Google OIDC, allowlist
re-checked per request, narrow env) — see `workers/web/README.md`.

## init/ — a brain from nothing

- `templates.ts` — locate/fill `templates/agents/*` (`{{VAR}}` substitution,
  deliberately dumb).
- `scaffold.ts` — `scaffoldBrain(emptyDir, answers)` writes config, bundle
  (index/log/constitution/facts/ops/events/agents), and operational dirs —
  then **runs conformance on its own output and throws if it fails**.
- `interview.ts` — answers from file, flags, interactive prompts, or
  `agenticEnrich` (a provider refines the answers; malformed model output
  falls back silently — model proposes, code disposes).
- Init also exports the hub's local surfaces (below) when the roster has
  one — new instances start with them in place.

## local/ — the third tier (interactive surfaces)

- `agents-core.ts` — compile an `AgentConcept` + instance identity into
  `.claude/agents/<slug>.md` (Claude Code) and `.opencode/agents/<slug>.md`
  (opencode) artifacts: SAME persona body, surface-specific frontmatter.
  The hub exports under the persona's first name; commercial agents stay
  dual-gated; artifacts are generated, never hand-edited (tune the concept,
  re-export). See `docs/local-agents.md`.
- `agents.ts` — the Node disk half (`exportLocalAgents`).

## defects/ — engine feedback

- `report-core.ts` (Workers-safe) — `defect-report` block parsing, the
  draft artifact format (`defect-draft` frontmatter), the identity-leak
  guard, and the GitHub Issues client (UA header set —
  [docs/learnings/2026-07-18-github-ua-less-403.md](../docs/learnings/2026-07-18-github-ua-less-403.md);
  title-dedup against open `defect` issues). Harness wiring in
  `harness/defects.ts`.
- `file.ts` (Node) — the deliberate promotion step: `listDefectDrafts` +
  `fileDefectDrafts` (leak guard re-run on current content; URL written
  back into `filed:`). CLI: `defect list|file`.

## cli.ts

`main(argv) → exit code`, so tests drive it in-process. Commands:
`init · validate · run · gate · report · deliver · heartbeat · card ·
export-local · defect · brains · ontology · connect · templates`.

## index.ts

The package's public API (`main`/`types` in package.json): one curated
re-export of every engine surface an embedder needs — `runAgent`,
`heartbeat`, `scaffoldBrain`, `exportLocalAgents`, `applyDefectReports`, the
stores, providers, channels, and gates. New public surface lands here or it
is not public.
