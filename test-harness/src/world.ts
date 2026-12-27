import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { FsInstanceStore } from "../../src/instance/store-fs.js";

/**
 * The world of one run: four brains copied from the seed into the run's own
 * folder, and a clock. Nothing a run does ever touches the seed in docs/.
 */

export const ENGINE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const SEED_DIR = path.join(ENGINE_ROOT, "docs/sample-mesh-proposal");
export const TEAM = "fernhill-pursuits";
export const TEAM_DIR = "team";
export const PURSUIT = "pursuits/2026-larkmoor-website";

export type PersonId = "priya" | "tomas" | "nora";

export interface Person {
  id: PersonId;
  name: string;
  first: string;
  job: string;
  role: "owner" | "contributor";
  /** The claims file this person owns, in the pursuit folder. */
  claimsFile: string;
  letter: string;
  part: string;
  /** Whose claims this person's agent reviews. */
  reviews: PersonId;
}

export const PEOPLE: readonly Person[] = [
  { id: "priya", name: "Priya Nair", first: "Priya", job: "sales lead", role: "owner", claimsFile: "qualifications-claims.md", letter: "Q", part: "our experience, who leads the work, the price and the date", reviews: "nora" },
  { id: "tomas", name: "Tomas Reyes", first: "Tomas", job: "technical architect", role: "contributor", claimsFile: "approach-claims.md", letter: "A", part: "the approach and the estimate, with every assumption written down", reviews: "priya" },
  { id: "nora", name: "Nora Bell", first: "Nora", job: "account lead", role: "contributor", claimsFile: "client-claims.md", letter: "C", part: "what we may say about Larkmoor", reviews: "tomas" },
];

export function person(id: PersonId): Person {
  const p = PEOPLE.find((x) => x.id === id);
  if (!p) throw new Error(`no person ${id}`);
  return p;
}

/**
 * The simulated clock. The pursuit happens in late October 2026 (the
 * request is due 2026-10-30), so every write a run makes is dated in it,
 * Eastern time, whatever the machine's date is.
 */
export class SimClock {
  private ms: number;
  constructor(startIso = "2026-10-22T09:00:00-04:00") {
    this.ms = Date.parse(startIso);
  }
  now(): Date {
    return new Date(this.ms);
  }
  advance(minutes: number): void {
    this.ms += minutes * 60_000;
  }
  /** Jump to a day's morning. */
  morningOf(date: string): void {
    const t = Date.parse(`${date}T09:00:00-04:00`);
    if (t > this.ms) this.ms = t;
  }
  /** ISO with the Eastern offset (EDT until 2026-11-01). */
  iso(): string {
    const local = new Date(this.ms - 4 * 3600_000);
    return local.toISOString().replace(/\.\d{3}Z$/, "-04:00");
  }
  date(): string {
    return this.iso().slice(0, 10);
  }
}

export class World {
  readonly brainsDir: string;
  readonly clock: SimClock;
  private readonly stores = new Map<string, FsInstanceStore>();

  constructor(readonly runDir: string, clock = new SimClock()) {
    this.brainsDir = path.join(runDir, "brains");
    this.clock = clock;
  }

  /** Copy the seed into the run folder: four brains, no reports, no ledgers, no drafts. */
  static create(runDir: string, seedDir = SEED_DIR): World {
    if (existsSync(runDir)) rmSync(runDir, { recursive: true, force: true });
    mkdirSync(runDir, { recursive: true });
    const world = new World(runDir);
    cpSync(seedDir, world.brainsDir, {
      recursive: true,
      filter: (src) => !/(^|\/)(reports|ledger|drafts|approvals)(\/|$)/.test(path.relative(seedDir, src)) && !src.endsWith("README.md"),
    });
    for (const dir of ["team", ...PEOPLE.map((p) => p.id)]) {
      for (const sub of ["reports", "ledger", "drafts", "approvals"]) mkdirSync(path.join(world.brainsDir, dir, sub), { recursive: true });
    }
    return world;
  }

  /**
   * Real models: the seed's configs send every agent to the fake provider
   * (so nothing in docs/ ever calls a model by accident). An ai run points
   * them at the harness and model it was given instead.
   */
  useModels(harness: string, model: string): void {
    for (const dir of ["team", ...PEOPLE.map((p) => p.id)]) {
      const file = path.join(this.brainsDir, dir, "animamesh.config.json");
      const config = JSON.parse(readFileSync(file, "utf8")) as { cognition?: { overrides?: Record<string, unknown> } };
      config.cognition = { overrides: { "anthropic-api": { harness, model } } };
      writeFileSync(file, JSON.stringify(config, null, 2) + "\n", "utf8");
    }
  }

  dirOf(brain: string): string {
    return path.join(this.brainsDir, brain === TEAM ? TEAM_DIR : brain);
  }

  store(brain: string): FsInstanceStore {
    let s = this.stores.get(brain);
    if (!s) {
      s = new FsInstanceStore(this.dirOf(brain));
      this.stores.set(brain, s);
    }
    return s;
  }

  bundlePath(brain: string, rel: string): string {
    return path.join(this.dirOf(brain), "bundle", rel);
  }

  readBundle(brain: string, rel: string): string | null {
    const p = this.bundlePath(brain, rel);
    return existsSync(p) ? readFileSync(p, "utf8") : null;
  }

  writeBundle(brain: string, rel: string, content: string): void {
    const p = this.bundlePath(brain, rel);
    mkdirSync(path.dirname(p), { recursive: true });
    writeFileSync(p, content, "utf8");
  }

  /** Every file under a brain's drafts dir, relative to it, with its mtime. */
  drafts(brain: string): Map<string, number> {
    const root = path.join(this.dirOf(brain), "drafts");
    const out = new Map<string, number>();
    const walk = (dir: string) => {
      if (!existsSync(dir)) return;
      for (const name of readdirSync(dir)) {
        const abs = path.join(dir, name);
        const st = statSync(abs);
        if (st.isDirectory()) walk(abs);
        else if (!name.startsWith(".")) out.set(path.relative(root, abs).split(path.sep).join("/"), st.mtimeMs);
      }
    };
    walk(root);
    return out;
  }

  readDraft(brain: string, rel: string): string | null {
    const p = path.join(this.dirOf(brain), "drafts", rel);
    return existsSync(p) ? readFileSync(p, "utf8") : null;
  }

  /**
   * Move a draft aside (to `<name>.prev-<n>`), kept for the record. The
   * harness does this before it hands the draft's whole text to the agent
   * in the ask: the engine refuses a full replacement of a draft longer
   * than one run is shown, because an agent in a brain only ever sees part
   * of it. Here the agent was given all of it, so the old file steps aside
   * and the revision is written as a new one.
   */
  setDraftAside(brain: string, rel: string): void {
    const p = path.join(this.dirOf(brain), "drafts", rel);
    if (!existsSync(p)) return;
    let n = 1;
    while (existsSync(`${p}.prev-${n}`)) n++;
    renameSync(p, `${p}.prev-${n}`);
  }
}

/**
 * A file as a person sees it: whole, up to a size no claims file or
 * proposal should reach, and marked when it is cut, so nobody mistakes the
 * harness's cut for a broken file.
 */
export const SHOWN_MAX = 60_000;
export function shown(text: string): string {
  return text.length <= SHOWN_MAX ? text : `${text.slice(0, SHOWN_MAX)}\n\n(... the harness cut this file at ${SHOWN_MAX} characters for space; the file itself is whole)`;
}
