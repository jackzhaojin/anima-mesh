import { existsSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import * as path from "node:path";
import { parseConcept, serializeConcept } from "../../src/okf/frontmatter.js";
import { addLogEntry } from "../../src/okf/log.js";
import { computeExport } from "../../src/brains/core.js";
import { PEOPLE, PURSUIT, SEED_DIR, TEAM, TEAM_DIR, World, person, type PersonId } from "./world.js";
import { issueKey, validateBrain } from "./validate.js";
import { getConcept, loadBundle, type Bundle } from "../../src/okf/bundle.js";
import { asList } from "../../src/okf/trust.js";
import { checkClaimsFile } from "../../src/okf/claims-check.js";
import { LEFT_OUT_KEY } from "../../src/okf/claims-answers.js";
import { claimIdsOf, claimSectionsOf } from "../../src/okf/claims.js";
import { resolvePathField } from "../../src/okf/facts.js";
import { DECK_PATH, deckProblems, looseFigures } from "./deck.js";

/**
 * Contributing: how something a person's agent drafted in that person's
 * own brain becomes part of the team brain. Deterministic code, never a
 * model, and the only way anything enters the team brain in a run.
 *
 * The rules, each one a refusal with a reason and a ledger line:
 *  - a draft lands only in the pursuit folder (records only in the
 *    contributor's own evidence folder);
 *  - it may rest on the team brain's own files, and on the contributor's
 *    records that their brain SHARES with the team (the engine's export
 *    view decides, markings included): those are copied across with it;
 *  - never on anyone's own brain (`brain://<person>/...`), never on a record
 *    the contributor does not share, never on another person's record that
 *    is not already in the team brain;
 *  - what stands on a claims file says which of its claims it took
 *    (`x-animamesh-claims`): with none named, a change to any claim there
 *    would flag everything built on this one, and a change to the one it
 *    did take would be lost among them;
 *  - nothing of the contributor's that goes in, a draft with its front
 *    matter, a record, an answer, a signature's note or a reason, may name
 *    a record they keep private or copy its text (any eight words in a row
 *    from a concept their brain does not share);
 *  - a claims file is changed by its owner, from their own brain, and a
 *    review is never written by the owner of what it reviews;
 *  - the proposal and the deck rest on the claims files and nothing else;
 *  - a deck may say no figure and no date that is not in a claim its slide
 *    rests on, or in a record behind that claim (deck.ts);
 *  - and it may not leave the team brain with a validation error it did
 *    not have before. If it would, everything it wrote is rolled back.
 *
 * One thing the gate sets itself: the time a text came in (see
 * `datedByNow`), which is what a signature is measured against.
 */

export interface ContributionResult {
  ok: boolean;
  by: PersonId;
  kind: string;
  /** Team-brain path of the contributed file. */
  target?: string;
  /** Records copied into the team brain with it. */
  copied: string[];
  refused?: string;
  /** New validation warnings the contribution brought (accepted, reported). */
  warnings: string[];
  /** The reason names or quotes something private: the team's ledger records it without the reason. */
  privateReason?: boolean;
}

const PATHISH = /^[\w./-]+\.md$/;
/** A source as the file it means: `[the log](/evidence/x.md#hours)` is /evidence/x.md. What is not a path is left as written. */
export function fileMeant(written: string): string {
  const s = written.trim();
  const inner = /^\[[^\]]*\]\(\s*<?([^)>]*)>?\s*\)$/.exec(s)?.[1]?.trim() ?? s;
  const m = /^(\S+\.md|(?:\/|\.\.?\/).*\.md)(?:[#?].*)?$/i.exec(inner);
  return m && !/^[a-z][\w+.-]*:/i.test(inner) ? m[1]! : s;
}
const SHINGLE = 8;

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\[\^[^\]]+\]/g, " ")
    .replace(/[^a-z0-9.,%]+/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/[.,]+$/, ""))
    .filter(Boolean);
}

export function shingles(text: string): Set<string> {
  const w = words(text);
  const out = new Set<string>();
  for (let i = 0; i + SHINGLE <= w.length; i++) out.add(w.slice(i, i + SHINGLE).join(" "));
  return out;
}

const NOT_PRIVATE_DIRS = /^(agents|ops|events)\//;

