#!/usr/bin/env node
// okf claims report for one claims file of the brain you are in: each
// claim by its id, with its tier, argument, limits, what it serves and
// which outputs used it. Read it the way a person will.
// Usage: node scripts/report.mjs <bundle path> [--json]
import { main } from "./engine.mjs";
process.exit(main("report", process.argv.slice(2)));
