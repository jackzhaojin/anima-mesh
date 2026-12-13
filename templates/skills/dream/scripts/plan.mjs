#!/usr/bin/env node
// okf dream plan for the brain you are in: candidates by folder, what is
// never offered, sizes, and the baseline copy for the check.
// Usage: node scripts/plan.mjs [--json] [--baseline-out <folder>]
import { main } from "./engine.mjs";
process.exit(main("plan", process.argv.slice(2)));