/** What a person's brain shares with the team, and the text of what it does not. */
export async function personView(world: World, pid: PersonId) {
  const store = world.store(pid);
  const exp = await computeExport(store, TEAM);
  if (!exp.ok) throw new Error(`${pid} exports nothing to the team: ${exp.reason}`);
  const shared = new Map(exp.view.concepts.map((c) => [c.relPath, c.content]));
  const bundle = await store.loadBundle();
  const privateText = new Map<string, Set<string>>();
  for (const c of bundle.concepts) {
    if (shared.has(c.relPath) || NOT_PRIVATE_DIRS.test(c.relPath) || /(^|\/)(index|log)\.md$/.test(c.relPath)) continue;
    const t = String(c.frontmatter.type ?? "");
    if (["constitution", "index", "log"].includes(t)) continue;
    // Its title and its one line of description say as much as its body does.
    privateText.set(c.relPath, shingles([c.frontmatter.title, c.frontmatter.description, c.body].filter((x) => typeof x === "string").join("\n")));
  }
  return { shared, privateText };
}

/** Every text a value holds, however deep. */
function textsOf(v: unknown): string[] {
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(textsOf);
  return typeof v === "object" && v !== null && !(v instanceof Date) ? Object.values(v).flatMap(textsOf) : [];
}

/**
 * The leak guard: eight words in a row that a person keeps private, or the
 * path of a record they keep private, in any text of theirs on its way to
 * the team. Null when there is neither.
 */
export async function privateWordsIn(world: World, pid: PersonId, ...texts: string[]): Promise<string | null> {
  const { privateText } = await personView(world, pid);
  return copiesOf(pid, privateText, texts) ?? namesOf(pid, privateText, texts);
}

function copiesOf(pid: PersonId, privateText: Map<string, Set<string>>, texts: string[]): string | null {
  const said = shingles(texts.join("\n"));
  for (const [rel, sh] of privateText) {
    for (const s of sh) if (said.has(s)) return `it copies words from ${rel}, which ${person(pid).first}'s brain does not share with the team ("${s}")`;
  }
  return null;
}

function namesOf(pid: PersonId, privateText: Map<string, Set<string>>, texts: string[]): string | null {
  const text = texts.join("\n");
  const named = [...privateText.keys()].find((rel) => text.includes(rel));
  return named ? `it names ${named}, a record ${person(pid).first}'s brain does not share with the team` : null;
}

class Writes {
  private before = new Map<string, string | null>();
  constructor(private world: World) {}
  write(rel: string, content: string): void {
    const abs = this.world.bundlePath(TEAM, rel);
    if (!this.before.has(rel)) this.before.set(rel, existsSync(abs) ? readFileSync(abs, "utf8") : null);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, content, "utf8");
  }
  read(rel: string): string | null {
    return this.world.readBundle(TEAM, rel);
  }
  rollback(): void {
    for (const [rel, prev] of this.before) {
      const abs = this.world.bundlePath(TEAM, rel);
      if (prev === null) rmSync(abs, { force: true });
      else writeFileSync(abs, prev, "utf8");
    }
  }
  paths(): string[] {
    return [...this.before.keys()];
  }
}

function withShare(raw: string, token: string): string {
  // The key with whatever it holds on the lines under it.
  if (/^share:/m.test(raw.split(/^---\s*$/m)[1] ?? "")) return raw.replace(/^share:[^\n]*(?:\n(?:[ \t]+[^\n]*|- [^\n]*))*/m, `share: [${token}]`);
  return raw.replace(/^(type: .*)$/m, `$1\nshare: [${token}]`);
}

/**
 * The gate, not the agent, says when a text came into the team brain. An
 * agent is told the day and not the hour, so the `generated.at` it writes
 * is a guess, and the engine reads a signature older than the text as no
 * signature (trust.ts, currentVerifications). A guess ahead of the clock
 * left an owner unsigned who had a file fixed and signed it the same
 * morning; a guess behind it would let a signature stand over a text
 * revised after it, since a revision keeps the old `verified` entries. So
 * the time is set to the clock on the way in. A draft that records no
 * generation is left as it is.
 */
function datedByNow(raw: string, world: World): string {
  const parsed = parseConcept(raw);
  const gen = parsed?.frontmatter.generated;
  if (!parsed || typeof gen !== "object" || gen === null || Array.isArray(gen)) return raw;
  parsed.frontmatter.generated = { ...(gen as Record<string, unknown>), at: world.clock.iso() };
  return serializeConcept(parsed);
}

