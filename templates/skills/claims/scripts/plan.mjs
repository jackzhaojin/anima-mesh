#!/usr/bin/env node
// okf claims plan for the brain you are in: the claims files and their
// shape (one section per claim, or the older footnoted sentences), and the
// outputs that cite one without naming the claims they took.
// Usage: node scripts/plan.mjs [--json]
import { main } from "./engine.mjs";
process.exit(main("plan", process.argv.slice(2)));
