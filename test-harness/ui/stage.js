// The demo on one screen: a finished run told as a story, then the deck it
// made. Three columns are the lineage itself: each person's records, the
// claims in the team brain, the pages the client sees.
//
// A beat is on the screen only when the run has the events behind it, and
// every count, claim, name and refusal in it is read from the run. What is
// written here is the narration around them, and a line that leans on this
// pursuit's own facts is used only when the run holds those facts.
//
//   Space         play or pause        1 2 4     the speed (2 is the default)
//   Left, Right   one beat or page     D         straight to the deck
//   L, or a click on a figure          where that number comes from
//   ?play=1 starts by itself; ?beat=6 starts there; ?hint=0 hides the keys

import { apply, esc, getJson, initialState } from "./common.js";
import { curve, fit, restOf } from "./canvas.js";
import { renderSlide } from "./slides.js";
import { WHO, mainFigure, renderTrace, under } from "./trace.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const runs = await getJson("/api/runs");
const NAME = { priya: "Priya", tomas: "Tomas", nora: "Nora" };
const ORDER = ["nora", "tomas", "priya"]; // the order they bring their claims in
const Y = { nora: 144, tomas: 382, priya: 620 };
const LOCK = `<svg viewBox="0 0 26 30" fill="none"><rect x="2" y="12" width="22" height="16" rx="4" fill="currentColor"/><path d="M7 12V8a6 6 0 0 1 12 0v4" stroke="currentColor" stroke-width="3.4"/></svg>`;

let run = params.get("run");
let model = null;
// With no run named, the newest that passed every check, so a failed one is never what a room sees by accident.
for (const r of run ? [{ name: run }] : [...runs.filter((x) => x.finished && x.passed), ...runs.filter((x) => x.finished)]) {
  model = await getJson(`/api/deck?run=${encodeURIComponent(r.name)}`).catch(() => null);
  if (model) {
    run = r.name;
    break;
  }
}
if (!model) {
  $("hint").textContent = "No finished run with a deck yet: pnpm mesh-harness run";
  throw new Error("no run with a deck");
}
const [meta, { events }, brains] = await Promise.all([getJson("/api/meta"), getJson(`/api/events?run=${encodeURIComponent(run)}`), getJson(`/api/brains?run=${encodeURIComponent(run)}`)]);
const mode = events[0]?.data?.mode === "ai" ? "Real models, recorded" : "Scripted people and agents, real engine";
const claimBy = new Map(model.claims.map((c) => [c.id, c]));

// ── what the run holds ─────────────────────────────────────────────────────

