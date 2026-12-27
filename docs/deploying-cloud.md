# Deploying the cloud tier — a generic runbook

*How an instance puts its mesh on Cloudflare Workers. Everything here is an
**instance act**: the engine ships code and `wrangler.example.jsonc`
templates; the filled-in config, account ids, hostnames, and secrets live in
the instance repo (see [engine-vs-instance.md](engine-vs-instance.md)).*

## Prerequisites

- Cloudflare account on **Workers Paid** (Durable Objects require it) and
  `wrangler` (needs Node 22+).
- The brain pushed to a **private GitHub repo**, plus write auth scoped to
  that one repo, Contents read/write. Two first-class options: a **GitHub
  App** (create under the owning org, install on the brain repo only,
  generate a private key — no expiry cliff, short-lived minted tokens), or a
  **standing PAT** (fine-grained or classic; simpler, and one broad PAT can
  both manage the brain repo and file engine defect issues). A PAT expires —
  put its renewal on a calendar.
- Recommended: a GitHub token with **Issues read/write on the public engine
  repo** for `GITHUB_DEFECTS_TOKEN`, so leak-clean `defect-report`s file
  directly as engine issues (the standard posture since v0.11.2; without it,
  defects degrade gracefully to private drafts).
- A cognition credential that works over pure fetch from Workers — and
  **probe the endpoint from a real Worker first**
  ([learnings/2026-07-11](learnings/2026-07-11-workers-egress-waf.md):
  some vendor edges block Workers egress entirely).
- Optional, per surface: a Discord application (bot token + public key) for
  the persona channel; a Slack app (bot token + signing secret,
  [slack.md](slack.md)) for channel briefs and @-mention answers; a Google OAuth web client for the dashboard; Gmail
  OAuth bits for the email poll.

## The instance-side workspace

In the brain repo, keep a small deploy workspace (conventionally `cloud/`)
holding a `wrangler.jsonc` per Worker whose `main` points at the engine
checkout's entry:

```
your-brain/
  cloud/
    wrangler.jsonc          # heartbeat Worker: account_id, name, vars, DO bindings
    web/wrangler.jsonc      # web Worker (separate name, separate deploy)
```

Copy each from the engine's `workers/*/wrangler.example.jsonc` and fill in:

| Heartbeat vars | Meaning |
|---|---|
| `BRAIN_REPO` / `BRAIN_REF` | `owner/name` and branch of the brain |
| `BEAT_TIMEZONE` / `BEAT_HOUR` | when the daily beat fires, local-calendar semantics |
| `DISCORD_PUBLIC_KEY` | the Discord app's request-verification key (inbound directions) |
| `SLACK_CHANNEL_ID` / `SLACK_ALLOWED_USER_IDS` / `SLACK_ALLOWED_CHANNEL_IDS` | Slack brief channel; who may direct by @-mention (absent = nobody); which channels answer ([slack.md](slack.md)) |
| `DIRECTION_DAILY_CAP` | direction budget per day (e.g. `20`; Discord, Slack and email share it) |
| `DIRECTION_GMAIL_POLL_MINUTES` / `DIRECTION_GMAIL_ALLOWED_FROM` | email poll; unset = off |
| `MSGRAPH_TENANT` / `MSGRAPH_DRIVE_ID` / `MSGRAPH_CABINET_PATH` | where the 'onedrive' read source points; all optional |
| `GITHUB_DOCS_REPO` / `GITHUB_DOCS_REF` / `GITHUB_DOCS_PATH` | where the 'github-docs' read source points (`owner/name`, ref default `HEAD`, optional subpath); unset = source unconfigured |

Both Durable Objects need bindings + a `new_sqlite_classes` migration —
the example file shows the shape.

