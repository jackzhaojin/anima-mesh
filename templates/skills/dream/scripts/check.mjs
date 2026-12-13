#!/usr/bin/env node
// okf dream check for the brain you are in: the gate before the commit.
// Usage: node scripts/check.mjs [--baseline <folder> | --since <rev>] [--dreamer <actor>] [--json]
// A git brain defaults to --since HEAD; a brain without git passes the
// baseline folder the plan printed.
import { main } from "./engine.mjs";
process.exit(main("check", process.argv.slice(2)));