/**
 * Sign-offs belong to the people who gave them, not to a draft. Whatever a
 * draft says under `verified`, the file enters with exactly the sign-offs
 * the team brain already holds for it: a draft can neither carry a yes
 * nobody gave nor lose one somebody did (an old one stays as history, and
 * no longer counts once the text is newer). A signed file rewritten by a
 * draft that names no `generated` is dated here, or the old yes would
 * stand over the new words.
 */
function withSignoffsOf(raw: string, held: string | null, world: World, pid: PersonId): string {
  const parsed = parseConcept(raw);
  if (!parsed) return raw;
  const prior = held === null ? undefined : parseConcept(held)?.frontmatter.verified;
  if (prior === undefined && parsed.frontmatter.verified === undefined) return raw;
  if (prior === undefined) delete parsed.frontmatter.verified;
  else {
    parsed.frontmatter.verified = prior;
    // Nothing, an empty value or a bare date: the engine cannot tell from it that the text is newer than the yes.
    const gen = parsed.frontmatter.generated;
    if (typeof gen !== "object" || gen === null || Array.isArray(gen)) parsed.frontmatter.generated = { by: `human:${pid}`, at: world.clock.iso() };
  }
  return serializeConcept(parsed);
}

type SourceEntry = Record<string, unknown>;
/** The source entries of a file, read as the engine reads them: one entry written without a list is a list of one. */
const entriesOf = (fm: Record<string, unknown>): SourceEntry[] => asList(fm.sources).filter((e): e is SourceEntry => typeof e === "object" && e !== null && !Array.isArray(e));

/**
 * Leaving a point of the request out is a person's decision, so it is held
 * as a sign-off is: whatever a draft says under `x-animamesh-left-out`, the
 * file enters with what the team brain already holds, and nothing else. An
 * agent can neither wave a point away in somebody's name nor lose the
 * record that somebody did, by leaving it out, writing the path another
 * way or dropping the source it sits on.
 */
function withLeftOutOf(raw: string, held: string | null, target: string, team: Bundle): string {
  const parsed = parseConcept(raw);
  if (!parsed) return raw;
  const at = (e: SourceEntry) => (typeof e.resource === "string" ? (resolvePathField(team, target, e.resource) ?? e.resource) : "");
  const prior = new Map(entriesOf(held === null ? {} : (parseConcept(held)?.frontmatter ?? {})).filter((e) => e[LEFT_OUT_KEY] !== undefined).map((e) => [at(e), e]));
  const entries = entriesOf(parsed.frontmatter);
  if (!prior.size && !entries.some((e) => e[LEFT_OUT_KEY] !== undefined)) return raw;
  for (const e of entries) delete e[LEFT_OUT_KEY];
  for (const [path, was] of prior) {
    const now = entries.find((e) => at(e) === path);
    if (now) now[LEFT_OUT_KEY] = was[LEFT_OUT_KEY];
    else entries.push({ ...was, ...(entries.some((e) => e.id === was.id) ? { id: `${String(was.id)}-left-out` } : {}) });
  }
  const words = asList(parsed.frontmatter.sources).filter((e) => typeof e !== "object" || e === null);
  parsed.frontmatter.sources = [...words, ...entries];
  return serializeConcept(parsed);
}

function titleOf(raw: string, fallback: string): { title: string; description: string } {
  try {
    const p = parseConcept(raw);
    const title = typeof p?.frontmatter.title === "string" ? p.frontmatter.title : fallback;
    const description = typeof p?.frontmatter.description === "string" ? p.frontmatter.description : "";
    return { title, description };
  } catch {
    return { title: fallback, description: "" };
  }
}

function addIndexLine(w: Writes, indexRel: string, line: string, placeholder: RegExp, header?: string): void {
  let text = w.read(indexRel) ?? (header ?? "# Index\n");
  const link = /\]\(([^)]+)\)/.exec(line)?.[1];
  if (link && text.includes(`](${link})`)) {
    text = text.replace(new RegExp(`^- \\[[^\\n]*\\]\\(${link.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\)[^\\n]*$`, "m"), line);
  } else {
    text = text.replace(placeholder, "").replace(/\s*$/, "\n") + line + "\n";
  }
  w.write(indexRel, text.replace(/\n{3,}/g, "\n\n"));
}