| Heartbeat secrets (`wrangler secret put`) | Purpose |
|---|---|
| `GITHUB_APP_ID` / `GITHUB_APP_INSTALLATION_ID` / `GITHUB_APP_PRIVATE_KEY` | read + commit the brain via GitHub App installation tokens (preferred — all three or none). The key must be **PKCS#8**: convert GitHub's download once with `openssl pkcs8 -topk8 -nocrypt -in downloaded.pem -out app.pem`, then **pipe it** (`wrangler secret put GITHUB_APP_PRIVATE_KEY < app.pem`) — interactive paste mangles newlines |
| `GITHUB_TOKEN` | first-class alternative: a standing PAT, used only when no App var is set. A partial App trio fails loudly rather than falling back |
| `GITHUB_DEFECTS_TOKEN` | Issues read/write on the **public engine repo** — lets leak-clean `defect-report`s file directly as engine issues (issue-first, v0.11.4). Unset ⇒ defects fall back to private drafts |
| `MOONSHOT_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_API_KEY` | cognition, whichever the agents' effective harnesses need: `moonshot-api`, `anthropic-api` (subscription), `anthropic-api-key` (metered API credits; cap spend in the Console). No Codex secret: Codex is laptop-tier ([why](#codex-is-laptop-tier-a-known-limitation)). The two Anthropic harnesses grant `web: <n>` search budgets on Workers |
| `DISCORD_BOT_TOKEN` / `DISCORD_DM_USER_ID` | brief + failure DMs; the direction sender gate |
| `SLACK_BOT_TOKEN` / `SLACK_SIGNING_SECRET` | Slack brief delivery + thread replies; verifies `POST /slack/events` (absent = route off). `SLACK_WEBHOOK_URL` is a delivery-only alternative |
| `BEAT_TRIGGER_TOKEN` | gates manual `POST /beat` (mint with `openssl rand -hex 32`) |
| `GMAIL_CLIENT_ID` / `GMAIL_CLIENT_SECRET` / `GMAIL_REFRESH_TOKEN` / `AGENT_EMAIL` | only if the email surfaces are on. **Publish the OAuth consent screen to "In Production" first** — a screen left in "Testing" expires every refresh token after 7 days ([learning](learnings/2026-07-12-google-oauth-testing-expiry.md)) |
| `MSGRAPH_CLIENT_ID` / `MSGRAPH_REFRESH_TOKEN` (+ `MSGRAPH_CLIENT_SECRET` for confidential clients) | the 'onedrive' read source (agents opting in via `context-sources:` frontmatter); delegated read-only consent; validate with bearer-gated `GET /graph/check` |
| `GITHUB_DOCS_TOKEN` | the 'github-docs' read source: fine-grained PAT, Contents READ-ONLY on the docs repo only (falls back to `GITHUB_TOKEN`; public repos need none); validate with bearer-gated `GET /docs/check` |

### Graph credential lifecycle

