#!/usr/bin/env node
// okf claims check for one claims file of the brain you are in: the gate
// before the commit. The shape is whole, and nothing from the version
// before was lost.
// Usage: node scripts/check.mjs <bundle path> [--since <rev> | --baseline <folder>] [--json]
// A git brain compares with HEAD; a brain without git passes a copy of the
// brain taken before the change.
import { main } from "./engine.mjs";
process.exit(main("check", process.argv.slice(2)));