const lastAt = (pred) => events.reduce((at, e, i) => (pred(e) ? i : at), -1);
const firstAt = (pred) => events.findIndex(pred);
const accepted = (phase) => (e) => e.kind === "contribution" && e.phase === phase && e.data?.ok;
const stateAt = (i) => {
  const s = initialState(meta);
  for (const e of events.slice(0, i + 1)) apply(s, e);
  return s;
};
const ownerOf = (rec) => model.records.find((r) => r.id === rec)?.owner;
/** The people other than its owner whose records a claim's own evidence cites. */
const lenders = (c) => [...new Set(c.records.map(ownerOf))].filter((o) => NAME[o] && o !== c.owner);
const early = stateAt(lastAt(accepted("claims")));
const idsEarly = new Set(Object.values(early.people).flatMap((p) => p.claims.map((c) => c.id)));
// A claim that stands on its owner's own record and on someone else's: the one neither could have made.
const both = (c) => lenders(c).length && c.records.some((r) => !r.startsWith("words:") && ownerOf(r) === c.owner);
const shared = model.claims.find((c) => idsEarly.has(c.id) && both(c)) ?? model.claims.find((c) => idsEarly.has(c.id) && lenders(c).length);
/** Whose claims each person's agent reviews. */
const REVIEWS = { nora: "tomas", tomas: "priya", priya: "nora" };
const found = model.claims.find((c) => !idsEarly.has(c.id) && lenders(c).some((o) => REVIEWS[o] === c.owner));
const finder = found && lenders(found).find((o) => REVIEWS[o] === found.owner);
/** The race the review found, when this run's claims hold both of its times. */
const race = found && /13\.3 weeks/.test(`${found.text} ${found.evidence}`) && model.claims.some((c) => /\b(?:12|twelve) weeks\b/i.test(`${c.text} ${c.evidence}`));
const deckIn = lastAt((e) => accepted("deck")(e) && /deck\.md$/.test(e.data.target ?? ""));
// Runs made before the change was carried through still have it on their pages.
if (!model.change?.pages.length && model.slides.some((s) => s.changed.length)) model.change = { pages: model.slides.filter((s) => s.changed.length).map((s) => s.n), redone: [], record: model.slides.find((s) => s.changed.length).changed[0], was: "23", now: "27" };
const invented = firstAt((e) => e.kind === "contribution" && e.phase === "deck" && !e.data?.ok);
const refused = events.filter((e) => e.kind === "contribution" && e.phase === "edges" && !e.data?.ok);
const pricePage = model.slides.find((s) => s.exhibit.kind === "waterfall") ?? [...model.slides].sort((a, b) => b.owners.length - a.owners.length)[0];
const priceFig = pricePage && mainFigure(pricePage);
const figureCount = model.slides.reduce((n, s) => n + s.figures.length, 0);
const recordCount = model.records.filter((r) => NAME[r.owner] && !r.id.startsWith("words:")).length;
const priceChain = priceFig ? under(model, priceFig.claim) : [];
/** The records under the price, one from each person who has one there. */
const priceRecords = ["priya", "tomas", "nora"].map((o) => priceChain.flatMap((c) => c.records).map((id) => model.records.find((r) => r.id === id)).find((r) => r?.owner === o && !r.id.startsWith("words:"))).filter(Boolean);
const priceIs = (...files) => files.every((f) => priceChain.some((c) => c.records.includes(f)));
/** Who brought their claims up to date after the fact changed. */
const refreshed = [...new Set(events.filter((e) => accepted("refresh")(e) && /-claims\.md$/.test(e.data.target ?? "")).map((e) => e.who))].filter((o) => NAME[o]);
const heldIt = events.some((e) => e.phase === "send" && e.kind === "decision" && e.data?.action === "hold");
/** The part of a refusal to show: a figure nobody holds when there is one, else its first reason. */
const said = (why) => {
  const all = why.replace(/^the deck is not ready: /, "").split("; ");
  return all.find((x) => /^slide \d+ says /.test(x)) ?? all[0];
};
const listed = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const words = (n) => ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen"][n] ?? String(n);
const Cap = (s) => s[0].toUpperCase() + s.slice(1);

// ── the beats ──────────────────────────────────────────────────────────────

const M = ["Multiplayer", "var(--mint)"];
const L = ["Lineage", "var(--gold)"];
const G = ["Gate", "var(--red)"];
const src = (r) => `<div class="src" style="--c:${WHO[r.owner]}"><b>${NAME[r.owner] ? `${NAME[r.owner]}'s record` : r.owner === "client" ? "Larkmoor's request" : "The team brain"}</b>${esc(r.title)}</div>`;
const recordsOf = (c, n = 4) => {
  const all = c.records.filter((id) => !id.startsWith("words:")).map((id) => model.records.find((r) => r.id === id));
  const people = all.filter((r) => NAME[r.owner]);
  return (people.length ? people : all).sort((a, b) => ORDER.indexOf(b.owner) - ORDER.indexOf(a.owner)).slice(0, n);
};
const EDGE = {
  "nora-own-brain": ["Nora's agent rests a claim on her private notes", "The team may only rest on what all of them can open"],
  "tomas-health": ["Tomas's agent copies words from a private record", "Eight words in a row are enough to stop it"],
  "priya-private": ["Priya's agent rests a claim on her own pay", "She never shared it, so it cannot cross"],
  record: ["Tomas shares a private record by mistake", "The mark on the record still holds"],
};
const asked = [
  ["Understand our site", 20, ["nora"]],
  ["Experience, and a client to call", 20, ["priya"]],
  ["Approach and staffing", 25, ["tomas", "nora"]],
  ["Price", 35, ["priya", "tomas"]],
];

const scripted = events[0]?.data?.mode !== "ai";
const one = model.claims.find((c) => idsEarly.has(c.id) && c.owner === "nora" && c.records.length === 1 && c.text.length < 90) ?? model.claims.find((c) => idsEarly.has(c.id) && c.records.length === 1 && c.text.length < 90) ?? model.claims[0];
const clip = (t, n) => (t.length > n ? `${t.slice(0, t.lastIndexOf(" ", n))} ...` : t);
/** A claim as a heading: a long one is set smaller, so the panel holds it with what stands under it. */
const head = (t) => `<h2${t.length > 130 ? ' class="xl"' : t.length > 84 ? ' class="l"' : ""}>${esc(t)}</h2>`;
const signedAt = lastAt((e) => accepted("sign")(e) && events.indexOf(e) < deckIn);