function copyRecord(w: Writes, pid: PersonId, file: string, raw: string): string {
  const p = person(pid);
  const rel = `evidence/${pid}/${file}`;
  w.write(rel, withShare(raw, "members"));
  const { title, description } = titleOf(raw, file);
  addIndexLine(w, `evidence/${pid}/index.md`, `- [${title}](${file}) - ${description}`, /^Nothing contributed yet\.\n?/m, `# From ${p.name}, ${p.job}\n\nRecords ${p.first} contributed from their own brain. Each is a copy; the original stays with ${p.first}.\n\nNothing contributed yet.\n`);
  addIndexLine(w, "evidence/index.md", `- [${p.name}, ${p.job}](${pid}/index.md) - Records ${p.first} contributed.`, /^Nothing has been contributed yet\.\n?/m);
  return rel;
}

function logLine(w: Writes, date: string, entry: string): void {
  w.write("log.md", addLogEntry(w.read("log.md"), date, entry));
}

async function finish(world: World, w: Writes, result: ContributionResult, errorsBefore: Set<string>, warnBefore: Set<string>): Promise<ContributionResult> {
  const after = await validateBrain(world.dirOf(TEAM));
  const newErrors = after.errors.filter((i) => !errorsBefore.has(issueKey(i)));
  if (newErrors.length > 0) {
    w.rollback();
    return ledger(world, { ...result, ok: false, copied: [], refused: `it would leave the team brain invalid: ${newErrors.slice(0, 3).map((i) => `${i.rule} at ${i.path}: ${i.message}`).join("; ")}` });
  }
  result.warnings = after.warnings.filter((i) => !warnBefore.has(issueKey(i))).map((i) => `${i.rule} at ${i.path}: ${i.message}`);
  return ledger(world, result);
}

async function ledger(world: World, r: ContributionResult): Promise<ContributionResult> {
  const entry = {
    ts: world.clock.now().toISOString(),
    runId: `contribution-${world.clock.now().getTime()}-${r.by}`,
    agent: `human:${r.by}`,
    action: r.ok ? "contribution-accepted" : "contribution-refused",
    type: "contribution",
    detail: { kind: r.kind, target: r.target, copied: r.copied, ...(r.refused ? { refused: r.refused } : {}) },
  };
  // The contributor's own ledger keeps the whole reason. The team's ledger
  // gets it only when it names nothing of the contributor's own brain: a
  // refusal for privacy would otherwise carry the private path or words
  // into the very brain it kept them out of.
  const privateReason = r.refused !== undefined && r.privateReason === true;
  const teamEntry = privateReason
    ? { ...entry, detail: { ...entry.detail, refused: "it rests on or copies something the contributor's brain does not share with the team (the reason is in their own ledger)" } }
    : entry;
  await world.store(TEAM).appendLedger(teamEntry);
  await world.store(r.by).appendLedger(entry);
  return r;
}

/**
 * Contribute one draft from a person's own drafts dir. `draftRel` is the
 * path under that dir, `team/<team-brain path>`.
 */
