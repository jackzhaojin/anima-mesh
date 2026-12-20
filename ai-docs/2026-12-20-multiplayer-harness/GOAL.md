# Goal: the mesh reliably produces a sample proposal

**Start here** if you are the session running the real-model loop for the
multiplayer test harness. Read `01-intent-and-plan.md`, then
`test-harness/README.md`.

## The goal (operator, 2026-12-20)

Three simulated people, each with their own brain and agent, produce a
reasonable proposal together through the team brain, **reliably**.

**Done when** a series of 5 ai-mode runs on the defaults (Claude Sonnet
5.5, medium effort, for the people, the agents and the judge) has at
least 4 good runs: every check passes and the judge scores the proposal
at least 7 of 10. Then one more series of 5 confirms it without changes
in between.

```bash
pnpm mesh-harness run --mode ai --repeat 5 --label s<n> --quiet
```

## The loop

1. Run one ai run first (`--label try<n>`), read its `report.md`,
   `transcript.md` and `proposal.md`. A series only once single runs look
   right.
2. For each failed check or low judge score, find the cause in the
   transcript: a person's choice, an agent's draft, the gate, the
   harness, or the engine.
3. Fix it where it belongs:
   - **the agents' instructions** in the seed (`docs/sample-mesh-proposal/*/bundle/agents/*.md`),
     then validate that brain;
   - **the people** (`test-harness/data/personas.json`, the situations in
     `test-harness/src/run.ts`): only to make them behave like the real
     people would, never to steer them to the answer;
   - **the harness** when it misjudged or misreported;
   - **the engine**, when the mesh itself is missing something (as the
     reading budget per link and the effort setting were). Engine changes
     get tests and `pnpm verify`, as always.
   Never loosen a check or the gate to get green. A check that is wrong is
   fixed with the reason written down here.
4. Record each run and each fix in `02-run-log.md` in this folder: run
   label, checks, judge score, spend, what was changed and why.
5. Scripted mode and `test/mesh-harness.test.ts` stay green after every
   change.

## Limits

- Spend: the cap per run is $6 by default; keep a series under $30 unless
  the operator raises it. Stop and report if a series costs more than
  expected.
- Work on the feature branch `claude/project-thread-8h8ohw`; never push
  to `main`. The engine repository is public: nothing from any real brain
  goes into it, and runs (`test-harness/runs/`) are git-ignored.
- Credentials only from the environment, `.env.local` or `.env`; never printed.