const beats = [
  {
    at: 0, tag: null, hold: 9,
    now: "A client asks for a proposal. No one person can answer it.",
    why: "Priya sells, Tomas builds, Nora knows the client. Each holds evidence the other two have never seen.",
    panel: () => `<div class="kick">The request: rebuild our website. The people and companies are made up.</div><h2>What the client scores, and who holds the evidence</h2>${asked
      .map(([t, n, who]) => `<div class="ask"><span>${t}</span><span class="b" style="width:${(n / 35) * 100}%">${who.map((w) => `<span style="background:${WHO[w]}">${NAME[w]}</span>`).join("")}</span><em>${n}</em></div>`)
      .join("")}`,
  },
  {
    at: 0, tag: M, hold: 9, records: true,
    now: "Three people, three brains, three agents.",
    why: "You will not put your private files in a shared AI. You will put them in your own, and share only what you can prove.",
  },
  {
    at: firstAt((e) => accepted("claims")(e) && e.who === one.owner), tag: M, hold: 11, records: true, focus: [one.id],
    now: `${NAME[one.owner]}'s agent turns a record into a claim.`,
    why: "Not a chat answer: a sentence with its evidence, its argument and its limits, under one person's name.",
    panel: () => `<div class="kick" style="--c:${WHO[one.owner]}">${one.id} · ${NAME[one.owner]}'s claim</div>${head(one.text)}<div class="parts" style="--c:${WHO[one.owner]}"><b>Evidence</b><span>${esc(Cap(clip(one.evidence, 150)))}</span><b>Argument</b><span>${esc(Cap(clip(one.argument, 150)))}</span><b>Limits</b><span>${esc(Cap(clip(one.limits, 120)))}</span></div>`,
  },
  {
    at: lastAt(accepted("claims")), tag: M, hold: 7, records: true, flow: true,
    now: `${idsEarly.size} claims, from three brains, in one team brain.`,
    why: "The claims cross, with a copy of the record behind each one. The brains never do.",
  },
  shared && {
    at: lastAt(accepted("claims")), tag: M, hold: 11, records: true, focus: [shared.id],
    now: "This one took two brains. Neither person could say it alone.",
    why: "That is what multiplayer AI is for: not more agents, more evidence.",
    panel: () => `<div class="kick" style="--c:${WHO[shared.owner]}">${shared.id} · ${NAME[shared.owner]}'s claim</div>${head(shared.text)}<div class="two">${recordsOf(shared, shared.text.length > 84 ? 3 : 4).map(src).join("")}</div>`,
  },
  refused.length && {
    at: lastAt((e) => e.phase === "edges"), tag: G, hold: 10, records: true,
    now: `We try to break it ${words(refused.length)} ways. Code refuses all ${words(refused.length)}.`,
    why: "The team sees that something was refused, and never what it said. This is code at the door, not a line in a prompt.",
    panel: () => refused.map((e) => EDGE[String(e.data.kind).replace(/^edge:/, "")] ?? ["A draft is refused", "It rests on something its owner does not share"]).map(([a, b]) => `<div class="no"><i>✕</i><span>${a}<small>${b}</small></span></div>`).join(""),
  },
  found && {
    at: lastAt(accepted("answer")), tag: M, hold: 13, records: true, focus: [found.id],
    now: `${NAME[finder]}'s agent reviews ${NAME[found.owner]}'s plan, and finds a hole in it.`,
    why: `It was not in ${NAME[found.owner]}'s records. It was in ${NAME[finder]}'s. Now it is a claim, and the client is asked before it is too late.`,
    panel: () => {
      const gap = race;
      return `<div class="kick" style="--c:${WHO[found.owner]}">${found.id} · new in ${NAME[found.owner]}'s claims, after the review</div>${
        gap
          ? `<h2>The client cannot approve the pages as fast as we can move them</h2><div class="sum"><span>We move 20,000 pages</span><i style="--c:${WHO.tomas};width:${(12 / 13.3) * 100}%">12 weeks</i><span>They approve 20,000</span><i style="--c:${WHO.nora};width:100%">13.3 weeks</i></div><div class="two" style="margin-top:38px">${recordsOf(found, 1).map(src).join("")}</div>`
          : `${head(found.text)}<div class="two">${recordsOf(found, 3).map(src).join("")}</div>`
      }`;
    },
  },
  {
    at: signedAt, tag: M, hold: 7, records: true,
    now: "Each person signs their own claims, and only their own.",
    why: "The signature is a person's, not an agent's, and it covers that text and no other.",
  },
  model.format && {
    at: signedAt, tag: M, hold: 10, records: true,
    now: `${NAME[model.format.owner]} knows how a deck wins. That is evidence too.`,
    why: "Her format is a record in her brain, drawn from decks that won and decks that lost. She chose to bring it.",
    panel: () => `<div class="kick" style="--c:${WHO[model.format.owner]}">${NAME[model.format.owner]}'s record: ${esc(model.format.title)}</div>${model.format.proof ? `<h2>${esc(model.format.proof)}</h2>` : ""}<ol style="--c:${WHO[model.format.owner]}">${model.format.rules.filter((r) => r.length < 84).slice(0, 4).map((r) => `<li>${esc(r)}</li>`).join("")}</ol>`,
  },
  invented >= 0 && {
    at: invented, tag: G, hold: 10, records: true,
    now: "The team's agent drafts the deck. The gate sends it back.",
    why: "Every figure on every page has to be in a claim, or in a record behind one. Code checks that, not another model.",
    panel: () => {
      const why = String(events[invented].data.refused);
      const page = /slide (\d+)/.exec(said(why))?.[1];
      const line = /40 percent/.test(why) && scripted;
      return `<div class="kick" style="--c:var(--red)">Refused${page ? `, page ${page}` : ""}</div>${line ? `<div class="bad">Clients like you save 40 percent in the first year.</div><p>Nobody claimed it, and no record holds it. We planted this one to test the gate. A model will do it to you for real.</p>` : head(Cap(clip(said(why), 190)))}`;
    },
  },
  {
    at: deckIn, tag: L, hold: 9, records: true, deck: true, flow: "deck",
    now: `${invented >= 0 ? "Second try: " : ""}${model.slides.length} pages, from signed claims only.`,
    why: `${figureCount} figures and dates, and the code can say which claim and whose record each one came from.`,
  },
  priceFig && {
    at: deckIn, tag: L, hold: 11, records: true, deck: true, focus: under(model, priceFig.claim).map((c) => c.id), page: pricePage.n,
    now: `${/^\d,\d{3},\d{3}$/.test(priceFig.text) ? "€" : ""}${priceFig.text}. One number, ${priceRecords.length === 3 ? "and all three of them are behind it" : priceRecords.length === 2 ? "and two of them are behind it" : "and the record behind it"}.`,
    why: priceIs("evidence/priya/rate-card.md", "evidence/tomas/port-wren-2025-build-log.md", "evidence/nora/larkmoor-pages-opened.md") ? "Priya's rates, Tomas's hours, and Nora's count of the pages no script can move." : `${listed(priceRecords.map((r) => `${NAME[r.owner]}'s "${r.title}"`))}.`,
  },
  model.change?.pages.length && {
    at: lastAt((e) => e.data?.lineage), tag: L, hold: 11, records: true, deck: true, hot: model.change.pages,
    now: `The next day, ${model.change.was} open requests become ${model.change.now}.`,
    why: `Lineage names the ${words(model.change.pages.length)} pages that rest on that record. The other ${words(model.slides.length - model.change.pages.length)} still stand.`,
  },
  model.change?.redone.length && {
    at: lastAt(accepted("refresh")), tag: L, hold: 10, records: true, deck: true, redone: model.change.redone,
    now: `${listed(refreshed.map((o) => NAME[o]))} ${refreshed.length > 1 ? "update their claims and sign" : "updates the claim and signs"} again. The deck follows.`,
    why: `${Cap(words(model.change.redone.length))} page${model.change.redone.length > 1 ? "s" : ""} changed, ${words(model.slides.length - model.change.redone.length)} untouched. Nobody re-read the whole deck, and nobody missed it either.`,
  },
  {
    at: lastAt((e) => e.kind === "gate"), tag: G, hold: 8, records: true, deck: true, lock: true,
    now: heldIt ? "Priya holds the send. So does the gate." : "Priya presses send. It is held.",
    why: "Nothing reaches a client until a person's approval is on record. Agents draft, people sign, people send.",
  },
].filter((b) => b && b.at >= 0);

