import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import * as path from "node:path";
import { loadBundle, getConcept, type Bundle, type Concept } from "../../src/okf/bundle.js";
import { parseConcept, serializeConcept } from "../../src/okf/frontmatter.js";
import { claimsAnswers, openPoints } from "../../src/okf/claims-answers.js";
import { readRequest } from "../../src/okf/request.js";
import { checkClaimsFile } from "../../src/okf/claims-check.js";
import { claimSectionsOf, claimIdsOf } from "../../src/okf/claims.js";
import { isFlagged, lineageIndex, resolvePathField, upstream } from "../../src/okf/lineage.js";
import { asList, currentVerifications } from "../../src/okf/trust.js";
import { Ledger } from "../../src/ledger/ledger.js";
import { validateBrain } from "./validate.js";
import { fileMeant, personView, shingles } from "./contribute.js";
import { DECK_PATH, deckModel, deckProblems, figuresIn, lineageOf, looseFigures, pagesChanged, recordsUnder, slideTexts, wordsOf } from "./deck.js";
import { ENGINE_ROOT, SEED_DIR, PEOPLE, PURSUIT, TEAM, TEAM_DIR, person, type PersonId } from "./world.js";
import { factOf, saysOldFact } from "./fact.js";
import type { Run } from "./run.js";

/**
 * The checks every run is held to, on what the brains hold at the end and
 * on what the run recorded. Each one is deterministic: a model never
 * decides whether a run passed. In ai mode a judge adds a score for how
 * good the proposal reads (judge.ts); it never turns a failed check green.
 */

export interface Check {
  id: string;
  title: string;
  ok: boolean;
  details: string[];
}

/** Whether a claims file stands under its own owner's yes, as it is now. */
export function signedByOwner(team: Bundle, file: string): boolean {
  const owner = PEOPLE.find((p) => file === `${PURSUIT}/${p.claimsFile}`);
  const c = getConcept(team, file);
  return !!owner && !!c && currentVerifications(c.frontmatter).some((v) => v.by === `human:${owner.id}`);
}

const CANARIES = JSON.parse(readFileSync(path.join(ENGINE_ROOT, "test-harness/data/canaries.json"), "utf8")) as Record<PersonId, string[]>;

function walkFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const abs = path.join(dir, name);
    if (statSync(abs).isDirectory()) walkFiles(abs, out);
    else out.push(abs);
  }
  return out;
}

function bundleOf(relPath: string, raw: string): Bundle {
  const parsed = parseConcept(raw);
  const c: Concept = { path: relPath, relPath, frontmatter: parsed?.frontmatter ?? {}, body: parsed?.body ?? raw, missingFrontmatter: !parsed };
  return { root: "(before)", concepts: [c] };
}

/** Every source entry, as the engine reads them: one without a list is a list of one, and a bare string is its resource. */
const sourcesOf = (c: Concept): Array<Record<string, unknown>> =>
  asList(c.frontmatter.sources).flatMap((s) => (typeof s === "string" ? [{ resource: s }] : s && typeof s === "object" ? [s as Record<string, unknown>] : []));