`MSGRAPH_REFRESH_TOKEN` is a bootstrap credential, not a permanent token to
reuse forever. Microsoft returns replacement refresh tokens; the runtime
must persist and use them ([Microsoft documentation](https://learn.microsoft.com/en-us/entra/identity-platform/refresh-tokens)).

- Cloud beats, directions, and the authenticated `/graph/check` share the
  existing Heartbeat DO's internal credential broker. Replacement tokens
  live only in its encrypted-at-rest storage; no token endpoint is exposed
  on the public Worker. `/graph/check` reports
  `credentialPersistence: "durable-object"` on the updated runtime.
- The Node harness uses `local-only/credentials/msgraph.json` (mode 600,
  parent directory mode 700, atomic replacement, its own git exclusion).
  This directory is unavailable to local document-source reads and listings.
  The cache never enters the brain's bundle, ledger, reports, or git store.
- A fingerprint binds the chain to the configured app, tenant, scope, and
  bootstrap secret. Re-consent and replace that secret to reset a revoked
  or expired chain. Do not copy the local cache to the cloud: each runtime
  owns its chain, and the cloud's HTTP read paths all use the same broker.
- `invalid_grant` / `AADSTS700082` requires interactive sign-in once an old
  grant has expired. Run the instance's existing consent helper, update the
  local environment and Worker secret, then check the configured cabinet
  drive with authenticated `GET /graph/check`. No extra Graph scopes are
  requested by this fix. Tokens never belong in logs or issue reports.

### Web Worker and dashboard

The web Worker's contract is in
[workers/web/README.md](../workers/web/README.md) — narrower on purpose.

**Give the dashboard a public DNS name.** Google OAuth needs a stable HTTPS
origin for its redirect URI, and `*.workers.dev` hostnames are ugly to brand
and easy to fat-finger into the wrong consent screen. If the instance owns a
domain on its Cloudflare zone, one line in the web Worker's config does
everything (DNS record, certificate, routing):

```jsonc
"routes": [{ "pattern": "dash.example.com", "custom_domain": true }]
```

Deploy, and the Worker answers at `https://dash.example.com`; the OIDC
redirect URI derives from the request origin, so it becomes
`https://dash.example.com/auth/callback` with no code or var changes.
Register exactly that URI on the Google OAuth client. (The `workers.dev`
route is disabled automatically once a custom domain exists — one hostname,
one origin, one redirect URI.)

## Codex is laptop-tier (a known limitation)

There is no Codex secret to set here. `openai-codex` (your ChatGPT plan,
over fetch) works from a laptop, but `chatgpt.com` answers every request
from a Cloudflare Worker with an HTML 403, *"Unable to load site … If you
are using a VPN, try turning it off"*, keyed on the Worker's egress IP.
Headers do not change it. Probed 2026-10-11 from a real edge
(`references/poc/codex/workers-egress-probe`); details in the
[learning](learnings/2026-10-11-chatgpt-codex-blocks-workers.md). opencode's
ChatGPT login calls the same endpoint, so it is blocked the same way.

So agents on `openai-codex` or `codex` are skipped by the cloud beat with a
stated reason and run on the laptop heartbeat. For cloud cognition use
`anthropic-api` (subscription) or `anthropic-api-key` (metered credits),
which both answer Workers, or reroute a Codex agent for the cloud with a
`cognition.overrides` entry.

## Deploy and verify

```bash
cd your-brain/cloud
npx wrangler deploy                  # code + vars; secrets persist across deploys
curl https://<worker-host>/healthz   # lastBeat counts + nextAlarm
npx wrangler tail                    # watch a beat live
```

Any first request arms the alarm (idempotent). To prove the pipeline without
waiting for the alarm: `POST /beat` with the bearer token, then check
`/healthz` and the brain's `git log` for the mesh-authored commit.

If agents opt into external read sources, validate those seams independently
before the first beat. Both checks use the same bearer token as `/beat` because
their listings contain private instance metadata:

```bash
curl -H "Authorization: Bearer $BEAT_TRIGGER_TOKEN" https://<worker-host>/graph/check
curl -H "Authorization: Bearer $BEAT_TRIGGER_TOKEN" https://<worker-host>/docs/check
```

The first checks the configured OneDrive/SharePoint cabinet; the second checks
the GitHub-hosted document corpus. A source declared by an agent but missing or
unreachable at run time becomes an honest prompt section rather than aborting
the beat.

## Deploys from CI (recommended once the Worker shape settles)

Manual `wrangler deploy` couples production to one laptop's OAuth login. The
CI shape that removes it — the pipeline lives in the **instance** repo (the
deploy is an instance act; account ids and firm-naming vars stay private):

- **Trigger:** push to the default branch touching the deploy workspace
  (`cloud/**`) + `workflow_dispatch` for engine-ref-bump redeploys.
- **Steps:** checkout the brain; read the pinned engine ref from
  `animamesh.config.json → engine.ref`; checkout the engine at that ref as a
  **sibling directory** (the instance `wrangler.jsonc` `main` already points
  at the engine checkout by relative path — a sibling checkout satisfies it
  by construction); Node 22 + pnpm; run the engine's `pnpm verify` (never
  deploy an engine state that fails its own gate); `wrangler-action` per
  Worker.
- **Pin wrangler ≥4 in CI** (`wranglerVersion` on `wrangler-action`): the
  action's default wrangler is 3.x, which cannot read `wrangler.jsonc` and
  fails with a misleading "Missing entry-point". And this repo is **not** a
  pnpm workspace: `workers/heartbeat` and `workers/web` have their own
  lockfiles. From v3.3.0 `pnpm verify` installs them; at an older ref, run
  a frozen install in each before it.
- **CI credentials:** a Cloudflare API token scoped to **Workers Scripts:
  Edit + Account Settings: Read** on the one account, stored as an Actions
  secret with the account id. Add **Zone → Workers Routes: Edit** on the
  dashboard's zone once a custom domain exists — deploying a Worker that
  owns a custom domain touches the zone API. Nothing else — CI never holds runtime secrets;
  Worker secrets persist across deploys and are set only via
  `wrangler secret put`. A leaked CI token can redeploy code but cannot read
  or alter a credential.
- Engine upgrades become auditable deploys: bump `engine.ref`, push, done.

## Wiring Discord (inbound directions)

1. In the Discord developer portal: register a `/direct` slash command and
   set the **Interactions Endpoint URL** to `https://<worker-host>/interactions`
   — Discord sends a signed PING; the Worker's Ed25519 verification must
   answer PONG for the portal to accept it (a live production test of the
   auth path).
2. Authorize the app (user-install) so the command appears in DMs.
3. The sender gate is `DISCORD_DM_USER_ID`; everyone else is silently
   dropped and ledgered.

## Wiring Slack (channel briefs + @-mention answers)

The full walkthrough, with an app manifest, is [slack.md](slack.md). In
short: create the app from the manifest, set **Event Subscriptions → Request
URL** to `https://<worker-host>/slack/events` (Slack sends a signed
`url_verification` the Worker must echo), invite the app into the channel,
and opt people in with `SLACK_ALLOWED_USER_IDS`.

## Operating notes

- **The cloud is a second writer to your brain repo.** Every beat and every
  direction commits its evidence straight to the instance's GitHub repo,
  authored by the mesh identity (e.g. `animamesh-cloud`). A local clone
  drifts on its own — `git pull --rebase` before you work, and use
  `git log --author=<mesh-identity>` to see what ran while you were away. The
  writers are safe together: the CLI rebases before committing, the cloud
  store appends one commit per run and never force-pushes.
- **Rotation drill:** rotate at the provider → `wrangler secret put` again →
  next beat proves it (no deploy needed) → note it in the instance log.
- **Don't deploy while a beat is in flight** — a deploy evicts the running
  DO isolate mid-request; the beat lock then self-heals after 30 minutes
  (tracked as an engine issue).
- **Watch token expiries** (PATs especially) — the mesh dies quietly at the
  GitHub seam when they lapse; put the expiry date in the instance's nag
  file. GitHub App keys don't expire (rotate on your schedule: add a second
  key, swap the secret, delete the old key — zero downtime), which is the
  main reason the App path is preferred.