// ── drawing ────────────────────────────────────────────────────────────────

const canvas = $("canvas");
fit(canvas);
$("mode").textContent = mode;
$("people").innerHTML = ORDER.map((id) => {
  const p = meta.people.find((x) => x.id === id);
  const b = brains.find((x) => x.id === id);
  return `<div class="who" id="who-${id}" style="top:${Y[id]}px;--c:${WHO[id]}"><div class="top"><div class="mono">${p.name.split(" ").map((w) => w[0]).join("")}</div><div><div class="nm">${esc(p.name)}</div><div class="jb">${esc(p.job)} · agent ${esc(p.agent)}</div></div></div>
    <div class="recs">${b.records.map((r, i) => `<span class="rec" data-rec="evidence/${id}/${esc(r.file)}" title="${esc(r.title)}" style="transition-delay:${i * 60}ms"></span>`).join("")}<span class="kept" style="transition-delay:${b.records.length * 60}ms">${LOCK}+ ${b.kept} private</span></div><div class="lab"></div></div>`;
}).join("");
$("claims").innerHTML = ORDER.map((id) => {
  const ids = model.claims.filter((c) => c.owner === id).map((c) => c.id);
  const all = [...new Set([...stateAt(events.length - 1).people[id].claims.map((c) => c.id), ...ids])];
  return `<div class="mine" style="top:${Y[id]}px;--c:${WHO[id]}">${all.map((c) => `<span class="cl" data-claim="${c}">${c}</span>`).join("")}</div>`;
}).join("");
$("deck").innerHTML = model.slides.map((s) => `<div class="th" data-page="${s.n}"></div>`).join("");
$("beats").innerHTML = beats.map((_, i) => `<li data-i="${i}"><i></i></li>`).join("") + `<li class="rest" data-i="${beats.length}" style="flex:4"><i></i></li>`;

