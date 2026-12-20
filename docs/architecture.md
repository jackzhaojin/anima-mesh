# Architecture — the whole system on one page

*The reference map for anyone — human or AI — operating or extending
AnimaMesh. Module-level detail lives in [src/README.md](../src/README.md);
this page is the system view.*

![AnimaMesh cloud architecture](cloud-architecture.svg)

## The pieces

**Two repos, one-way dependency.** The public **engine** (this repo) holds
all logic; a private **brain** repo holds one company's knowledge, config,
and deploy workspace, and pins the engine by git tag. The full sorting rule:
[engine-vs-instance.md](engine-vs-instance.md).

**One brain, three surfaces.** The same harness runs from a laptop CLI over
a local clone, or from Cloudflare Workers over the GitHub-hosted brain. The
`InstanceStore` seam (`store-fs` / `store-github`) is the only difference:
cloud runs read the instance as **one tarball** and land all artifacts as
**one commit** (never force-pushed). Both writers can coexist — the CLI
pulls `--rebase` before writing, the cloud store re-snapshots once on a
moved ref and otherwise fails loudly.

The third surface is **interactive**: `export-local` compiles any agent
concept into `.claude/agents/` and `.opencode/agents/` artifacts, so the
persona that writes the daily brief is also a conversation in a coding
terminal — same concept file, gates and ladder binding unchanged, the
bundle read-only in sessions. Details in [local-agents.md](local-agents.md).
Since v3.2 `export-local` also installs the engine's skills into the brain
(the `dream` skill first), so a local session can fold working notes into
fewer pages; `okf dream check` is the deterministic gate after it
([dreaming.md](dreaming.md)). Memory over time is traceable: dated facts
with history, "fact changed since cited" in `okf lineage`, and opt-in
traces of which session or run wrote a concept, as files next to the
ledger ([telemetry.md](telemetry.md)).

**The heartbeat Worker** hosts two Durable Objects:

- `HeartbeatDO` — one durable alarm, recomputed daily in the instance's
  timezone (DST-correct — the reason it's an alarm, not a UTC cron). A beat
  = read brain → run every due agent whose *effective* harness is
  fetch-capable (`CLOUD_HARNESSES`) → verify at the seams → one commit →
  deliver the hub's brief → failure DM if anything broke. The alarm re-arms
  in `finally`; a crashed beat can't silence tomorrow. The step-by-step
  walkthrough, with the sequence diagram, is
  [heartbeat-anatomy.md](heartbeat-anatomy.md).
- `DirectionDO` — the inbound queue. Holds the per-day budget counter, the
  processed-message dedup ring for polled channels, and an immediate alarm
  that drains the queue agentically.

**The web Worker** is a separate, narrower deploy: Google OIDC in-Worker,
email allowlist re-checked per request, a server-rendered dashboard over
the same GitHub evidence, and exactly one action (trigger a beat). It holds
no cognition or persona secrets — see
[workers/web/README.md](../workers/web/README.md).

**Cognition** crosses one seam: `AgentWorkerProvider`. Each agent concept
declares `model` + `harness`; the instance config's `cognition.overrides`
can reroute a declared harness at runtime (vendor trouble = config edit).
Cloud-capable providers are pure fetch (`moonshot-api`, `anthropic-api`,
`anthropic-api-key`); subprocess providers (`claude-code`,
`claude-agent-sdk[-api-key]`, `codex`, `opencode`) are laptop-tier by
architecture, and so is `openai-codex` despite being pure fetch, because
chatgpt.com blocks Cloudflare Workers egress by IP. Billing is part of the
harness name (subscription, metered API credits, ChatGPT-plan Codex quota,
Kimi), so choosing who pays is the same config edit as choosing the model.
The engine never refreshes a Codex login: the laptop borrows the Codex
CLI's `auth.json` read-only, because that login is shared with Codex
surfaces that cache tokens in memory and its refresh tokens rotate. Vendor gateway traps are documented with
evidence in [learnings/](learnings/README.md).

Every provider also declares **capabilities** — `fileReads` and `webSearch` —
and prompt assembly states them to the agent verbatim, after its job
description and explicitly overriding it. This is not documentation for its
own sake: an agent whose job budgeted "~8 web fetches" while its harness sent
no tools at all could not tell a missing capability from a broken one, and
twice reported a tool failure for a tool that never existed
([issue #4](https://github.com/jackzhaojin/anima-mesh/issues/4)). Providers
under-claim by default — undeclared reads as "grants nothing", because a
wasted sentence of prompt is cheaper than a fabricated week of research.

**Web search** is the one capability an agent requests: `web: <n>` in concept
frontmatter budgets *n* searches per run. The harness reconciles that request
against the resolved provider and tells the agent which answer it got, so a
budget on a harness that cannot search produces a loud, reported gap rather
than a silent empty result. On `anthropic-api` the searches run **server-side
inside the Messages call** (`web_search_20250305`), which is why the cloud
tier has real external checks without a client tool loop; paused turns are
continued, and a gateway that refuses the tool degrades the run — correcting
the agent mid-prompt and marking `degraded` — instead of failing the beat.

**External context** crosses a separate, read-only seam. An agent opts in with
`context-sources:` in its concept frontmatter; prompt assembly fetches a current listing
from `onedrive` (Microsoft Graph) or `github-docs` (GitHub REST in Workers, or a
local working tree on the Node tier) and inlines it before cognition runs.
Source adapters cannot write. An unavailable source becomes an explicit gap in
the prompt instead of aborting the run or inviting the model to guess. The
current prompt surface includes listing metadata, not document bodies.
Operators can validate the cloud adapters through the bearer-gated
`GET /graph/check` and `GET /docs/check` routes.

**Role-declared reads** close the loop inside the instance itself: `reads:` in
concept frontmatter names the files and directories (bundle-relative first,
instance-root fallback — drafts live beside the bundle) an agent must see every
run beyond the standard excerpts. Prompt assembly inlines each one, and a path
it cannot serve becomes an explicit NOT AVAILABLE marker, never a silent
omission. Before this seam existed, a hub whose role prose required a pipeline
view, a CRM directory, and a drafts subdirectory got none of them on a no-tool
harness and could only infer the gap by diffing its own job description against
its context ([issue #5](https://github.com/jackzhaojin/anima-mesh/issues/5)) —
"nothing to report" and "wasn't given the data" must stay distinguishable
facts, stated in the prompt.

A folder in `reads:` shows 20 files, in path order, and names the rest. So
the last subfolder in path order is the one a full folder cuts. A file or
subfolder with its own entry is read under that entry and nowhere else:
the folder above spends no slot on it and never lists it as left out
([issue #19](https://github.com/jackzhaojin/anima-mesh/issues/19)). That is
how a concept sets what is cut. A role that must see the records in
`crm/people/` declares `crm/people/` beside `crm/`, in either order: the
subfolder gets 20 slots of its own, and the rest of `crm/` shares the
folder's 20.

The same honesty applies to the scheduler: a cloud beat that skips a DUE
laptop-tier agent computes what its due decision would have been and hands
the hub **beat notes** — a prompt section naming each blocked agent and the
manual local run that unblocks it — so the brief nags the principal instead
of letting the missing report pass as a quiet day.

## How chat messages flow (Discord and Slack, both directions)

**Inbound — a direction over Discord (flows ① and ② on the diagram):**

1. The principal runs `/direct <message>` in the persona's DM. Discord POSTs
   to the Worker's `/interactions` with an Ed25519 signature; the Worker
   verifies it against the app's public key (bad signature → 401 — Discord
   also probes this with PINGs, answered PONG).
2. The **sender gate**: only the configured principal id is accepted.
   Strangers get a silent 202 and a ledgered `/denied` record — no
   information leaks about what this endpoint is.
3. The **budget**: a per-ET-day counter in `DirectionDO`; over cap → an
   ephemeral "budget spent" reply, and the message is not queued.
4. Accepted: the Worker answers Discord with a **deferred reply** (type 5,
   "thinking…"), enqueues the message, and sets the DO alarm to *now*.
5. The alarm drains the queue: each message becomes one
   `runDirectionCore` run — the agent reads the message **with full bundle
   context and decides the disposition itself** (answer, recommend, flag,
   or "nothing needs doing"); there is no keyword routing anywhere.
6. Evidence lands first: report artifact + `direction-*` ledger entries in
   **one commit per drain**. Only then does the Worker send the real reply
   through the interaction followup webhook. A failed run still ledgers the
   principal's words (`direction-failed` keeps the message text) and says so
   honestly in the reply.

Two deliberate namings keep directions from corrupting the daily rhythm:
ledger actions are `direction-*` (never `run-*`, so the heartbeat's
"already ran today" dedup ignores them) and artifacts are
`{date}-{agent}.direction-{runid}.md` (the dot keeps brief delivery blind
to them).

![Multiplayer in Slack](slack-in-the-room.svg)

**Inbound: a direction over Slack, in a group (v2.3).** the same queue
behind a door shaped for shared channels.

1. Someone @-mentions the persona in a channel it was invited to (or DMs the
   app). Slack POSTs to `/slack/events`; the Worker checks the HMAC-SHA256
   signature against the app's signing secret with a five-minute replay
   window (401 otherwise) and answers Slack's `url_verification` handshake.
2. Only `app_mention` and app DMs count. Bot-authored messages and edits are
   dropped, so two agents in one channel cannot talk each other into a
   loop.
3. The **sender and room gates** (`slackSenderAllowed`, shared with the
   laptop door): `SLACK_ALLOWED_USER_IDS` (absent = nobody; `*` = whoever
   can post in the channels `SLACK_ALLOWED_CHANNEL_IDS` pins, never DMs) and
   the pinned channel list. Denials are silent and ledgered.
4. Slack retries an event it thinks was missed; `DirectionDO` dedups by
   `event_id`, so one mention is one run. The budget is the same counter
   Discord and email share; over cap, only the sender sees an ephemeral note.
5. The Worker answers 200 inside Slack's 3 seconds and puts 👀 on the
   mention. The drain reads the thread (or the channel's recent messages)
   as untrusted context, runs with `audience: "group"` (the prompt says the
   room reads the reply and the sender may be a teammate), commits, then
   replies in the mention's thread. The conversation context is read for
   the run and never committed.

A brain with no cloud tier gets the same pipeline from the laptop:
`anima-mesh slack listen` polls the channel with the bot token, dedups
against the ledger, and replies in thread. Setup and an app manifest:
[slack.md](slack.md).

**Outbound — the daily brief (flow ③):** the beat's last agent is the hub;
its report goes to the brain's `delivery.channels`: a Discord bot DM, a
Slack channel (three brief lines in the channel, a short list and the report
link threaded under it; see [focus.md](focus.md)), Notion,
Gmail or console. The channel registry is pluggable. Failure alerts follow
the same channels (Slack and/or Discord; v2.3.2): silence must mean
success. Long reports are never truncated: anything over a channel's
message ceiling is split at paragraph boundaries and sent as sequential
messages (`CONTENT_LIMIT` 1900 for Discord, 11,000 per Slack `markdown`
block).

**Inbound — email:** the same `DirectionDO` alarm optionally polls a Gmail
inbox (`from:<principal> is:unread`), re-checks the sender client-side,
dedups by message id, and feeds the same direction pipeline. Poll cadence
and allowed sender are instance vars; unset = off.

## Design constraints (load-bearing, do not relax)

- **No streaming, no SSE, no WebSockets** — Durable Objects bill idle
  wall-clock; everything is short request/response. The agent card says
  `streaming: false` on purpose.
- **Git is the only durable knowledge and evidence store.** No R2/D1/KV. If it
  matters after a run, it's a commit. DO storage is deliberately limited to
  control state: alarms, locks, the direction queue, budgets, and dedup rings.
- **Evidence before words.** A reply that isn't backed by a commit is a
  hallucination with a send button.
- **Safety in code, never prompts** — gates, ladder, ledger, verifiers are
  deterministic; everything between wake-up and gate is model judgment.
- **Model proposes, code disposes — three write paths, all gated.** A run's
  output can carry exactly three kinds of write request as fenced blocks:
  `schedule-request` (wake an agent), `draft-request` (write under the
  drafts dir), and `defect-report` (file an engine bug). Each is parsed,
  checked against the same ladder-level + whitelist gate, and ledgered
  whether applied or denied — no acknowledged-but-unapplied state can exist.
- **A draft write is a full replacement, so it only lands over what a run
  could read.** A run is shown at most 12,000 characters of one file. An
  existing draft longer than that reaches its writer cut short or not at
  all, and a replacement would drop the rest unseen
  ([#23](https://github.com/jackzhaojin/anima-mesh/issues/23),
  [#26](https://github.com/jackzhaojin/anima-mesh/issues/26)). The harness
  refuses that write on every harness, ledgers the refusal and leaves the
  file as it was; the prompt says so beside the cut, a chat reply says "Not
  written" with the reason, and a beat's report gains a "Drafts refused
  this run" section. New drafts (up to 48 KiB) and drafts the harness shows
  whole are written as before. A draft an agent keeps up to date stays
  under the limit, or continues in a new file.
- **The defect loop is the one deliberate outward path** across the
  public/private boundary: leak-clean reports file as public engine-repo
  issues. The identity-leak guard **denies, never rewrites** — a report
  naming a person or org stays private for a human to clean, because a
  guard that edits text is a guard you can't audit.
- **One commit per beat/drain**, authored by the mesh's identity, never
  forced — `git log` stays a readable audit trail.

## Testing the whole thing

Every layer has a local, deterministic harness: workerd-local suites for
both Workers (`@cloudflare/vitest-pool-workers` with mocked GitHub/Discord/
Slack/vendor edges), the engine regression suite with the `fake` provider, a
golden-day flight recorder, and env-gated live seams (`LIVE_*`) for real
vendors. `pnpm verify` runs all of it. See [test/README.md](../test/README.md).
