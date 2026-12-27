#!/usr/bin/env node
// okf claims answers for the brain you are in: a request point by point,
// the claims that answer each one (and that the outputs took, when you
// name them), what a person left out on purpose, and what is still open.
// Exit 0 when nothing was missed, 1 when a point is open, 2 when it could
// not tell.
// Usage: node scripts/answers.mjs <request path> [<output path> ...] [--json]
import { main } from "./engine.mjs";
process.exit(main("answers", process.argv.slice(2)));