const chip = (id) => document.querySelector(`.cl[data-claim="${id}"]`);
const rec = (id) => document.querySelector(`.rec[data-rec="${CSS.escape(id)}"]`);
const thumb = (n) => document.querySelector(`.th[data-page="${n}"]`);

function line(a, b, color, delay = 0, thin = false) {
  if (!a || !b) return;
  const p = restOf(canvas, a);
  const r = restOf(canvas, b);
  const card = a.classList.contains("rec") ? restOf(canvas, a.closest(".who")) : null;
  $("lines").insertAdjacentHTML("beforeend", `<path class="${thin ? "thin" : ""}" d="${card ? curve(card.x + card.w, p.y + p.h / 2, r.x, r.y + r.h / 2) : curve(p.x + p.w, p.y + p.h / 2, r.x, r.y + r.h / 2)}" stroke="${color}" style="animation-delay:${delay}ms"/>`);
}

function draw(b, fresh) {
  const s = stateAt(b.at);
  $("page").className = "";
  $("page").innerHTML = "";
  $("trace").innerHTML = "";
  $("lines").innerHTML = "";
  $("story").classList.toggle("dimmed", !!(b.focus && !b.panel) || !!b.hot || !!b.redone);
  document.querySelectorAll(".rec, .kept").forEach((e) => {
    e.classList.toggle("in", !!b.records);
    e.classList.remove("on", "hot");
  });
  document.querySelectorAll(".who, .th, .cl").forEach((e) => e.classList.remove("on", "hot", "redone"));
  document.querySelectorAll(".lab").forEach((e) => (e.textContent = ""));
  for (const id of ORDER) {
    for (const c of s.people[id].claims) {
      const e = chip(c.id);
      if (fresh && !e.classList.contains("in")) {
        e.classList.add("land");
        e.style.animationDelay = `${ORDER.indexOf(id) * 450 + s.people[id].claims.indexOf(c) * 70}ms`;
      }
      e.classList.add("in");
      e.classList.toggle("signed", s.people[id].signed);
    }
    const has = new Set(s.people[id].claims.map((c) => c.id));
    document.querySelectorAll(`#claims .cl`).forEach((e) => claimOwner(e.dataset.claim) === id && !has.has(e.dataset.claim) && e.classList.remove("in", "signed", "land"));
  }
  for (const sl of model.slides) {
    const t = thumb(sl.n);
    if (b.deck && !t.classList.contains("in")) {
      t.innerHTML = renderSlide(sl, model);
      t.classList.add("in", "land");
      t.style.animationDelay = `${sl.n * 90}ms`;
    } else if (!b.deck) {
      t.innerHTML = "";
      t.classList.remove("in", "land");
    }
  }
  document.querySelector("#deck .lock")?.remove();
  if (b.lock) $("deck").insertAdjacentHTML("beforeend", `<div class="lock">${LOCK}<span>Held for<br>approval</span></div>`);

  // Lines: every claim to its owner's records, every page to its claims, or only the lit chain.
  const chain = b.hot || b.redone ? claimsOn(b.hot ?? b.redone) : (b.focus ?? []);
  const light = (id, delay) => {
    const c = claimBy.get(id);
    if (!c) return;
    chip(id)?.classList.add("on");
    for (const r of c.records) {
      const e = rec(r);
      if (!e || ((b.hot || b.redone) && r !== model.change.record)) continue;
      e.classList.add(b.hot ? "hot" : "on");
      const who = e.closest(".who");
      who.classList.add("on");
      const lab = who.querySelector(".lab");
      const lit = who.querySelectorAll(".rec.on, .rec.hot").length;
      lab.textContent = b.hot ? `${e.title}: ${model.change.was} is now ${model.change.now}` : lit === 1 ? e.title : `${Cap(words(lit))} records behind it`;
      if (!b.panel) line(e, chip(id), b.hot ? "#ff3d68" : WHO[ownerOf(r)], delay);
    }
  };
  if (b.flow === true) for (const c of model.claims.filter((x) => idsEarly.has(x.id))) for (const r of c.records) if (ownerOf(r) === c.owner) line(rec(r), chip(c.id), WHO[c.owner], ORDER.indexOf(c.owner) * 450, true);
  if (b.flow === "deck") for (const sl of model.slides) if (sl.exhibit.kind !== "signed") for (const id of sl.claims) line(chip(id), thumb(sl.n), WHO[claimOwner(id)], sl.n * 90, true);
  chain.forEach((id, i) => light(id, 120 + i * 130));
  if (b.page) {
    thumb(b.page).classList.add("on");
    line(chip(b.focus[0]), thumb(b.page), "#ffffff", 0);
    for (const id of b.focus.slice(1)) line(chip(id), chip(b.focus[0]), WHO[claimOwner(id)], 260, true);
  }
  for (const n of b.hot ?? []) {
    thumb(n).classList.add("hot");
    for (const id of chain) {
      chip(id).classList.add("hot");
      if (model.slides[n - 1].claims.includes(id)) line(chip(id), thumb(n), "#ff3d68", 600);
    }
  }
  for (const n of b.redone ?? []) {
    thumb(n).classList.add("redone");
    for (const id of chain) if (model.slides[n - 1].claims.includes(id)) line(chip(id), thumb(n), "#2fd27a", 500);
  }
  $("panel").innerHTML = b.panel ? b.panel() : $("panel").innerHTML;
  $("panel").classList.toggle("in", !!b.panel);
  $("tag").textContent = b.tag?.[0] ?? "";
  $("tag").style.setProperty("--t", b.tag?.[1] ?? "transparent");
  $("now").textContent = b.now;
  $("why").textContent = b.why;
  const say = $("say");
  say.classList.remove("turn");
  void say.offsetWidth;
  say.classList.add("turn");
}
const claimOwner = (id) => claimBy.get(id)?.owner ?? { Q: "priya", A: "tomas", C: "nora" }[id[0]];
/** On the pages that went stale, the claims whose own evidence is the record that changed. */
const claimsOn = (pages) => [...new Set(pages.flatMap((n) => model.slides[n - 1].claims))].filter((id) => claimBy.get(id)?.records.includes(model.change.record));

