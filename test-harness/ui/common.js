// Shared by both tabs: loading a run, playing its events (live, replay or
// at once), and the state the events build. No framework, no build step.

export const COLORS = { priya: "#8b6cff", tomas: "#22a7f0", nora: "#f5a524", editor: "#19c39c" };

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export async function getJson(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

/** Claim sections in a claims file: `## C1. The claim`. */
export function claimsIn(content) {
  const out = [];
  for (const m of String(content ?? "").matchAll(/^#{2,4}\s+([A-Z]\d+)\.\s+(.+)$/gm)) out.push({ id: m[1], text: m[2].replace(/\[\^[^\]]+\]/g, "").trim() });
  return out;
}

/** Scripted asks carry a tag for the fixture provider; it is not part of what the person said. */
export const clean = (t) => String(t ?? "").replace(/\s*\[\[script:[^\]]+\]\]/g, "").trim();

export function fileName(p) {
  return String(p ?? "").split("/").pop();
}

// ── state ────────────────────────────────────────────────────────────────

export function initialState(meta) {
  const people = {};
  for (const p of meta.people) {
    people[p.id] = { ...p, busy: false, activity: "waiting", claims: [], refused: [], signed: false, reviewed: null, answered: null, contributed: 0 };
  }
  return {
    meta,
    phases: ["claims", "edges", "review", "answer", "sign", "assemble", "deck", "fact", "refresh", "request", "send"],
    phase: null,
    units: {},
    people,
    editor: { busy: false, activity: "waiting for the claims" },
    files: {},
    copies: 0,
    accepted: 0,
    refusedCount: 0,
    at: null,
    usd: 0,
    firstWall: null,
    lastWall: null,
    send: null,
    fact: null,
    final: null,
    start: null,
    aborted: null,
  };
}

const unit = (s, phase, key) => {
  (s.units[phase] ??= new Set()).add(key);
};

const EXPECTED = { claims: 3, edges: 4, review: 3, answer: 3, sign: 3, assemble: 2, deck: 2, fact: 1, refresh: 2, request: 2, send: 1 };

/** How far along the run is, 0 to 1: finished phases plus the share of the current one. */
export function progress(s) {
  if (s.final) return 1;
  const w = s.meta.weights;
  const phases = s.phases.filter((p) => w[p] !== undefined);
  const total = phases.reduce((a, p) => a + w[p], 0);
  let done = 0;
  for (const p of phases) {
    if (p === s.phase) {
      done += w[p] * Math.min(1, (s.units[p]?.size ?? 0) / EXPECTED[p]) * 0.95;
      break;
    }
    if (s.phase && phases.indexOf(p) < phases.indexOf(s.phase)) done += w[p];
  }
  return Math.max(0, Math.min(1, done / total));
}

/** Apply one event; returns a short description for the feed, or null. */
export function apply(s, e) {
  s.firstWall ??= e.wall;
  s.lastWall = e.wall;
  if (e.at) s.at = e.at;
  if (typeof e.usd === "number") s.usd = e.usd;
  const d = e.data ?? {};
  const p = s.people[e.who];
  const first = p?.first ?? e.who;

  if (e.kind === "phase") {
    if (e.text === "start") {
      s.start = d;
      if (Array.isArray(d.phases)) s.phases = d.phases;
      return null;
    }
    s.phase = e.text;
    for (const q of Object.values(s.people)) {
      q.busy = false;
      q.activity = "";
    }
    s.editor.busy = false;
    return { kind: "phase", text: s.meta.labels[e.text] ?? e.text, who: "harness" };
  }

  if (e.kind === "event" && d.working) {
    if (d.brain === "fernhill-pursuits") {
      s.editor.busy = true;
      s.editor.activity = `writing for ${first}`;
    } else if (p) {
      p.busy = true;
      p.activity = `${p.agent} is drafting`;
    }
    return null;
  }

  if (e.kind === "decision" && p) {
    const said = clean(d.text);
    const words = said ? `“${said.length > 160 ? said.slice(0, 157) + "..." : said}”` : "";
    // The proposal and the deck are the team's: Priya asks the team brain's editor for those, and not her own agent.
    // A run says which (`asks`); one recorded before it did is read by its phase.
    const toEditor = d.asks ? d.asks === "editor" : ["assemble", "deck", "request"].includes(e.phase) || (e.phase === "refresh" && e.who === "priya");
    const asked = toEditor ? "the editor" : p.agent;
    if (e.phase === "answer") unit(s, "answer", e.who);
    if (e.phase === "fact") unit(s, "fact", "decided");
    switch (d.action) {
      case "ask_agent":
        p.lastAsk = { to: asked.replace("the ", ""), text: said };
        p.lastReply = null;
        p.activity = `asked ${asked}`;
        return { kind: "ask", who: e.who, text: `${first} asks ${asked}: ${words}` };
      case "contribute":
        return null;
      case "answer_in_words":
        p.answered = "in words";
        return { kind: "answer", who: e.who, text: `${first} answers the review in words: ${words}` };
      case "revise":
        p.answered = "revised";
        return { kind: "ask", who: e.who, text: `${first} will revise: ${words}` };
      case "claim":
        return { kind: "ask", who: e.who, text: `${first} has no claim for this and will make one: ${words}` };
      case "as_is":
        p.answered = "kept as is";
        return { kind: "answer", who: e.who, text: `${first} keeps the file as it is.` };
      case "pass":
        p.activity = "passed";
        return { kind: "pass", who: e.who, text: `${first} lets it go${d.why ? `: ${d.why}` : "."}` };
      case "refuse":
        return { kind: "refused", who: e.who, text: `${first} will not sign: ${words}` };
      default:
        return null;
    }
  }

  if (e.kind === "agent") {
    const byEditor = d.brain === "fernhill-pursuits";
    const who = d.by ?? e.who;
    const q = s.people[who];
    if (byEditor) {
      s.editor.busy = false;
      s.editor.activity = (d.drafts ?? []).length ? `drafted ${fileName(d.drafts[0])}` : "replied";
      unit(s, e.phase, "drafted");
    } else if (q) {
      q.busy = false;
      const reply = clean(String(e.text).split("\n\n").slice(1).join(" ")).replace(/\s+/g, " ");
      q.lastReply = reply ? (reply.length > 220 ? reply.slice(0, 217) + "..." : reply) : null;
      q.activity = (d.drafts ?? []).length ? `${q.agent} drafted ${(d.drafts ?? []).map(fileName).join(", ")}` : `${q.agent} replied`;
    }
    if (d.ok === false) return { kind: "refused", who: byEditor ? "editor" : who, text: `${byEditor ? "The editor" : q?.agent ?? who} failed: ${e.text.slice(0, 160)}` };
    // A person's agent drafts for the team under team/; the editor is in the team brain, so every draft of its is one.
    const drafts = (d.drafts ?? []).filter((x) => byEditor || x.startsWith("team/")).map(fileName);
    return { kind: "agent", who: byEditor ? "editor" : who, text: `${byEditor ? "The editor" : q?.agent ?? who} ${drafts.length ? `drafted ${drafts.join(", ")}` : "replied, no draft for the team"}` };
  }

  if (e.kind === "contribution" && p) {
    if (!d.ok) {
      s.refusedCount++;
      if (e.phase === "edges") unit(s, "edges", d.kind);
      // A refusal for privacy is shown without its reason: the reason names what is private.
      const reason = d.privateReason ? "it rests on or copies something they keep private" : d.refused;
      const what = d.kind === "record" ? "over-share" : String(d.kind).replace(/^edge:/, "");
      p.refused.push({ what, reason });
      return { kind: "refused", who: e.who, text: `Refused: ${first}'s ${what}${d.target ? ` (${fileName(d.target)})` : ""}. ${reason}` };
    }
    s.accepted++;
    s.copies += (d.copied ?? []).length;
    if (d.target && d.content) s.files[d.target] = d.content;
    const file = fileName(d.target);
    if (d.kind === "sign") {
      p.signed = true;
      p.signedAt = s.at;
      unit(s, "sign", e.who);
      for (const c of p.claims) c.status = "signed";
      return { kind: "sign", who: e.who, text: `${first} signed ${file}` };
    }
    if (file === p.claimsFile) {
      const before = new Set(p.claims.map((c) => c.id));
      const prev = new Map(p.claims.map((c) => [c.id, c.text]));
      p.claims = claimsIn(d.content).map((c) => ({ ...c, status: before.has(c.id) ? (prev.get(c.id) === c.text ? "in" : "revised") : "new" }));
      unit(s, e.phase, e.who);
      // New words, and the yes was to the old ones.
      p.signed = false;
      p.flagged = false;
      p.contributed++;
      return {
        kind: "contribute",
        who: e.who,
        text: `${first} contributed ${file}: ${p.claims.length} claims${d.copied?.length ? `, with ${d.copied.length} evidence record(s)` : ""}`,
        chips: p.claims.map((c) => c.id),
      };
    }
    if (/answer-from-/.test(file)) {
      unit(s, "answer", e.who);
      return { kind: "answer", who: e.who, text: `${first}'s answer is in the team brain` };
    }
    if (/review-of-/.test(file)) {
      const of = Object.values(s.people).find((q) => file.includes(q.claimsFile));
      p.reviewed = of?.id ?? null;
      unit(s, "review", e.who);
      return { kind: "review", who: e.who, text: `${first}'s agent reviewed ${of ? `${of.first}'s claims` : file}` };
    }
    if (e.phase === "request" && d.kind === "left-out") {
      unit(s, "request", "left-out");
      return { kind: "sign", who: e.who, text: `${first} left a point of the request out on purpose, under her own name` };
    }
    if (file === "proposal.md") {
      s.editor.activity = "proposal in the team brain";
      unit(s, e.phase, "in");
      return { kind: "proposal", who: e.who, text: e.phase === "request" ? `${first} put the proposal back in, with what the request still asked for` : `${first} put the proposal in the team brain` };
    }
    if (file === "deck.md") {
      s.editor.activity = "deck in the team brain";
      unit(s, e.phase, "in");
      return { kind: "proposal", who: e.who, text: e.phase === "refresh" ? `${first} put the updated deck in the team brain` : `${first} put the deck in the team brain` };
    }
    if (e.phase === "fact") {
      s.fact = { ...s.fact, contributed: true };
      return { kind: "fact", who: e.who, text: `${first} contributed the updated record: lineage now flags what rests on it` };
    }
    return { kind: "contribute", who: e.who, text: `${first} contributed ${file}` };
  }

  if (e.kind === "event" && d.lineage) {
    // A run recorded before `owners` was kept always changed a record under Nora's claims.
    const owners = (d.owners ?? ["nora"]).map((id) => s.people[id]);
    for (const q of owners) q.flagged = true;
    const names = owners.map((q) => `${q.first}'s claims`).join(" and ");
    return { kind: "fact", who: "harness", text: !names ? "Lineage names no claim: nothing rests on it" : d.pages?.length ? `Lineage names page(s) ${d.pages.join(" and ")} of the deck, and ${names}` : `Lineage names ${names}` };
  }

  if (e.kind === "event" && d.request) {
    unit(s, "request", "held");
    return { kind: d.points.some((p) => p.state !== "answered" && p.state !== "left-out") ? "refused" : "final", who: "harness", text: `Held against the request: ${d.summary}` };
  }

  if (e.kind === "event" && e.phase === "fact") {
    s.fact = { changed: true, what: d.what ?? "Larkmoor's open requests", was: d.was ?? "23", now: d.now ?? "27" };
    return { kind: "fact", who: "nora", text: `A fact changed: ${s.fact.what}, from ${s.fact.was} to ${s.fact.now}` };
  }

  if (e.kind === "gate") {
    s.send = { held: /held/.test(e.text) };
    unit(s, "send", "gate");
    return { kind: s.send.held ? "gate" : "refused", who: "priya", text: s.send.held ? "Priya tried to send. Held at the gate: sending to a client needs an approval" : "SENT without an approval" };
  }

  if (e.kind === "event" && d.final) {
    s.final = d;
    return { kind: d.passed ? "final" : "refused", who: "harness", text: d.passed ? `All ${d.checks.length} checks pass` : `${d.checks.filter((c) => !c.ok).length} check(s) failed` };
  }

  if (e.kind === "event" && /^ABORTED/.test(e.text)) {
    s.aborted = e.text;
    return { kind: "refused", who: "harness", text: e.text };
  }
  return null;
}

// ── playing a run ─────────────────────────────────────────────────────────

/** How long each kind of event holds the screen in a replay, at 1x. */
const BEATS = { phase: 1800, situation: 150, decision: 900, event: 900, agent: 1000, contribution: 1300, gate: 1800 };

export function schedule(events, mode) {
  const out = [];
  let t = 0;
  const w0 = events[0]?.wall ?? 0;
  for (const e of events) {
    if (mode === "real") t = e.wall - w0;
    out.push(t);
    if (mode !== "real") t += e.data?.working ? 1400 : e.data?.final ? 600 : (BEATS[e.kind] ?? 500);
  }
  return out;
}

/**
 * Pick the run, then feed its events to `onEvent(e, animate)`.
 * ?run=<name>            a run (default: the newest)
 * ?replay=<t0>&speed=<n> replay from t0 (epoch ms) at n times the beat; two
 *                        tabs with the same t0 stay in step
 * ?pace=real             replay on the run's own clock (for real-model runs)
 */
export async function play({ onMeta, onEvent, onStatus }) {
  const params = new URLSearchParams(location.search);
  const meta = await getJson("/api/meta");
  const runs = await getJson("/api/runs");
  const name = params.get("run") ?? runs[0]?.name;
  onMeta(meta, runs, name);
  if (!name) return onStatus({ mode: "none" });
  const run = runs.find((r) => r.name === name);
  const t0 = Number(params.get("replay") ?? 0);
  const speed = Number(params.get("speed") ?? 1) || 1;

  if (t0 || params.get("from") || params.get("minutes")) {
    const { events } = await getJson(`/api/events?run=${encodeURIComponent(name)}`);
    const at = schedule(events, params.get("pace") === "real" ? "real" : "beats");
    const total = at[at.length - 1] ?? 0;
    const minutes = Number(params.get("minutes") ?? 0);
    const key = `mesh-clock:${name}`;
    const phaseAt = events.map((e, i) => (e.kind === "phase" && e.text !== "start" ? at[i] : null)).filter((x) => x !== null);
    // The replay clock lives in localStorage, so both tabs (and their keys) share it.
    const read = () => JSON.parse(localStorage.getItem(key) ?? "null");
    const write = (c) => localStorage.setItem(key, JSON.stringify(c));
    if (t0 && read()?.seed !== t0) {
      const sp = minutes ? total / (minutes * 60_000) : speed;
      const from = params.get("from");
      const fromAt = from ? at[events.findIndex((e) => e.kind === "phase" && e.text === from)] ?? 0 : 0;
      write({ seed: t0, t0: t0 - fromAt / sp, speed: sp, pausedAt: null });
    }
    let i = 0;
    let applied = -1;
    const clockNow = (c) => (c.pausedAt ?? Date.now()) - c.t0;
    const jump = (dir) => {
      const c = read();
      const el = clockNow(c) * c.speed;
      const target = dir > 0 ? phaseAt.find((t) => t > el + 50) : [...phaseAt].reverse().find((t) => t < el - 1500);
      if (target === undefined) return;
      c.t0 = (c.pausedAt ?? Date.now()) - target / c.speed;
      write(c);
    };
    window.addEventListener("keydown", (ev) => {
      if (ev.target instanceof HTMLSelectElement) return;
      const c = read();
      if (!c) return;
      if (ev.key === " ") {
        ev.preventDefault();
        if (c.pausedAt) {
          c.t0 += Date.now() - c.pausedAt;
          c.pausedAt = null;
        } else c.pausedAt = Date.now();
        write(c);
      } else if (ev.key === "ArrowRight") jump(1);
      else if (ev.key === "ArrowLeft") jump(-1);
    });
    const tick = () => {
      const c = read();
      if (!c) return setTimeout(tick, 200);
      const elapsed = clockNow(c);
      const scaled = elapsed * c.speed;
      if (applied >= 0 && scaled < at[applied] - 1) return location.reload();
      while (i < events.length && at[i] <= scaled) {
        onEvent(events[i], at[i] > scaled - 1500 * c.speed);
        applied = i++;
      }
      onStatus({ mode: "replay", run, speed: minutes ? `${minutes} min` : `${Number(c.speed.toFixed(2))}x`, paused: !!c.pausedAt, elapsed, total: total / c.speed, done: i >= events.length });
      setTimeout(tick, 80);
    };
    tick();
    return;
  }

  let since = 0;
  let live = !run?.finished;
  const poll = async () => {
    const r = await getJson(`/api/events?run=${encodeURIComponent(name)}&since=${since}`);
    for (const e of r.events) {
      onEvent(e, live);
      since = e.seq + 1;
    }
    onStatus({ mode: r.finished ? "finished" : "live", run });
    if (!r.finished) {
      live = true;
      setTimeout(poll, 600);
    }
  };
  await poll();
}

export function replayUrl(page, run, speed, t0 = Date.now() + 400) {
  const q = new URLSearchParams({ run, replay: String(t0) });
  if (String(speed).startsWith("fit")) q.set("minutes", String(speed).slice(3));
  else q.set("speed", String(speed));
  return `${page}?${q}`;
}

export function fmtDuration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
}

export function simDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
}
