# Telemetry: traces as files (v3.2)

AnimaMesh can record what ran and what was written as OpenTelemetry traces,
in files next to the ledger. It is off unless a brain turns it on, it never
sends anything anywhere, and it never records a prompt or the text of a
file.

```json
"telemetry": { "traces": "files" }
```

## What is written

Trace files live in `traces/` next to the ledger (`ledger/traces/` with the
default `"ledger": "ledger/actions.jsonl"`). Each file is OTLP JSON Lines:
every line is one complete OTLP/JSON `ExportTraceServiceRequest`, the
format the OpenTelemetry Collector's file exporter writes and its
`otlpjsonfile` receiver reads. Lines are only appended, the ledger's rule.

| File | Written by | Spans |
|---|---|---|
| `run-<run id>.otlp.jsonl` | `anima-mesh run` and the local `heartbeat`, after each run | `invoke_agent <agent>` from the run's first ledger entry to its last, and one zero-length child span per ledger action in between (`report-written`, `draft-written`, `focus-updated`, ...) |
| `session-<session id>.otlp.jsonl` | the edit hook, once per Edit, MultiEdit or Write on a bundle Markdown file in a Claude Code session | `execute_tool <tool>`: the session id, the tool, the file, the time |

The runs come from the ledger, so a trace can always be rebuilt from it.
The cloud tier does not write traces; its record is the ledger.

## Names

Span and attribute names follow the OpenTelemetry GenAI semantic
conventions, as checked on 2026-12-12 (now kept in
`open-telemetry/semantic-conventions-genai`, development status):

| Attribute | On | Value |
|---|---|---|
| `gen_ai.operation.name` | both | `invoke_agent` or `execute_tool` |
| `gen_ai.agent.name` | run | the agent |
| `gen_ai.request.model` | run | the model the run used |
| `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens` | run | when the provider reported them |
| `gen_ai.tool.name` | edit | `Edit`, `MultiEdit` or `Write` |
| `gen_ai.tool.call.id` | edit | Claude Code's `tool_use_id` |
| `gen_ai.conversation.id` | edit | Claude Code's `session_id` |
| `anima_mesh.run.id`, `anima_mesh.harness` | run | the run id and harness |
| `anima_mesh.ledger.action`, `anima_mesh.ledger.type` | run child | the ledger entry |
| `anima_mesh.file.path` | both | the file written, relative to the brain |

All spans are kind `INTERNAL`. A session's edits share one trace id,
derived from the session id; a run's spans share one derived from the run
id. No SDK and no dependency: the engine writes the JSON itself.

## Reading them

```text
$ anima-mesh okf trace --list --instance <brain>
run 2026-12-12-chief-of-staff-9f2c
session 6d1e...

$ anima-mesh okf trace 6d1e --instance <brain>
session 6d1e...: 2 span(s), trace 3fa1...
  2026-12-12 10:04:11  execute_tool Edit  bundle/topics/talk-prep.md
  2026-12-12 10:05:02  execute_tool Write  bundle/log.md

$ anima-mesh okf lineage topics/talk-prep.md --instance <brain>
...
written in:
  2026-12-12 10:04  session 6d1e... (Edit)
```

`okf lineage <path>` lists the sessions and runs that wrote a concept by
joining the trace files on the file's path (`--json` adds `writtenIn`).
Any OTLP tool can read the files too: point a Collector's `otlpjsonfile`
receiver at `traces/`.

## Rules

- **Off by default.** No `telemetry` key, nothing written.
- **Never blocks.** A trace that cannot be written is skipped: the edit
  hook's exit code and message stay exactly as they would be, and a run or
  beat never fails over it.
- **No content.** Paths, ids, tool names and times only.
- **No network.** Local mode stays local: telemetry adds no call.
- **Synced brains.** File names are per run and per session, so two
  machines never write the same file.