function drawPage(i) {
  $("trace").innerHTML = "";
  $("page").className = i === 0 || i >= model.slides.length ? "in dark" : "in";
  if (i < model.slides.length) return void ($("page").innerHTML = renderSlide(model.slides[i], model));
  $("page").innerHTML = `<div class="close"><h1>Three brains. One deck. <em>Every number has a person behind it.</em></h1><div class="n">
    <div><b>3</b>people, each with their own brain and agent</div><div><b>${recordCount}</b>of their records behind the deck</div><div><b>${new Set(model.slides.flatMap((s) => s.claims)).size}</b>signed claims on its pages</div><div><b>${figureCount}</b>figures and dates, all traced</div><div><b>${refused.length + (invented >= 0 ? 1 : 0)}</b>things the gate refused</div></div>
    <div class="f">AnimaMesh · ${esc(mode.toLowerCase())} · all people and companies are fictional</div></div>`;
}

// ── playing ────────────────────────────────────────────────────────────────

const total = beats.length + model.slides.length + 1;
/** How long a step holds, in seconds at 2x. A page the story turns on holds longer, with its lineage open for the second half. */
const TRACED = new Set([pricePage?.n]);
const holdOf = (i) => (i < beats.length ? beats[i].hold : i === total - 1 ? 9 : TRACED.has(i - beats.length + 1) ? 13 : i === beats.length ? 4 : 6);
let at = Math.min(total - 1, Math.max(0, Number(params.get("beat") ?? 1) - 1));
let speed = Number(params.get("speed") ?? 2) || 2;
let playing = false;
let spent = 0; // seconds of this step already played, at 2x
let traced = false;