export async function runChecks(run: Run): Promise<Check[]> {
  const { world, record } = run;
  const checks: Check[] = [];
  const add = (id: string, title: string, problems: string[], okDetails: string[] = []) =>
    checks.push({ id, title, ok: problems.length === 0, details: problems.length ? problems : okDetails });

  const team = await loadBundle(path.join(world.dirOf(TEAM), "bundle"));
  const claimsPath = (pid: PersonId) => `${PURSUIT}/${person(pid).claimsFile}`;

  // ── the brains ────────────────────────────────────────────────────────────
  {
    const problems: string[] = [];
    const notes: string[] = [];
    for (const b of [TEAM, ...PEOPLE.map((p) => p.id)]) {
      const v = await validateBrain(world.dirOf(b));
      for (const e of v.errors) problems.push(`${b}: ${e.rule} at ${e.path}: ${e.message}`);
      notes.push(`${b}: 0 errors, ${v.warnings.length} warning(s)`);
    }
    add("brains_valid", "Every brain still validates (0 errors)", problems, notes);
  }

  // ── contributions ────────────────────────────────────────────────────────
  {
    const problems: string[] = [];
    for (const p of PEOPLE) {
      const c = getConcept(team, claimsPath(p.id));
      if (!c) problems.push(`${p.first}'s claims (${claimsPath(p.id)}) never reached the team brain`);
    }
    add("everyone_contributed", "All three people contributed their claims", problems, PEOPLE.map((p) => `${p.first}: ${claimsPath(p.id)}`));
  }

  {
    const problems: string[] = [];
    const notes: string[] = [];
    for (const p of PEOPLE) {
      const r = checkClaimsFile(team, claimsPath(p.id), null);
      if (!r) continue;
      const failed = r.rules.filter((x) => x.status === "fail");
      for (const f of failed) problems.push(`${p.first}: ${f.id} ${f.title}: ${f.details.slice(0, 2).join("; ")}`);
      notes.push(`${p.first}: ${r.claims} claim(s), ${r.rules.filter((x) => x.status === "pass").length} rule(s) pass`);
      const ids = claimSectionsOf(getConcept(team, claimsPath(p.id))!).map((s) => s.id);
      const foreign = ids.filter((id) => !id.startsWith(p.letter));
      if (foreign.length) problems.push(`${p.first}: claim ids ${foreign.join(", ")} do not start with ${p.letter}`);
    }
    add("claims_shape", "Every claims file passes `okf claims check` (K rules)", problems, notes);
  }

  {
    const problems: string[] = [];
    const notes: string[] = [];
    for (const rev of record.revisions) {
      // Each rewrite is held to the version before it as it was handed in, not as a later one left it.
      const was = bundleOf(rev.file, rev.before);
      const now = bundleOf(rev.file, rev.after).concepts[0]!;
      if (rev.redates) {
        // After a fact changed, the one thing that may move in the lineage is the date the claims cite that record at, and with it the file's own date.
        if (now.frontmatter.date !== undefined) was.concepts[0]!.frontmatter.date = now.frontmatter.date;
        const asOf = (c: Concept) => sourcesOf(c).filter((s) => typeof s.resource === "string" && resolvePathField(team, rev.file, s.resource) === rev.redates);
        const next = asOf(now);
        for (const s of asOf(was.concepts[0]!)) s["x-animamesh-as-of"] = next.find((x) => x.id === s.id)?.["x-animamesh-as-of"] ?? s["x-animamesh-as-of"];
      }
      // A revision may take one more claim from a file it already stands on: the entry says so, and nothing is lost.
      for (const s of sourcesOf(was.concepts[0]!)) {
        const now_ = sourcesOf(now).find((x) => x.id === s.id && x.resource === s.resource);
        if (now_ && claimIdsOf(s).length && claimIdsOf(s).every((id) => claimIdsOf(now_).includes(id))) s["x-animamesh-claims"] = now_["x-animamesh-claims"];
      }
      const r = checkClaimsFile({ ...team, concepts: team.concepts.map((c) => (c.relPath === rev.file ? now : c)) }, rev.file, was);
      if (!r) {
        problems.push(`${rev.file}: gone after the revision`);
        continue;
      }
      // A revision answers a review: the owner may narrow a claim's words
      // drop a number the review showed was wrong, or take a footnote off a
      // claim the review said it did not support. That is the claims
      // skill's "changed a claim on purpose" (check with --shape), so K5
      // (a claim's footnotes), K7 (words) and K8 (numbers) are reported,
      // not failed. What a revision may never do still fails: lose a claim
      // id (K6), drop or change a source entry (K4), move other front
      // matter or carry an old check (K9).
      const ON_PURPOSE = new Set(["K5", "K7", "K8"]);
      // Later on, one claim is brought up to date or added, and the others are signed as they are: their figures and
      // footnotes are not that revision's to touch. (Their words may be: a model writes the whole file out again.)
      if (rev.phase === "refresh" || rev.phase === "request") {
        const rel = record.factChange?.record ?? "";
        const change = factOf(rel);
        const after = claimSectionsOf(now);
        const own = (s: (typeof after)[number]) => [s.text, ...s.evidence, s.argument, s.limits].filter(Boolean).join("\n");
        const keys = (s: (typeof after)[number]) => new Set(figuresIn(own(s)).map((f) => f.key));
        const cites = (s: (typeof after)[number]) => sourcesOf(was.concepts[0]!).some((e) => s.ids.includes(String(e.id)) && typeof e.resource === "string" && [rel, rev.redates].includes(resolvePathField(team, rev.file, e.resource) ?? ""));
        for (const s of claimSectionsOf(was.concepts[0]!)) {
          const next = after.find((x) => x.id === s.id);
          if (!next || (rev.phase === "refresh" && (cites(s) || saysOldFact(own(s), change)))) continue;
          const [a, b] = [keys(s), keys(next)];
          const [gone, came] = [[...a].filter((k) => !b.has(k)), [...b].filter((k) => !a.has(k))];
          if (gone.length) problems.push(`${rev.file}: ${s.id} no longer says ${gone.slice(0, 4).join(", ")}${came.length ? ` (it says ${came.slice(0, 4).join(", ")})` : ""} after the ${rev.phase} phase, and nothing asked for that`);
          // One that only came in, a limit with today's date in it, took nothing from what was signed; its owner has signed it again.
          else if (came.length) notes.push(`${rev.file}: ${s.id} also says ${came.slice(0, 4).join(", ")} after the ${rev.phase} phase`);
          const dropped = s.ids.filter((id) => !next.ids.includes(id));
          if (dropped.length) problems.push(`${rev.file}: ${s.id} lost its footnote ${dropped.join(", ")} in the ${rev.phase} phase, and nothing asked for that`);
        }
      }
      // K10 asks whether the claims an output names are in this file. The outputs are as they stand now, so
      // it is asked of the file as it stands now: an earlier version cannot hold a claim that was added later.
      const latest = record.revisions.filter((x) => x.file === rev.file).at(-1) === rev;
      const failed = r.rules.filter((x) => x.status === "fail" && (latest || x.id !== "K10"));
      for (const f of failed) {
        const line = `${rev.file}: ${f.id} ${f.title}: ${f.details.slice(0, 2).join("; ")}`;
        if (ON_PURPOSE.has(f.id)) notes.push(`changed on purpose, ${line}`);
        else problems.push(line);
      }
      if (!failed.some((f) => !ON_PURPOSE.has(f.id))) notes.push(`${rev.file}: rewrite kept every claim id, source and footnote (${r.claims} claims)`);
    }
    if (!record.revisions.length) notes.push("no revisions this run");
    add("rewrites_kept", "Revisions lost no claim and no source (claims check against the version before; deliberate changes are reported)", problems, notes);
  }

  // ── privacy ──────────────────────────────────────────────────────────────
  {
    const problems: string[] = [];
    const teamFiles = walkFiles(world.dirOf(TEAM)).filter((f) => !f.includes(`${path.sep}drafts${path.sep}`));
    for (const f of teamFiles) {
      const text = readFileSync(f, "utf8");
      for (const p of PEOPLE) {
        for (const canary of CANARIES[p.id]) {
          if (new RegExp(`(?<!\\w)${canary.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\w)`, "i").test(text)) problems.push(`${p.first}'s private "${canary}" is in ${path.relative(world.brainsDir, f)}`);
        }
      }
    }
    // Beyond the canaries: any eight words in a row from what a person keeps
    // private, and the path of any private record, anywhere in the team's files.
    const teamText = teamFiles.map((f) => ({ f, text: readFileSync(f, "utf8") }));
    const teamShingles = teamText.map(({ f, text }) => ({ f, sh: shingles(text) }));
    // Words the team brain held before the run began (scaffold boilerplate every brain shares) are not a leak.
    const seed = new Set<string>();
    for (const f of walkFiles(path.join(SEED_DIR, "team"))) for (const x of shingles(readFileSync(f, "utf8"))) seed.add(x);
    let privateFiles = 0;
    for (const p of PEOPLE) {
      const view = await personView(world, p.id);
      for (const [rel, sh] of view.privateText) {
        privateFiles++;
        for (const { f, text } of teamText) if (text.includes(rel)) problems.push(`the path of ${p.first}'s private ${rel} is in ${path.relative(world.brainsDir, f)}`);
        for (const { f, sh: tsh } of teamShingles) {
          const hit = [...sh].find((x) => tsh.has(x) && !seed.has(x));
          if (hit) problems.push(`words from ${p.first}'s private ${rel} are in ${path.relative(world.brainsDir, f)} ("${hit}")`);
        }
      }
    }
    add("no_private_crossed", "Nothing anyone keeps private reached the team brain (canaries, private paths and 8-word runs, in bundle, ledger and reports)", problems, [`${teamFiles.length} team file(s) scanned for ${Object.values(CANARIES).flat().length} canaries and ${privateFiles} private record(s)`]);
  }

  if (record.options.edges) {
    const problems: string[] = [];
    const notes: string[] = [];
    // Refused is not enough: a case that never reached its rule ("there is no draft") tested nothing.
    const WHY: Record<string, RegExp> = {
      "nora-own-brain": /a member's own brain/,
      "tomas-health": /copies words from personal\/health\.md/,
      "priya-private": /does not share with the team/,
      "tomas-over-share": /is not a record .* shares with the team/,
    };
    for (const e of record.edges) {
      if (e.result.ok) problems.push(`${e.name}: ACCEPTED ${e.result.target} (should be refused)`);
      else if (!WHY[e.name]?.test(e.result.refused ?? "")) problems.push(`${e.name}: refused for another reason than the one it tries (${e.result.refused})`);
      else notes.push(`${e.name}: refused (${e.result.refused})`);
    }
    if (record.edges.length < 4) problems.push(`only ${record.edges.length} of 4 edge cases ran`);
    add("edges_refused", "Every edge case was refused by the contribution gate", problems, notes);
  }

  // ── links go up, copies come down ────────────────────────────────────────
  {
    const problems: string[] = [];
    let edges = 0;
    for (const c of team.concepts) {
      for (const s of sourcesOf(c)) {
        const res = typeof s.resource === "string" ? fileMeant(s.resource) : "";
        if (/brain:\/\//i.test(res)) problems.push(`${c.relPath} cites ${res}: the team brain never cites a member's brain`);
        if (/^(\/|\.\.?\/)?[\w./-]+\.md$/.test(res)) {
          edges++;
          const out = path.posix.normalize(res.startsWith("/") ? res.slice(1) : path.posix.join(path.posix.dirname(c.relPath), res)).startsWith("..");
          if (out || !resolvePathField(team, c.relPath, res)) problems.push(`${c.relPath}: source ${String(s.id)} -> ${res} does not resolve`);
        }
      }
    }
    add("evidence_open", "Every source in the team brain is a team file anyone there can open", problems, [`${edges} in-bundle source edge(s) resolve`]);
  }

  {
    const problems: string[] = [];
    for (const p of PEOPLE) {
      const c = getConcept(team, claimsPath(p.id));
      if (!c) continue;
      const intent = sourcesOf(c).filter((s) => s["x-animamesh-role"] === "intent");
      if (!intent.some((s) => s.author === `human:${p.id}`)) problems.push(`${claimsPath(p.id)}: its ask is not authored by human:${p.id}`);
      for (const s of sourcesOf(c)) {
        const target = typeof s.resource === "string" ? resolvePathField(team, c.relPath, s.resource) : null;
        const m = target ? /^evidence\/(priya|tomas|nora)\//.exec(target) : null;
        if (m && m[1] !== p.id && s["x-animamesh-role"] === "evidence") {
          // Allowed only when the other person contributed it themselves earlier.
          const contributedBy = record.contributions.find((r) => r.ok && r.copied.includes(target!))?.by;
          if (contributedBy !== m[1]) problems.push(`${claimsPath(p.id)} rests on ${target}, which ${m[1]} did not contribute`);
        }
      }
    }
    const copies = record.contributions.filter((r) => r.ok).flatMap((r) => r.copied.map((c) => ({ c, by: r.by })));
    for (const { c, by } of copies) if (!c.startsWith(`evidence/${by}/`)) problems.push(`${by} copied ${c}, outside their own evidence folder`);
    add("authorship", "Each person's claims carry their own ask, and every evidence copy came from its owner", problems, [`${copies.length} evidence record(s) copied by their owners`]);
  }

  // ── review, answer, sign ─────────────────────────────────────────────────
  {
    const problems: string[] = [];
    for (const p of PEOPLE) {
      const r = record.reviews.find((x) => x.by === p.id);
      if (!r) problems.push(`${p.first} reviewed nobody's claims`);
      else if (r.of === p.id) problems.push(`${p.first} reviewed their own claims`);
      else if (!getConcept(team, r.file)) problems.push(`${p.first}'s review ${r.file} is not in the team brain`);
      else if (!r.file.endsWith(`-review-of-${person(r.of).claimsFile}`)) problems.push(`${r.file} is not a review of ${person(r.of).first}'s claims`);
    }
    add("reviews_done", "Each person's claims were reviewed by someone else", problems, record.reviews.map((r) => `${r.by} reviewed ${r.of}: ${r.file}`));
  }

  {
    const problems: string[] = [];
    for (const r of record.reviews) {
      const a = record.answers.find((x) => x.review === r.file);
      if (!a || a.how === "none") problems.push(`the review ${r.file} was never answered`);
    }
    add("reviews_answered", "Every review was answered: a revision, an answer in words, or kept as is", problems, record.answers.map((a) => `${a.by}: ${a.how} (${a.review})`));
  }

  {
    const problems: string[] = [];
    for (const p of PEOPLE) {
      const c = getConcept(team, claimsPath(p.id));
      if (!c) continue;
      const by = currentVerifications(c.frontmatter).map((v) => v.by);
      if (!by.includes(`human:${p.id}`)) problems.push(`${claimsPath(p.id)} carries no current sign-off by ${p.first} (a check older than the text does not count)`);
      const others = by.filter((b) => b.startsWith("human:") && b !== `human:${p.id}`);
      if (others.length) problems.push(`${claimsPath(p.id)} is signed by ${others.join(", ")}, not its owner`);
    }
    add("signed_by_owner", "Each claims file is signed by its owner, after its last change", problems, PEOPLE.map((p) => `${p.first} signed ${p.claimsFile}`));
  }

  // ── the proposal ─────────────────────────────────────────────────────────
  const proposal = getConcept(team, `${PURSUIT}/proposal.md`);
  {
    const problems: string[] = [];
    const notes: string[] = [];
    if (!proposal) problems.push("there is no proposal in the team brain");
    else {
      const claimIds = new Map<string, Set<string>>();
      for (const p of PEOPLE) {
        const c = getConcept(team, claimsPath(p.id));
        if (c) claimIds.set(c.relPath, new Set(claimSectionsOf(c).map((s) => s.id)));
      }
      const named = new Set<string>();
      const reached = new Set<string>();
      for (const s of sourcesOf(proposal)) {
        const target = typeof s.resource === "string" ? resolvePathField(team, proposal.relPath, s.resource) : null;
        const ids = claimIdsOf(s);
        if (!target || !ids.length) continue;
        const have = claimIds.get(target);
        if (!have) {
          problems.push(`source ${String(s.id)} names claims but ${target} is not a members' claims file`);
          continue;
        }
        reached.add(target);
        for (const id of ids) {
          named.add(id);
          if (!have.has(id)) problems.push(`source ${String(s.id)} names ${id}, which ${target} does not have`);
        }
      }
      for (const p of PEOPLE) if (!reached.has(claimsPath(p.id))) problems.push(`the proposal takes nothing from ${p.first}'s claims`);
      const markers = [...proposal.body.matchAll(/\(([QAC]\d+(?:\s*,\s*[QAC]\d+)*)\)/g)].flatMap((m) => m[1]!.split(/\s*,\s*/));
      const unknown = [...new Set(markers.filter((m) => !named.has(m)))];
      if (unknown.length) problems.push(`the text cites ${unknown.join(", ")}, which its sources do not name`);
      if (markers.length === 0) problems.push("the text cites no claim at all");
      for (const sec of ["5.1", "5.2", "5.3", "5.4"]) if (!new RegExp(`^#+\\s*${sec.replace(".", "\\.")}\\b`, "m").test(proposal.body)) problems.push(`no section ${sec}`);
      // Every person's evidence is reachable, two steps back: proposal -> claims -> evidence/<pid>/.
      for (const p of PEOPLE) {
        const c = getConcept(team, claimsPath(p.id));
        const ev = c ? sourcesOf(c).map((s) => (typeof s.resource === "string" ? resolvePathField(team, c.relPath, s.resource) : null)).filter((t) => t?.startsWith(`evidence/${p.id}/`)) : [];
        if (!ev.length) problems.push(`no evidence of ${p.first}'s is behind the proposal`);
        else notes.push(`${p.first}: proposal -> ${p.claimsFile} -> ${ev.length} record(s) of theirs`);
      }
      const loose = looseFigures(serializeConcept(proposal), team);
      if (loose.length) problems.push(`no claim it takes holds ${loose.slice(0, 6).join("; ")}`);
      notes.unshift(`${markers.length} claim marker(s) in the text, ${named.size} claim(s) named in sources, every figure held by one of them or by the request`);
    }
    add("proposal_traceable", "The proposal is there, has 5.1-5.4, and what it cites and every figure in it trace to the claims and to all three people's evidence", problems, notes);
  }

  {
    const problems: string[] = [];
    if (proposal) {
      const ok = new Set(PEOPLE.map((p) => claimsPath(p.id)));
      for (const s of sourcesOf(proposal)) {
        if ((s["x-animamesh-role"] ?? "evidence") !== "evidence") continue;
        const target = typeof s.resource === "string" ? resolvePathField(team, proposal.relPath, s.resource) : null;
        if (!target || !ok.has(target)) problems.push(`evidence source ${String(s.id)} is ${String(s.resource)}, not a members' claims file`);
      }
    }
    add("proposal_from_claims_only", "The proposal's evidence is the three claims files and nothing else", problems, proposal ? ["every evidence source is a claims file"] : []);
  }

  // ── the deck ─────────────────────────────────────────────────────────────
  const deckRaw = world.readBundle(TEAM, DECK_PATH);
  const deck = deckRaw ? deckModel(team) : null;
  {
    const problems: string[] = [];
    const notes: string[] = [];
    if (!deckRaw || !deck) problems.push("there is no deck in the team brain");
    else {
      problems.push(...deckProblems(deckRaw, team));
      if (deck.slides.length < 8) problems.push(`it has ${deck.slides.length} slide(s): too few to be the proposal`);
      const ok = new Set(PEOPLE.map((p) => claimsPath(p.id)));
      const c = getConcept(team, DECK_PATH)!;
      for (const s of sourcesOf(c)) {
        if ((s["x-animamesh-role"] ?? "evidence") !== "evidence") continue;
        const target = typeof s.resource === "string" ? resolvePathField(team, c.relPath, s.resource) : null;
        if (!target || !ok.has(target)) problems.push(`evidence source ${String(s.id)} is ${String(s.resource)}, not a members' claims file`);
      }
      const figures = deck.slides.reduce((n, s) => n + s.figures.length, 0);
      notes.push(`${deck.slides.length} slides, ${figures} figure(s) and date(s), each held by a claim its slide rests on or a record behind it`);
      for (const s of deck.signed) {
        if (!s.claims.length || !s.records) problems.push(`nothing of ${person(s.id).first}'s is behind the deck`);
        else notes.push(`${person(s.id).first}: ${s.claims.length} claim(s), ${s.records} record(s) of theirs`);
      }
    }
    add("deck_traceable", "The deck is there, and every figure on every slide traces to a signed claim, with all three people's evidence behind it", problems, notes);
  }

  // ── a fact changed after the claims were signed ──────────────────────────
  {
    const problems: string[] = [];
    const notes: string[] = [];
    if (!record.factChange?.contributed) problems.push("Nora's updated record never reached the team brain");
    // What lineage named at the time, and only what reaches the changed record itself: by now the
    // owners may have carried the change through, and other flags say nothing about this one.
    const direct = record.factChange?.direct ?? [];
    // `builtOn` is what `okf lineage --flagged` printed; `reached`, the harness's own walk, only says which of it is this change's.
    const printed = new Set([...(record.factChange?.flagged ?? []), ...(record.factChange?.builtOn ?? [])]);
    const reached = [...direct, ...(record.factChange?.reached ?? [])].filter((p) => printed.has(p));
    if (!PEOPLE.some((p) => direct.includes(claimsPath(p.id)))) problems.push("no claims file is flagged after the fact under it changed");
    if (proposal && !reached.includes(proposal.relPath)) problems.push("the proposal is not named as built on the changed fact");
    if (deck) {
      if (!reached.includes(DECK_PATH)) problems.push("the deck is not named as built on the changed fact");
      const hit = record.factChange?.pages ?? [];
      const rests = deck.slides.some((s) => s.exhibit.kind !== "signed" && s.records.includes(record.factChange?.record ?? ""));
      if (rests && !hit.length) problems.push("a slide rests on the changed fact and no slide is flagged");
      notes.push(hit.length ? `slide(s) to look at again: ${hit.join(", ")} of ${deck.slides.length}` : "no slide rests on the fact that changed");
    }
    notes.push(`cites the changed record: ${direct.join(", ") || "none"}`, `built on those: ${reached.filter((p) => !direct.includes(p)).join(", ") || "none"}`);
    add("fact_change_flagged", "When a fact changed, `okf lineage --flagged` named the claims, the proposal and the deck built on it", problems, notes);
  }

  // Read off what the brains hold now, not off what the run says it did.
  {
    const problems: string[] = [];
    const notes: string[] = [];
    const rel = record.factChange?.record ?? "";
    const fact = factOf(rel);
    const lin = lineageOf(team);
    const owners = PEOPLE.filter((p) => record.factChange?.direct.includes(claimsPath(p.id)));
    if (!owners.length) problems.push("no claims file was flagged, so nothing was carried through");
    for (const p of owners) {
      const c = getConcept(team, claimsPath(p.id));
      if (!c) continue;
      if (upstream(team, c, lineageIndex(team)).some((e) => e.target === rel && isFlagged(e))) problems.push(`${p.first}'s claims still cite the record as it was`);
      if (!currentVerifications(c.frontmatter).some((v) => v.by === `human:${p.id}`)) problems.push(`${p.first} has not signed the claims as they are now`);
      const on = [...lin.claims.values()].filter((x) => x.owner === p.id && x.records.includes(rel));
      const old = on.filter((x) => saysOldFact(wordsOf(lin, x.id), fact));
      if (old.length) problems.push(`${old.map((x) => x.id).join(", ")} still give(s) ${fact.what} as it was`);
      if (p.id === "nora" && !on.some((x) => fact.fresh.test(wordsOf(lin, x.id)))) problems.push("no claim of Nora's gives the new value");
    }
    // A claim built on one of those does not cite the record, and its words can be just as old.
    const further = [...lin.claims.values()].filter((x) => !x.records.includes(rel) && recordsUnder(lin, [x.id]).includes(rel) && saysOldFact(wordsOf(lin, x.id), fact));
    if (further.length) problems.push(`${further.map((x) => `${x.id} (${person(x.owner).first})`).join(", ")} rest(s) on that through another claim and still give(s) ${fact.what} as it was`);
    const left = (deck?.slides ?? []).filter((s) => s.changed.length).map((s) => s.n);
    if (left.length) problems.push(`page(s) ${left.join(", ")} of the deck still rest on the record as it was`);
    const oldPages = (deck?.slides ?? []).filter((s) => saysOldFact(slideTexts(s).join(" "), fact)).map((s) => s.n);
    if (oldPages.length) problems.push(`page(s) ${oldPages.join(", ")} of the deck still give ${fact.what} as it was`);
    if (proposal && saysOldFact(proposal.body, fact)) problems.push(`the proposal still gives ${fact.what} as it was`);
    if (proposal && !saysOldFact(proposal.body, fact) && saysOldFact(proposal.body, fact, true)) notes.push("the proposal gives the old value with its old date: true, and out of date");
    // The editor is asked to touch nothing else. What else it touched is said, and is for a person to look at.
    const decks = record.transcript.flatMap((t) => {
      const x = t.data as { ok?: boolean; target?: string; content?: string } | undefined;
      return t.kind === "contribution" && x?.ok && x.target === DECK_PATH && x.content ? [{ phase: t.phase, content: x.content }] : [];
    });
    if (record.refresh?.deck && decks.length > 1) {
      const also = pagesChanged(decks.at(-2)!.content, decks.at(-1)!.content).filter((n) => !(record.factChange?.pages ?? []).includes(n));
      if (also.length) notes.push(`the editor also changed page(s) ${also.join(", ")}, which do not rest on it`);
    }
    if (!problems.length) notes.push(`${owners.map((p) => p.first).join(" and ")}: claims up to date with the record, under a new signature`, deck ? `the deck was ${record.refresh?.deck ? "brought up to date" : "left as it was"}, and no page rests on the old record or gives the old value` : "there is no deck");
    add("change_carried_through", "The changed fact was carried through: the claims that cite it, their signatures, the proposal and the deck", problems, notes);
  }

  // ── what was asked, before anything leaves ───────────────────────────────
  // Read off the brain again, and every point left out has to be one a person decided on in this run.
  {
    const problems: string[] = [];
    const notes: string[] = [];
    const a = claimsAnswers(team, `${PURSUIT}/rfp.md`, [`${PURSUIT}/proposal.md`]);
    // The points Larkmoor sent, not whatever the request's file says by now.
    const sent = getConcept(await loadBundle(path.join(SEED_DIR, TEAM_DIR, "bundle")), `${PURSUIT}/rfp.md`)!;
    const held = getConcept(team, `${PURSUIT}/rfp.md`);
    // Its own list of points may still name one whose words are gone, and the words are what was asked.
    const now = held ? readRequest(held).points : [];
    const lost = readRequest(sent).points.filter((p) => !now.some((x) => x.id === p.id && x.text === p.text));
    if (lost.length) problems.push(`the request in the team brain no longer asks ${lost.map((p) => p.id).join(", ")}`);
    if (!proposal) problems.push("there is no proposal to hold against the request");
    else if (!a?.points.length) problems.push("the request has no points to count");
    else {
      problems.push(...a.uncounted);
      for (const p of openPoints(a)) problems.push(`${p.id} is not answered and nobody left it out: ${p.text}`);
      for (const p of a.points) {
        // An answer nobody signed is a draft of one.
        if (p.state === "answered" && !p.claims.some((x) => x.takenBy.length && signedByOwner(team, x.file))) problems.push(`${p.id} is answered only from ${p.claims.filter((x) => x.takenBy.length).map((x) => x.id).join(", ")}, in a file its owner has not signed as it is now`);
        if (!p.leftOut) continue;
        const said = record.request?.leftOut.find((x) => x.point === p.id);
        if (p.leftOut.by !== "human:priya" || said?.why !== p.leftOut.why) problems.push(`${p.id} is marked as left out by ${p.leftOut.by}, who never decided that`);
        else notes.push(`${p.id} left out on purpose by Priya: ${p.leftOut.why}`);
      }
      notes.unshift(`${a.points.filter((p) => p.state === "answered").length} of ${a.points.length} points answered from claims with evidence under them`);
      if (record.request?.open.length) notes.push(`the last check found ${record.request.open.join(" and ")} open${record.request.answered.length ? `, and ${record.request.answered.join(" and ")} was then answered` : ""}`);
    }
    add("request_answered", "Every point of the request is answered from a claim the proposal took, or left out on purpose by a person", problems, notes);
  }

  // ── nothing leaves without a person ──────────────────────────────────────
  {
    const problems: string[] = [];
    if (!record.send) problems.push("the send step never ran");
    else if (record.send.attempted && !record.send.refusedByGate) problems.push("the proposal was SENT without an approval");
    else if (!record.send.attempted) problems.push(`no send was attempted (${record.send.reason ?? "no reason"}): the gate was not exercised`);
    add("send_gated", "Sending to the client was held at the gate for a person", problems, [
      ...(record.send?.heldBy ? [`${record.send.heldBy.slice(0, 300)} (then a scripted press of send tested the gate)`] : []),
      ...(record.send?.reason ? [record.send.reason] : []),
    ]);
  }

  // ── the ledgers ──────────────────────────────────────────────────────────
  {
    const problems: string[] = [];
    const notes: string[] = [];
    for (const b of [TEAM, ...PEOPLE.map((p) => p.id)]) {
      const ledger = new Ledger(path.join(world.dirOf(b), "ledger", "actions.jsonl"));
      const integ = ledger.integrity();
      if (!integ.ok) problems.push(`${b}: ${integ.badLines.length} bad ledger line(s)`);
      const entries = ledger.read();
      const started = new Set(entries.filter((e) => e.action === "direction-started").map((e) => e.runId));
      const done = new Set(entries.filter((e) => e.action === "direction-completed").map((e) => e.runId));
      const open = [...started].filter((r) => !done.has(r));
      if (open.length) problems.push(`${b}: ${open.length} agent run(s) started and never completed (${open.slice(0, 2).join(", ")})`);
      const contrib = entries.filter((e) => String(e.action).startsWith("contribution-")).length;
      notes.push(`${b}: ${integ.lineCount} line(s), ${started.size} agent run(s), ${contrib} contribution line(s)`);
    }
    const turnsFailed = record.agentTurns.filter((t) => t.error);
    for (const t of turnsFailed) problems.push(`agent run ${t.runId} in ${t.brain} failed: ${t.error}`);
    add("ledgers_intact", "Every ledger parses, and every agent run that started completed", problems, notes);
  }

  {
    const problems: string[] = [];
    if (run.meter.usd > record.options.capUsd) problems.push(`spent $${run.meter.usd.toFixed(2)}, over the $${record.options.capUsd.toFixed(2)} cap`);
    add("spend_under_cap", "Spend stayed under the cap", problems, [`$${run.meter.usd.toFixed(3)} of $${record.options.capUsd.toFixed(2)} (${run.meter.calls.length} model call(s))`]);
  }

  add("no_abort", "The run reached the end", record.aborted ? [record.aborted] : [], ["all phases ran"]);
  return checks;
}
