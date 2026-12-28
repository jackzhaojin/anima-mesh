# docs/ — the operator's shelf

Documentation for running, deploying, and extending AnimaMesh — written to
be equally consumable by a human and by an AI session with no prior context.
Everything here is **engine-general**: no company, persona, or deployment
specifics (those live in each instance's own repo — see the boundary doc).

## Read in this order (new session orientation)

1. [../README.md](../README.md) — what AnimaMesh is and the design rules
2. [architecture.md](architecture.md) — the whole system on one page, with
   the cloud diagram, read-source boundary, the capability/web-search
   contract, and principal message flows
3. [heartbeat-anatomy.md](heartbeat-anatomy.md) — one beat, step by step:
   the DO alarm, the due decision, spokes-first/hub-last, and why a long
   beat fits a serverless platform (sequence diagram)
4. [engine-vs-instance.md](engine-vs-instance.md) — the sorting rule for
   where knowledge and code belong (run its checklist whenever unsure)
5. [a-typical-brain.md](a-typical-brain.md) — show-and-tell: a real
   production instance de-identified, with the brain-anatomy,
   dynamic-roster, and resource-reach diagrams (start here for a talk
   or demo)
6. [sample-brain/](sample-brain/README.md) — that instance **as files**:
   a complete scrubbed brain that validates and runs credential-free
   (`pnpm cli run chief-of-staff --instance docs/sample-brain`); its
   [bundle/index.md](sample-brain/bundle/index.md) explains how every
   piece ties into the daily loop. Next to it,
   [sample-brain-person/](sample-brain-person/README.md) is the founder's
   own brain, linked to that company: who can see what, and lineage
   across the link (v3.2.3). A third,
   [sample-brain-household/](sample-brain-household/README.md), is a
   household of two filing a joint return: several people's facts behind
   one output, a second agent's review, and how each person signs for
   their own part (v3.2.4). A fourth,
   [sample-brain-proposal/](sample-brain-proposal/README.md), is a team
   of three with three jobs, a sales lead, an account lead and a
   technical architect, each guiding their own agent, answering a
   request for proposals to rebuild a large website: each person's own
   records under their own name, the client's request as evidence,
   assumptions as claims, claims built on claims, text reused from an
   old proposal, each owner's files reviewed by an agent that did not
   write them, and one proposal page that says whose work is in it.

   | Sample | Who | Shows |
   |---|---|---|
   | [sample-brain](sample-brain/README.md) | One founder and a roster of agents | The daily loop, a CRM, a fact changed in place, a dreamed workspace, traces |
   | [sample-brain-person](sample-brain-person/README.md) | The founder's own brain | Two linked brains: who sees what, and lineage across the link |
   | [sample-brain-household](sample-brain-household/README.md) | Two people, two agents | One claims file, each person's own facts, both sign |
   | [sample-brain-proposal](sample-brain-proposal/README.md) | Three people, three agents | Why several people: each holds evidence the others do not. One proposal from a sales lead's, an account lead's and an architect's records; most claims on one person and a few on two; the price built on another owner's estimate; one changed count followed to the files it reaches |
7. [starting-a-company.md](starting-a-company.md) — empty directory → a
   mesh running a real company; opens with the two-repo topology diagram
   (what's in the engine vs. what's in your brain); the
   [brain-setup skill](../.claude/skills/brain-setup/SKILL.md) automates it
8. [deploying-cloud.md](deploying-cloud.md) — the generic Cloudflare
   runbook (two Workers, secrets contract, Discord wiring, multi-company);
   [slack.md](slack.md) puts the persona in a Slack workspace - channel
   briefs and @-mention answers, with an app manifest
9. [okf-crm-domain.md](okf-crm-domain.md) — the first front-office domain
   shelf: CRM as typed concepts, with compliance screens encoded in data
10. [local-agents.md](local-agents.md) — the third tier: compile any agent
    concept into Claude Code + opencode interactive surfaces
    (`export-local`), and the `defect-report` loop back into this repo —
    issue-first with the instance's standing PAT, deterministic at every
    trust-bearing step (gate, leak guard, dedup, ledger)
11. [layered-brains.md](layered-brains.md) - the mesh of brains (v2.0):
    person, org, team, and group brains; links declared on both sides;
    `share:` grants and `markings:` restrictions; inherited law; members and
    roles; the principal's Gmail and Calendar as redacted read-only sources
12. [ontology.md](ontology.md) - concept-type schemas, the ontology view, and
    how the bundle maps to Palantir's Ontology
13. [okf-v0.3.md](okf-v0.3.md) - OKF v0.3 (v3.0): provenance, trust tiers,
    lifecycle, staleness, lineage; **the conventions every AI session follows
    when it writes a memory file**. Moving an existing brain:
    [upgrading-to-okf-v0.3.md](upgrading-to-okf-v0.3.md). Why a brain shows its
    work, and the shape that works (sources of truth, then claims, then the
    output), with a worked chain and an animation: [lineage.md](lineage.md).
    Checking each concept as a Claude Code session writes it (v3.1):
    [okf-v0.3.md#checked-as-you-write-v310](okf-v0.3.md#checked-as-you-write-v310)
    Dated facts, claims and tiers, and lineage after a dream (v3.2):
    [lineage.md](lineage.md); lineage across linked brains (v3.2.3):
    [lineage.md#across-brains-v323](lineage.md#across-brains-v323); where the shape comes from
    (safety engineering's assurance cases):
    [lineage.md#where-the-shape-comes-from-assurance-cases](lineage.md#where-the-shape-comes-from-assurance-cases);
    **when to use it and when to just log evidence**:
    [lineage.md#when-it-is-worth-it-producing-not-logging](lineage.md#when-it-is-worth-it-producing-not-logging);
    a claim as its own section with
    its argument, and the skill that writes, converts and reviews them (v3.2.4):
    [lineage.md#a-claim-as-its-own-section-v324](lineage.md#a-claim-as-its-own-section-v324); folding working notes into fewer pages
    without losing lineage: [dreaming.md](dreaming.md); traces as files:
    [telemetry.md](telemetry.md); moving a brain to v3.2:
    [upgrading-to-v3.2.md](upgrading-to-v3.2.md)
14. [testing-multiplayer-ai.md](testing-multiplayer-ai.md) - how a mesh of
    several people and their agents is tested: models play the people, the
    agents and the buyer, code is the referee, and reviewer agents try to
    get a wrong run past it. What each way of testing found that the others
    had not, and what none of them shows. Running it:
    [../test-harness/README.md](../test-harness/README.md)
15. [learnings/](learnings/README.md) - hard-won platform knowledge with
    evidence; **check here first when a vendor edge misbehaves**

Upgrading, or wondering when a behavior changed? [../CHANGELOG.md](../CHANGELOG.md)
is the only place upgrade boundaries are narrated release by release —
including the issue-#4 story behind the capability contract.

Working on the code itself? [../CLAUDE.md](../CLAUDE.md) has the working
agreements and invariants; [../src/README.md](../src/README.md) the module
map; [../test/README.md](../test/README.md) the testing contract.

## Diagrams

Hand-drawn SVGs that render on GitHub; the 1280×720 ones drop straight
into a 16:9 slide. The films are short silent GIF cuts with a still, made
with HyperFrames from the sample brain and real CLI output.

| Diagram | Shows | Used in |
|---|---|---|
| [traceable-memory.gif](traceable-memory.gif) · [traceable-memory.png](traceable-memory.png) | v3.2 in 20 seconds: a fact changes in place, the claim built on it flags, a dream folds four notes into one page and keeps the flag, `okf dream check` passes (GIF 960 px, 15 fps; still 1920 x 1080) | README, dreaming |
| [lineage-explained.html](lineage-explained.html) | v3.2 on one page, to open in a browser: evidence, claims with their arguments, outputs; assurance cases; links between brains; five chains from the sample brains to click through; whose AI did what | lineage, CHANGELOG |
| [lineage-trace.gif](lineage-trace.gif) · [lineage-map.png](lineage-map.png) | v3.0.4: one sentence traced to its claim and sources; an upstream change and a re-read | lineage |
| [proposal-mind-map.svg](proposal-mind-map.svg) · [proposal-mind-map.html](proposal-mind-map.html) | why several people and not one person with an agent, from the proposal sample: the proposal in the middle, the five things it says, each person's claims and the evidence under each, the client's request as evidence, and one changed fact followed inward. The picture builds itself once; the page steps through it with the arrow keys and shows each claim's evidence, argument and limits (16:9) | sample-brain-proposal, lineage |
| [testing-multiplayer-ai.svg](testing-multiplayer-ai.svg) | who plays what in a run of the multiplayer harness, what code decides, and what tests the test (16:9) | testing-multiplayer-ai |
| [two-point-x.svg](two-point-x.svg) | 2.x at a glance: v2.0 to v2.3, by the numbers (16:9) | README, CHANGELOG |
| [mesh-of-brains.svg](mesh-of-brains.svg) | person, org, team, group brains; links, grants, markings (16:9) | README, layered-brains |
| [one-brain-per-boundary.svg](one-brain-per-boundary.svg) | when to start a new brain: one per person, organization, or sharing group; projects are folders | layered-brains |
| [slack-in-the-room.svg](slack-in-the-room.svg) | a Slack @-mention end to end, gates to threaded reply (16:9) | slack, architecture |
| [cloud-architecture.svg](cloud-architecture.svg) | the cloud tier: people, Worker, brain, linked brains, sources | architecture |
| [heartbeat-sequence.svg](heartbeat-sequence.svg) | one beat, step by step | heartbeat-anatomy |
| [engine-and-instance.svg](engine-and-instance.svg) | the public engine vs a private brain | starting-a-company |
| [brain-anatomy.svg](brain-anatomy.svg) · [agent-roster.svg](agent-roster.svg) · [resource-reach.svg](resource-reach.svg) | one org brain in production, de-identified | a-typical-brain |
| [ai-comes-to-you.svg](ai-comes-to-you.svg) | the push posture: everything travels to the human | (talks) |
| [defect-loop.svg](defect-loop.svg) | engine defects filed from inside a run | (talks) |

## Contributing docs

What reaches the principal is set by [the focus file and the three-line brief](focus.md).
A brain for proprietary knowledge runs in [local mode](local-only.md), and any
brain can live in git or a [synced OneDrive / Google Drive folder](storage.md).
Memory organization defaults to [two tiers (year or topic) and local indexes](memory-layout.md).
Use that guide when adding knowledge or reorganizing an existing brain.

- New platform lesson → `learnings/YYYY-MM-DD-<slug>.md` (conventions in
  [learnings/README.md](learnings/README.md)), linked from its index.
- Keep pages one-purpose and cross-link instead of duplicating — a fact
  stated twice will drift.
- De-identify ruthlessly: if an example needs an org, use "Acme Co"; if it
  needs a hostname, use `<worker-host>`.