- `/healthz` is deliberately counts-only (failure strings can carry repo
  coordinates); full detail lives in the token-gated `/beat` response,
  `wrangler tail`, and the git history.

## Running several companies

The engine is a codebase, not a service — there is nothing shared to
multi-tenant. Each company = its own brain repo + its own deploy workspace +
its own Worker names + its own secrets. Deploy N heartbeat Workers from the
same engine checkout under different names and they never touch each other.
See [starting-a-company.md](starting-a-company.md).

### Manual beat durability (v2.2.3)

`POST /beat` commits a pending request and immediate Durable Object alarm
before acknowledging it with HTTP 202. No model work runs in the HTTP
handler. `/healthz` exposes `beatQueued` and `beatRunning`; wait for both to
clear and inspect the new `lastBeat` before declaring success. The alarm
awaits the run and clears the request only after an outcome is stored.
Queued requests survive isolate loss and use platform alarm retries, then
restore the configured daily schedule. Execution is at least once: an
interruption after an external side effect can replay that effect. Alarms
have the platform's 15-minute wall-time limit; this is not an unlimited
workflow runner. Deploy between runs where possible.

For compatibility dates before `2026-10-01`, merge the template's
`durable_object_io_tasks_prevent_eviction` flag into the instance config.
It protects pending DO calls, timers, and waitUntil work without a connected
client. This does not prevent crashes, deploy interruptions, or resource
limits. Health retains `{ at, stage }` progress categories for diagnosis;
these contain no agent names, paths, provider errors or source contents.