function show(i, fresh = true) {
  at = Math.min(total - 1, Math.max(0, i));
  spent = 0;
  traced = false;
  if (at < beats.length) draw(beats[at], fresh);
  else drawPage(at - beats.length);
  document.querySelectorAll("#beats li:not(.rest)").forEach((li, k) => {
    li.className = k < at ? "done" : k === at ? "now" : "";
    li.firstChild.style.width = "";
  });
  document.body.dataset.step = `${at + 1}/${total}`;
  hint();
}
function hint() {
  $("speed").textContent = playing ? `${speed}x` : "";
  $("hint").textContent = params.get("hint") === "0" || playing || at > 0 ? "" : "Space plays · arrows step · D goes to the deck · click a number for its lineage";
}
const pageNow = () => (at >= beats.length && at < total - 1 ? model.slides[at - beats.length] : null);
const openTrace = (fig) => {
  const s = pageNow();
  if (s && fig) renderTrace($("trace"), canvas, model, s, fig);
};
let last = performance.now();
setInterval(() => {
  const t = performance.now();
  if (playing) {
    spent += ((t - last) / 1000) * (speed / 2);
    const hold = holdOf(at);
    if (at < beats.length) document.querySelector("#beats li.now i").style.width = `${Math.min(100, (spent / hold) * 100)}%`;
    const s = pageNow();
    if (s && TRACED.has(s.n) && !traced && spent > hold * 0.38) {
      traced = true;
      openTrace(mainFigure(s));
    }
    if (spent >= hold) {
      if (at === total - 1) {
        playing = false;
        document.body.dataset.done = "1";
        hint();
      } else show(at + 1);
    }
  }
  last = t;
}, 50);

addEventListener("keydown", (ev) => {
  const k = ev.key;
  if (k === " ") {
    playing = !playing;
    hint();
  } else if (k === "ArrowRight" || k === "PageDown" || k === "Enter") show(at + 1);
  else if (k === "ArrowLeft" || k === "PageUp") show(at - 1, false);
  else if (k === "Escape") $("trace").innerHTML = "";
  else if (["1", "2", "4"].includes(k)) {
    speed = Number(k);
    hint();
  } else if (k.toLowerCase() === "d") show(beats.length);
  else if (k.toLowerCase() === "r") show(0);
  else if (k.toLowerCase() === "f") document.documentElement.requestFullscreen?.();
  else if (k.toLowerCase() === "l" && pageNow()) $("trace").innerHTML ? ($("trace").innerHTML = "") : openTrace(mainFigure(pageNow()));
  else return;
  ev.preventDefault();
});
canvas.addEventListener("click", (ev) => {
  if ($("trace").innerHTML) return void ($("trace").innerHTML = "");
  const t = ev.target.closest?.(".fig");
  const s = pageNow();
  if (t && s) {
    playing = false;
    hint();
    openTrace(s.figures.find((f) => f.text === t.dataset.fig));
  }
  const li = ev.target.closest?.("#beats li");
  if (li) show(Number(li.dataset.i));
});

await document.fonts.ready;
show(at);
if (params.get("play")) playing = true;
hint();
document.body.dataset.ready = "1";