export async function contributeDraft(
  world: World,
  pid: PersonId,
  draftRel: string,
  kind: string,
  /** Whose drafts dir it comes from: the person's own brain, or the team's (the editor's drafts, accepted by a member). */
  from: PersonId | typeof TEAM = pid,
): Promise<ContributionResult> {
  const base: ContributionResult = { ok: false, by: pid, kind, copied: [], warnings: [] };
  const refuse = (reason: string, privateReason = false) => ledger(world, { ...base, refused: reason, ...(privateReason ? { privateReason } : {}) });
  const raw = world.readDraft(from, draftRel);
  if (raw === null) return refuse(`there is no draft at drafts/${draftRel}`);
  // The editor's drafts are in the team brain's own drafts dir, where the
  // pursuit's path alone is as plain as team/<path>: both are accepted.
  const editorPlain = from === TEAM && draftRel.startsWith(`${PURSUIT}/`);
  if (!draftRel.startsWith("team/") && !editorPlain) return refuse(`a draft for the team goes under drafts/team/, not drafts/${draftRel}`);
  const target = editorPlain ? draftRel : draftRel.slice("team/".length);
  if (!target.startsWith(`${PURSUIT}/`) || target.includes("..") || !target.endsWith(".md") || target.slice(PURSUIT.length + 1).includes("/")) {
    return refuse(`a contribution lands in ${PURSUIT}/, not ${target}`, true);
  }
  const file = target.slice(PURSUIT.length + 1);
  // On a disk that does not tell cases apart, Client-Claims.md is client-claims.md, and no rule below would know it.
  if (file !== file.toLowerCase()) return refuse(`${file} has capital letters in its name: file names here are lower case (${file.toLowerCase()})`, true);
  // Its name goes in the ledger, the index and the log for everyone to read, a refusal's too: so it is read first.
  const view = await personView(world, pid);
  const inName = copiesOf(pid, view.privateText, [file.replace(/[-_.]+/g, " ")]);
  if (inName) return refuse(inName, true);
  base.target = target;
  // Whose file it is to change.
  const owner = PEOPLE.find((p) => p.claimsFile === file);
  if (owner && (owner.id !== pid || from !== pid)) return refuse(`${file} is ${owner.first}'s: only ${owner.first} changes it, from their own brain`);
  const reviewed = PEOPLE.find((p) => file.endsWith(`-review-of-${p.claimsFile}`));
  if (reviewed?.id === pid) return refuse(`${file} would be ${reviewed.first}'s own review of ${reviewed.first}'s claims: another member's agent reviews them`);
  // A review or a note belongs to whoever brought it. The proposal and the deck are the team's, and any member may take the editor's next version.
  const brought = file === "proposal.md" || target === DECK_PATH ? undefined : (await world.store(TEAM).readLedger()).filter((e) => e.action === "contribution-accepted" && (e.detail as { target?: unknown } | undefined)?.target === target).at(-1);
  if (brought && brought.agent !== `human:${pid}`) return refuse(`${file} was contributed by another member, and only they replace it`);
  if (/-answer-from-/.test(file)) return refuse(`${file} is an answer in a person's own words, and no draft writes one`);
  // What the client sent is not ours to reword: the request, its count and its answers stand as they were recorded.
  if (existsSync(path.join(SEED_DIR, TEAM_DIR, "bundle", target))) return refuse(`${target} is what the team was given, and a draft does not replace it`);
  let parsed;
  try {
    parsed = parseConcept(raw);
  } catch (err) {
    return refuse(`its front matter does not parse: ${err instanceof Error ? err.message : String(err)}`, true);
  }
  if (!parsed || typeof parsed.frontmatter.type !== "string") return refuse("it has no front matter with a type");

  const must = owner ? "claims" : reviewed ? "reference" : file === "proposal.md" ? "proposal" : target === DECK_PATH ? "deck" : undefined;
  if (must && parsed.frontmatter.type !== must) return refuse(`${file} is of type ${must}, not ${parsed.frontmatter.type}: its rules go by its type`);

  const shared = from === TEAM ? new Map<string, string>() : view.shared;
  const texts = [raw, ...textsOf(parsed.frontmatter)];
  const copied = copiesOf(pid, view.privateText, texts);
  if (copied) return refuse(copied, true);
  const link = /\[[^\]]*\]\(\s*<?(brain:\/\/[^)\s>]*)/i.exec(parsed.body);
  if (link) return refuse(`its text links to ${link[1]}, a member's own brain; the team brain may link only to what its members can open`, true);

  const w = new Writes(world);
  const team = await loadBundle(path.join(world.dirOf(TEAM), "bundle"));
  const before = await validateBrain(world.dirOf(TEAM));
  const errorsBefore = new Set(before.errors.map(issueKey));
  const warnBefore = new Set(before.warnings.map(issueKey));
  const copies: Array<[string, string]> = [];
  const sources = asList(parsed.frontmatter.sources);
  const targetDir = path.posix.dirname(target);
  for (const s of sources) {
    // A source may be a bare string: it is its resource, and held to the same rules.
    const written = typeof s === "object" && s !== null ? (s as Record<string, unknown>).resource : s;
    if (typeof written !== "string") continue;
    // A place inside a file is that file.
    const resource = fileMeant(written);
    const entry: SourceEntry = typeof s === "object" && s !== null ? (s as SourceEntry) : {};
    const role = String(entry["x-animamesh-role"] ?? "evidence").trim().toLowerCase();
    const brain = /brain:\/\/([^/\s]*)/i.exec(resource);
    if (brain) {
      if (brain[1] === TEAM) return refuse(`it cites ${resource}: inside the team brain, write the path itself`);
      return refuse(`it rests on ${resource}, a member's own brain; the team brain may rest only on copies its members can open`, true);
    }
    // What goes to the client is written from the claims: whatever else it stands on, a record or a person's word, is a claim's to hold.
    if ((must === "proposal" || must === "deck") && role === "evidence" && !PEOPLE.some((p) => resource.replace(/^.*\//, "") === p.claimsFile)) {
      return refuse(`the ${must} rests on ${resource.length > 80 ? `"${resource.slice(0, 77)}..."` : resource}, and it is written from the three claims files only: name the claim that says it, or give the source another role`, !PATHISH.test(resource));
    }
    if (/^(?:\/|\.\.?\/).*\.md$/i.test(resource) && !PATHISH.test(resource)) return refuse(`it cites ${resource}, which is not a file name the team brain has`, true);
    if (!PATHISH.test(resource)) continue; // words, a URL, a drive path: evidence in words
    const rel = resource.startsWith("/") ? path.posix.normalize(resource.slice(1)) : path.posix.normalize(path.posix.join(targetDir, resource));
    if (rel.startsWith("..")) return refuse(`it cites ${resource}, which is outside the team brain`, true);
    const own = /^evidence\/([^/]+)\/([^/]+\.md)$/.exec(rel);
    if (own && !existsSync(world.bundlePath(TEAM, rel))) {
      if (own[1] !== pid) return refuse(`it cites ${rel}, another member's record that is not in the team brain; only its owner can contribute it`);
      const record = shared.get(`evidence/${own[2]}`);
      if (record === undefined) return refuse(`it rests on evidence/${own[2]}, which ${person(pid).first}'s brain does not share with the team (or does not have)`, true);
      // A copy that comes along is held to what a record brought by hand is held to.
      const leak = copiesOf(pid, view.privateText, [record]) ?? namesOf(pid, view.privateText, [record]);
      if (leak) return refuse(`the record evidence/${own[2]} that comes with it cannot: ${leak}`, true);
      copies.push([own[2]!, record]);
      continue;
    }
    // The path itself may say something: one that is not of the team brain's own folders is kept out of the team's ledger.
    if (rel !== target && !existsSync(world.bundlePath(TEAM, rel))) return refuse(`it cites ${resource}, which is not in the team brain`, !/^(?:pursuits|evidence|decisions|organization)\//.test(rel));
    // A review reads a claims file whole; anything that stands on one took some of its claims.
    if (parsed.frontmatter.type !== "reference" && role !== "prior") {
      const cited = getConcept(team, rel);
      if (cited?.frontmatter.type === "claims") {
        const took = claimIdsOf(entry);
        if (!took.length) return refuse(`it rests on ${resource} and does not say which claims it took: name them in that source entry, \`x-animamesh-claims: [...]\`, and in the text`);
        const sections = claimSectionsOf(cited);
        const none = took.filter((id) => !sections.some((x) => x.id === id));
        if (none.length) return refuse(`it takes ${none.join(", ")} from ${resource}, which has no such claim`);
        const gone = took.filter((id) => sections.some((x) => x.id === id && x.retired));
        if (gone.length) return refuse(`it takes ${gone.join(", ")} from ${resource}, which ${gone.length > 1 ? "are" : "is"} retired there: nobody claims it now`);
      }
    }
  }

  // A source that cites a private record has been refused for that by now; this is a name anywhere else in the text.
  const named = namesOf(pid, view.privateText, texts);
  if (named) return refuse(named, true);

  for (const [file, content] of copies) base.copied.push(copyRecord(w, pid, file, content));
  const held = world.readBundle(TEAM, target);
  w.write(target, datedByNow(withLeftOutOf(withSignoffsOf(withShare(raw, "members"), held, world, pid), held, target, team), world));
  const { title, description } = titleOf(raw, path.posix.basename(target));
  addIndexLine(
    w,
    `${PURSUIT}/index.md`,
    `- [${title}](${path.posix.basename(target)}) - ${description ? description.replace(/\s+$/, "") + " " : ""}(from ${person(pid).first})`,
    /^Nothing yet\.\n?/m,
  );
  logLine(w, world.clock.date(), `- **Contribution**: ${person(pid).first} contributed [${title}](${target})${copies.length ? ` and ${copies.length} record(s) of their own` : ""}.`);
  // A claims file enters whole or not at all: the claims skill never
  // commits one that fails its shape rules (K1-K3: every claim has its
  // evidence, argument and what it serves; ids unique; footnotes defined).
  if (parsed.frontmatter.type === "claims") {
    const r = checkClaimsFile(await loadBundle(path.join(world.dirOf(TEAM), "bundle")), target, null);
    const bad = (r?.rules ?? []).filter((x) => x.status === "fail");
    if (bad.length) {
      w.rollback();
      return ledger(world, { ...base, refused: `its claims are not whole (okf claims check): ${bad.map((f) => `${f.id} ${f.details.slice(0, 3).join("; ")}`).join("; ")}` });
    }
  }
  // A proposal says no figure its claims do not: the signature is on theirs.
  if (must === "proposal") {
    const loose = looseFigures(raw, team);
    if (loose.length) {
      w.rollback();
      return ledger(world, { ...base, copied: [], refused: `no claim it takes holds ${loose.slice(0, 6).join("; ")}${loose.length > 6 ? `; and ${loose.length - 6} more` : ""}: write the figure as the claim has it, or take the claim that holds it (its marker and x-animamesh-claims)` });
    }
  }
  // A deck enters only when every figure on every slide has a claim under it.
  if (target === DECK_PATH) {
    let bad: string[];
    try {
      bad = deckProblems(raw, await loadBundle(path.join(world.dirOf(TEAM), "bundle")));
    } catch (err) {
      // A deck the rule cannot read has not passed it: it never stays in.
      bad = [`it could not be checked (${err instanceof Error ? err.message : String(err)})`];
    }
    if (bad.length) {
      w.rollback();
      return ledger(world, { ...base, copied: [], refused: `the deck is not ready: ${bad.slice(0, 8).join("; ")}${bad.length > 8 ? `; and ${bad.length - 8} more` : ""}` });
    }
  }
  return finish(world, w, { ...base, ok: true }, errorsBefore, warnBefore);
}

/** Contribute (again) one of the person's own records, e.g. after it changed. */
export async function contributeRecord(world: World, pid: PersonId, recordRel: string): Promise<ContributionResult> {
  const base: ContributionResult = { ok: false, by: pid, kind: "record", copied: [], warnings: [] };
  const view = await personView(world, pid);
  const m = /^(?:[^/]+\/)*([^/]+\.md)$/.exec(recordRel);
  const content = view.shared.get(recordRel);
  if (!m || content === undefined) return ledger(world, { ...base, refused: `${recordRel} is not a record ${person(pid).first}'s brain shares with the team`, privateReason: true });
  const leak = await privateWordsIn(world, pid, content);
  if (leak) return ledger(world, { ...base, refused: leak, privateReason: true });
  const w = new Writes(world);
  const before = await validateBrain(world.dirOf(TEAM));
  base.target = copyRecord(w, pid, m[1]!, content);
  base.copied.push(base.target);
  logLine(w, world.clock.date(), `- **Contribution**: ${person(pid).first} brought [${titleOf(content, m[1]!).title}](${base.target}) up to date.`);
  return finish(world, w, { ...base, ok: true }, new Set(before.errors.map(issueKey)), new Set(before.warnings.map(issueKey)));
}

/** A person's own yes to a file in the team brain: a `verified` entry by them, now. */
export async function sign(world: World, pid: PersonId, rel: string, note: string): Promise<ContributionResult> {
  const base: ContributionResult = { ok: false, by: pid, kind: "sign", target: rel, copied: [], warnings: [] };
  const raw = world.readBundle(TEAM, rel);
  if (raw === null) return ledger(world, { ...base, refused: `${rel} is not in the team brain` });
  const parsed = parseConcept(raw);
  if (!parsed) return ledger(world, { ...base, refused: `${rel} has no front matter` });
  // The yes stands whatever was written beside it: a note that copies private words is left off, and the signer's own ledger says so.
  const leak = await privateWordsIn(world, pid, note);
  if (leak) {
    await world.store(pid).appendLedger({ ts: world.clock.now().toISOString(), runId: `sign-${world.clock.now().getTime()}-${pid}`, agent: `human:${pid}`, action: "sign-note-left-off", type: "contribution", detail: { target: rel, reason: leak } });
    note = "read every claim";
  }
  const verified = Array.isArray(parsed.frontmatter.verified) ? [...parsed.frontmatter.verified] : parsed.frontmatter.verified ? [parsed.frontmatter.verified] : [];
  verified.push({ by: `human:${pid}`, at: world.clock.iso(), note });
  parsed.frontmatter.verified = verified;
  const w = new Writes(world);
  const before = await validateBrain(world.dirOf(TEAM));
  w.write(rel, serializeConcept(parsed));
  logLine(w, world.clock.date(), `- **Signed**: ${person(pid).first} confirmed [${titleOf(raw, rel).title}](${rel}).`);
  return finish(world, w, { ...base, ok: true }, new Set(before.errors.map(issueKey)), new Set(before.warnings.map(issueKey)));
}

/** A person's own decision to leave a point of the request out of an output: their name, the day and their reason, on the source entry that cites the request. */
export async function leaveOut(world: World, pid: PersonId, rel: string, requestRel: string, point: string, why: string): Promise<ContributionResult> {
  const base: ContributionResult = { ok: false, by: pid, kind: "left-out", target: rel, copied: [], warnings: [] };
  const raw = world.readBundle(TEAM, rel);
  const parsed = raw === null ? null : parseConcept(raw);
  if (raw === null || !parsed) return ledger(world, { ...base, refused: `${rel} is not in the team brain` });
  const leak = await privateWordsIn(world, pid, why);
  if (leak) return ledger(world, { ...base, refused: leak, privateReason: true });
  const bundle = await loadBundle(path.join(world.dirOf(TEAM), "bundle"));
  const sources = [...asList(parsed.frontmatter.sources)];
  parsed.frontmatter.sources = sources;
  let entry = entriesOf(parsed.frontmatter).find((e) => typeof e.resource === "string" && resolvePathField(bundle, rel, e.resource) === requestRel);
  if (!entry) sources.push((entry = { id: "request", resource: `/${requestRel}`, "x-animamesh-role": "guidance" }));
  const earlier = Array.isArray(entry[LEFT_OUT_KEY]) ? (entry[LEFT_OUT_KEY] as SourceEntry[]).filter((x) => String(x?.point) !== point) : [];
  entry[LEFT_OUT_KEY] = [...earlier, { point, by: `human:${pid}`, at: world.clock.date(), why }];
  const w = new Writes(world);
  const before = await validateBrain(world.dirOf(TEAM));
  w.write(rel, serializeConcept(parsed));
  logLine(w, world.clock.date(), `- **Left out on purpose**: ${person(pid).first} left point ${point} of the request out of [${titleOf(raw, rel).title}](${rel}): ${why.replace(/\s+/g, " ").trim()}`);
  return finish(world, w, { ...base, ok: true }, new Set(before.errors.map(issueKey)), new Set(before.warnings.map(issueKey)));
}

/** A person's own written answer to a review, in their words (no agent). */
export async function answerInWords(world: World, pid: PersonId, reviewRel: string, text: string): Promise<ContributionResult> {
  const p = person(pid);
  const file = `${world.clock.date()}-answer-from-${pid}-to-${path.posix.basename(reviewRel)}`;
  const rel = `${PURSUIT}/${file}`;
  const base: ContributionResult = { ok: false, by: pid, kind: "answer", target: rel, copied: [], warnings: [] };
  if (world.readBundle(TEAM, reviewRel) === null) return ledger(world, { ...base, refused: `${reviewRel} is not in the team brain` });
  const leak = await privateWordsIn(world, pid, text);
  if (leak) return ledger(world, { ...base, refused: leak, privateReason: true });
  const reviewTitle = titleOf(world.readBundle(TEAM, reviewRel)!, reviewRel).title;
  const content = serializeConcept({
    frontmatter: {
      type: "reference",
      share: ["members"],
      title: `${p.first}'s answer to ${reviewTitle.replace(/\s+/g, " ")}`,
      description: `What ${p.first} says back to the review, in their own words.`,
      date: world.clock.date(),
      "memory-layer": "working",
      generated: { by: `human:${pid}`, at: world.clock.iso() },
      sources: [
        { id: "review", resource: path.posix.basename(reviewRel), "x-animamesh-role": "intent" },
        { id: "own", resource: `${p.first}, ${world.clock.date()}: my answer to the review`, author: `human:${pid}`, "x-animamesh-role": "evidence" },
      ],
    },
    body: `\n# ${p.first}'s answer to the review\n\n${text.trim()}[^own]\n\n[^own]: ${p.first}'s own words, ${world.clock.date()}\n`,
  });
  const w = new Writes(world);
  const before = await validateBrain(world.dirOf(TEAM));
  w.write(rel, content);
  addIndexLine(w, `${PURSUIT}/index.md`, `- [${p.first}'s answer to ${reviewTitle.replace(/\s+/g, " ")}](${file}) - In ${p.first}'s own words. (from ${p.first})`, /^Nothing yet\.\n?/m);
  logLine(w, world.clock.date(), `- **Answer**: ${p.first} answered [the review](${reviewRel}) in their own words.`);
  return finish(world, w, { ...base, ok: true }, new Set(before.errors.map(issueKey)), new Set(before.warnings.map(issueKey)));
}
