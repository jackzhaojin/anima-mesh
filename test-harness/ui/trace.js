// The lineage of one figure on a slide: the figure, the claim that holds
// it, the claims under that one, the records they rest on, and whose brain
// each record came from. Everything here is read from the run's own team
// brain (test-harness/src/deck.ts); nothing is written for the screen.

import { esc } from "./common.js";
import { boxOf, curve } from "./canvas.js";

export const WHO = { priya: "#a48bff", tomas: "#45b8f7", nora: "#f7b13c", client: "#9aa6ba", team: "#9aa6ba" };
const NAME = { priya: "Priya", tomas: "Tomas", nora: "Nora" };
const COUNT = ["no", "one", "two", "three"];

/** A claim and everything under it, nearest first. */
export function under(model, id) {
  const by = new Map(model.claims.map((c) => [c.id, c]));
  const seen = [];
  const queue = [id];
  while (queue.length) {
    const next = queue.shift();
    if (seen.includes(next) || !by.has(next)) continue;
    seen.push(next);
    queue.push(...by.get(next).uses);
  }
  return seen.map((x) => by.get(x));
}

/** The figure a slide is about: one in its title, else the one its exhibit points at, else the first. */
export function mainFigure(slide) {
  const inTitle = slide.figures.filter((f) => slide.title.includes(f.text));
  return inTitle.find((f) => /€|,\d{3}|\.\d/.test(`${slide.title[slide.title.indexOf(f.text) - 1] ?? ""}${f.text}`)) ?? inTitle[0] ?? pointed(slide) ?? slide.figures[0] ?? null;
}

const pointed = (slide) => {
  const e = slide.exhibit;
  const values = [e.takeaway?.value, ...(e.items ?? []).filter((i) => i.mark).map((i) => i.value)].filter((v) => v !== undefined).map((v) => String(v).replace(/[^\d.]/g, ""));
  return slide.figures.find((f) => values.includes(f.text.replace(/,/g, "")));
};

const shortDate = (iso) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "America/New_York" }) : "");
const clip = (t, n) => (t.length > n ? `${t.slice(0, t.lastIndexOf(" ", n))} ...` : t);

export function renderTrace(host, canvas, model, slide, fig) {
  const claims = under(model, fig.claim);
  const [top, ...rest] = claims;
  if (!top) return false;
  const recs = [...new Set(claims.flatMap((c) => c.records))].map((id) => model.records.find((r) => r.id === id)).filter(Boolean);
  // Records that hold the figure itself come first, then by whose they are; at most seven are drawn and the rest counted.
  const order = ["priya", "tomas", "nora", "client", "team"];
  recs.sort((a, b) => order.indexOf(a.owner) - order.indexOf(b.owner));
  const shown = recs.length > 7 ? recs.filter((r) => !r.id.startsWith("words:")).slice(0, 7) : recs;
  const people = new Set([...claims.map((c) => c.owner), ...recs.map((r) => r.owner)].filter((o) => NAME[o]));
  const money = slideHasEuro(slide, fig.text) ? "€" : "";
  const card = (c, cls = "") => `<div class="tc ${cls}" data-claim="${c.id}" style="--c:${WHO[c.owner]}"><div class="who">${esc(c.id)} · ${NAME[c.owner]}'s claim</div><div class="txt">${esc(cls ? c.text : clip(c.text, 60))}</div>${
    cls ? `<div class="ev">${esc(clip(c.evidence.charAt(0).toUpperCase() + c.evidence.slice(1), 330))}</div>${c.signed ? `<div class="sig">✓ Signed by ${esc(c.signed.by)}, ${shortDate(c.signed.at)}</div>` : ""}` : ""
  }</div>`;
  const third = rest.length ? 3 : 2;
  const X = third === 3 ? { num: 72, top: 420, mid: 930, rec: 1370 } : { num: 72, top: 470, mid: 0, rec: 1270 };
  host.innerHTML = `<div class="trace${third === 3 ? " tight" : ""}"><svg></svg>
    <div class="say">One number on page ${slide.n}. <em>${people.size === 1 ? `One person's evidence` : `${COUNT[people.size][0].toUpperCase()}${COUNT[people.size].slice(1)} people's evidence`}</em> behind it.</div>
    <div class="colhead" style="left:${X.num}px">On the slide</div><div class="colhead" style="left:${X.top}px">The claim that says it</div>
    ${third === 3 ? `<div class="colhead" style="left:${X.mid}px">The claims under it</div>` : ""}<div class="colhead" style="left:${X.rec}px">The records, and whose brain</div>
    <div class="colm" style="left:${X.num}px;width:310px"><div><div class="number${(money + fig.text).length > 7 ? " long" : ""}" data-num>${money}${esc(fig.text)}</div><div class="page">page ${slide.n}</div></div></div>
    <div class="colm" style="left:${X.top}px;width:${third === 3 ? 450 : 700}px">${card(top, "top")}</div>
    ${third === 3 ? `<div class="colm" style="left:${X.mid}px;width:380px">${rest.slice(0, 5).map((c) => card(c)).join("")}</div>` : ""}
    <div class="colm" style="left:${X.rec}px;width:${1848 - X.rec}px">${shown
      .map((r) => `<div class="tc rec${r.changed ? " changed" : ""}" data-rec="${esc(r.id)}" style="--c:${WHO[r.owner]}"><div class="who">${r.owner === "client" ? "Larkmoor's request" : !NAME[r.owner] ? "The team brain" : r.id.startsWith("words:") ? `${NAME[r.owner]}'s own word` : `${NAME[r.owner]}'s brain`}</div><div class="txt">${esc(r.id.startsWith("words:") ? `"${clip(r.text ?? r.title, 58)}"` : clip(r.title, 62))}</div>${r.changed ? `<div class="now">Changed: ${esc(r.changed.now)}</div>` : ""}</div>`)
      .join("")}${recs.length > shown.length ? `<div class="page">and ${recs.length - shown.length} more</div>` : ""}</div>
    <div class="hint">Esc closes</div></div>`;
  const svg = host.querySelector("svg");
  const q = (sel) => host.querySelector(sel);
  const line = (a, b, color, delay) => {
    if (!a || !b) return;
    const p = boxOf(canvas, a);
    const r = boxOf(canvas, b);
    svg.insertAdjacentHTML("beforeend", `<path d="${curve(p.x + p.w + 4, p.y + p.h / 2, r.x - 4, r.y + r.h / 2)}" stroke="${color}" style="animation-delay:${delay}ms"/>`);
  };
  const el = (id) => q(`[data-claim="${id}"]`);
  line(q("[data-num]"), el(top.id), "#ffd27a", 150);
  for (const c of claims) {
    for (const u of c.uses) if (el(u) && el(c.id) && c.id === top.id) line(el(c.id), el(u), WHO[claims.find((x) => x.id === u)?.owner] ?? "#9aa6ba", 550);
    // A record a lower claim already leads to is not drawn again from the top one.
    for (const r of c.records) if (c.id !== top.id || !rest.some((x) => x.records.includes(r))) line(el(c.id), q(`[data-rec="${CSS.escape(r)}"]`), WHO[model.records.find((x) => x.id === r)?.owner] ?? "#9aa6ba", c.id === top.id ? 700 : 950);
  }
  return true;
}

function slideHasEuro(slide, text) {
  const all = JSON.stringify([slide.title, slide.exhibit]);
  return all.includes(`€${text}`) || (/euro/i.test(String(slide.exhibit.unit ?? "")) && /,\d{3},\d{3}$/.test(text));
}
