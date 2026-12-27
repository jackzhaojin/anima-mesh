// Drawing a page of the deck: a slide of the model (/api/deck) as HTML, at
// 1920 x 1080. The editor chose the finding, the claims and the exhibit; the
// drawing, the figures' links and the line at the foot are the code's.

import { esc } from "./common.js";

const W = 1728; // the body's width
const H = 676; // and height
const OWNER = { priya: "#6d4be0", tomas: "#0b7fc0", nora: "#c77d0a", client: "#66756f" };
const num = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 6 });

/** A text with every figure the model traced turned into something to click. */
export function figured(slide, text) {
  const html = esc(text);
  if (!slide.figures?.length) return html;
  const by = new Map(slide.figures.map((f) => [esc(f.text), f]));
  const alt = [...by.keys()].sort((a, b) => b.length - a.length).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return html.replace(new RegExp(`(?<![\\d,.&#])(?:${alt.join("|")})(?![\\d;]|,\\d)`, "g"), (t) => `<span class="fig" data-fig="${t}" data-claim="${by.get(t).claim}">${t}</span>`);
}

const px = (o) => Object.entries(o).map(([k, v]) => `${k}:${typeof v === "number" ? `${Math.round(v * 10) / 10}px` : v}`).join(";");
const at = (cls, o, inner = "") => `<div class="${cls}" style="${px(o)}">${inner}</div>`;

function takeaway(s, f) {
  const t = s.exhibit.takeaway;
  if (!t) return "";
  return `<div class="take">${t.value !== undefined ? `<div class="v">${f(t.value)}</div>` : ""}${t.head ? `<div class="h">${f(t.head)}</div>` : ""}${t.text ? `<div class="t">${f(t.text)}</div>` : ""}</div>`;
}
const asideOf = (s, f) => (s.exhibit.aside ? `<div class="aside">${f(s.exhibit.aside)}</div>` : "");
/** The room an exhibit has: beside a takeaway, above an aside. */
const room = (e) => ({ w: e.takeaway ? 1150 : W, h: e.aside ? H - 118 : H });

const EXHIBIT = {
  bars(s, f) {
    const e = s.exhibit;
    const { w, h } = room(e);
    const top = e.limit ? 116 : 62;
    const few = e.items.length < 4;
    const row = Math.min(few ? 176 : 112, (h - top) / e.items.length);
    const lab = e.items.some((i) => i.label.length > 26) ? 460 : 430;
    const max = Math.max(...e.items.map((i) => i.value), e.limit?.value ?? 0);
    const span = w - lab - 24 - 130;
    const x = (v) => lab + 24 + (v / max) * span;
    const thick = Math.min(few ? 98 : 56, row * 0.62);
    let out = `<div class="unit" style="width:${w}px">${f(e.unit)}</div>`;
    e.items.forEach((i, k) => {
      const y = top + k * row;
      const cls = i.mark ? " mark" : i.muted ? " muted" : "";
      out += at(`rowlab${i.mark ? " strong" : ""}`, { top: y, width: lab, height: row }, `<span>${f(i.label)}</span>`);
      // A note sits inside its bar when the bar has the room, so it never runs into the takeaway.
      const inside = i.note && x(i.value) - lab - 24 > i.note.length * 15 + 40;
      out += at(`hbar${cls}`, { left: lab + 24, top: y + (row - thick) / 2, width: x(i.value) - lab - 24, height: thick }, inside ? `<span class="hnote"><span>${f(i.note)}</span></span>` : "");
      // With two or three bars the value is large and sits inside its bar, clear of any limit line.
      const crossed = e.limit && x(e.limit.value) > x(i.value) - 190 && x(e.limit.value) < x(i.value) + 6;
      const at0 = few && !crossed ? { left: lab + 24, width: x(i.value) - lab - 24 - 22, top: y + row / 2 - 40, "text-align": "right" } : few ? { left: x(i.value) + 16, top: y + row / 2 - 40 } : { left: x(i.value) + 16, top: y + row / 2 - 22 };
      out += at(`val${i.mark ? " mark" : ""}${few ? " few" : ""}${few && !crossed ? " in" : ""}`, at0, `${f(num(i.value))}${i.note && !inside ? `<span class="n">${f(i.note)}</span>` : ""}`);
    });
    if (e.limit) {
      out += at("limit", { left: x(e.limit.value) - 2, top: top - 14, height: row * e.items.length + 22 });
      out += at("limitlab", { left: x(e.limit.value), top: top - 56 }, f(e.limit.label));
    }
    return out + takeaway(s, f) + asideOf(s, f);
  },

  columns(s, f) {
    const e = s.exhibit;
    const { w, h } = room(e);
    const euro = /euro/i.test(e.unit) ? "€" : "";
    const base = h - 104;
    const max = Math.max(...e.items.map((i) => i.value));
    const step = w / e.items.length;
    const cw = Math.min(250, step * 0.62);
    let out = `<div class="unit">${f(e.unit)}</div>`;
    e.items.forEach((i, k) => {
      const hgt = (i.value / max) * (base - 130);
      const left = k * step + (step - cw) / 2;
      const m = i.mark ? " mark" : "";
      out += at(`col${m}`, { left, top: base - hgt, width: cw, height: hgt });
      out += at(`coltop${m}${i.mark ? " big" : ""}`, { left: left - 80, width: cw + 160, top: base - hgt - (i.mark ? 70 : 50) }, euro + f(num(i.value)));
      out += at(`collab${m}`, { left: k * step, width: step, top: base + 14 }, `${f(i.label)}${i.note ? `<small>${f(i.note)}</small>` : ""}`);
    });
    return out + at("base", { left: 0, width: w, top: base }) + takeaway(s, f) + asideOf(s, f);
  },

  stack(s, f) {
    const e = s.exhibit;
    const { w, h } = room(e);
    const base = h - 62;
    const total = (c) => c.parts.reduce((a, p) => a + p.value, 0);
    const max = Math.max(...e.columns.map(total));
    const scale = (base - 130) / max;
    // A part too thin to hold its own name has the names of its column beside it.
    const beside = e.columns.some((c) => c.parts.length > 1 && c.parts.some((p) => p.value * scale < 84));
    const cw = beside ? 290 : 400;
    const gap = (w - cw * e.columns.length) / Math.max(1, e.columns.length - 1 || 1);
    const left = (k) => (e.columns.length === 1 ? 0 : k * (cw + (beside ? 290 : Math.min(gap, 250))));
    let out = `<div class="unit">${f(e.unit)}</div>`;
    e.columns.forEach((c, k) => {
      let y = base;
      let free = base;
      c.parts.forEach((p) => {
        const hgt = p.value * scale;
        y -= hgt;
        out += at(`col${p.mark ? " mark" : ""}`, { left: left(k), top: y, width: cw, height: hgt - 3 });
        if (beside) {
          free = Math.min(free - 68, y + hgt / 2 - 34);
          out += at("sidelab", { left: left(k) + cw + 16, top: free, width: 262 }, `<b>${f(num(p.value))}</b><span>${f(p.label)}</span>`);
        } else out += at(`in${p.mark ? " light" : ""}`, { left: left(k), top: y, width: cw, height: hgt - 3 }, `${c.parts.length > 1 ? `<b>${f(num(p.value))}</b>` : ""}<span>${f(p.label)}</span>`);
      });
      out += at(`coltop big${k === e.columns.length - 1 ? " mark" : ""}`, { left: left(k), width: cw, top: y - 72 }, f(num(total(c))));
      out += at("collab", { left: left(k) - 40, width: cw + 80, top: base + 14 }, f(c.label));
      const next = e.columns[k + 1];
      if (next && !beside) out += at("link", { left: left(k) + cw, width: left(k + 1) - left(k) - cw, top: base - c.parts[0].value * scale });
    });
    return out + at("base", { left: 0, width: left(e.columns.length - 1) + cw, top: base }) + takeaway(s, f) + asideOf(s, f);
  },

  waterfall(s, f) {
    const e = s.exhibit;
    const { w, h } = room(e);
    const euro = /euro/i.test(e.unit) ? "€" : "";
    const items = e.items;
    const sum = items.reduce((a, i) => a + i.value, 0);
    const base = h - 104;
    const scale = (base - 118) / sum;
    const step = w / (items.length + 1);
    const cw = Math.min(190, step * 0.76);
    let run = 0;
    let out = `<div class="unit">${f(e.unit)}</div>`;
    items.forEach((i, k) => {
      const top = base - (run + i.value) * scale;
      const hgt = Math.max(5, i.value * scale);
      const left = k * step + (step - cw) / 2;
      out += at("col", { left, top, width: cw, height: hgt });
      out += at("coltop", { left: left - 40, width: cw + 80, top: top - 48 }, f(num(i.value)));
      out += at("collab", { left: k * step - 6, width: step + 12, top: base + 14 }, `${f(i.label)}${i.note ? `<small>${f(i.note)}</small>` : ""}`);
      out += at("link", { left: left + cw, width: step - cw, top });
      run += i.value;
    });
    const left = items.length * step + (step - cw) / 2;
    out += at("col mark", { left, top: base - sum * scale, width: cw, height: sum * scale });
    out += at("coltop mark", { left: left - 60, width: cw + 120, top: base - sum * scale - 50, "font-size": 38 }, euro + f(num(sum)));
    out += at("collab mark", { left: items.length * step - 10, width: step + 20, top: base + 14 }, f(e.total));
    return out + at("base", { left: 0, width: w, top: base }) + takeaway(s, f) + asideOf(s, f);
  },

  timeline(s, f) {
    const e = s.exhibit;
    const lab = 520;
    const wk = (W - lab) / e.weeks;
    const start = new Date(`${String(e.start).slice(0, 10)}T00:00:00Z`);
    const weekOf = (d) => (d - start) / (7 * 86400e3);
    const top = 112;
    const h = e.aside ? H - 118 : H;
    const row = Math.min(98, (h - top - 76) / e.rows.length);
    const bottom = top + row * e.rows.length;
    let out = "";
    if (e.band) {
      const day = (t) => new Date(`${t} ${start.getUTCFullYear()} UTC`);
      const a = Math.max(0, weekOf(day(e.band.from)));
      const b = Math.min(e.weeks, weekOf(new Date(+day(e.band.to) + 86400e3)));
      out += at("band", { left: lab + a * wk, width: (b - a) * wk, top: 44, height: bottom - 44 + 58 });
      out += at("bandlab", { left: lab + a * wk, width: (b - a) * wk, top: bottom + 12 }, f(e.band.label));
    }
    for (let m = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1)); weekOf(m) < e.weeks; m.setUTCMonth(m.getUTCMonth() + 1)) {
      const x = Math.max(0, weekOf(m));
      const next = new Date(m);
      next.setUTCMonth(next.getUTCMonth() + 1);
      if (Math.min(e.weeks, weekOf(next)) - x < 1.6) continue;
      out += at("month", { left: lab + x * wk, top: 52, height: bottom - 52 }, m.toLocaleString("en-GB", { month: "short", timeZone: "UTC" }) + (x === 0 ? ` ${start.getUTCFullYear()}` : ""));
    }
    e.rows.forEach((r, k) => {
      const y = top + k * row;
      out += at("gline", { left: 0, width: W, top: y });
      out += at(`rowlab${r.mark ? " strong" : ""}`, { top: y, width: lab - 24, height: row }, `<span>${f(r.label)}</span>`);
      const wide = (r.to - r.from + 1) * wk;
      const span = `weeks ${r.from} to ${r.to}`;
      const fits = wide > 330;
      const text = r.note && (span.length + r.note.length + 3) * 13.5 < wide ? `${span} · ${f(r.note)}` : r.note ? f(r.note) : span;
      out += at(`gbar${r.mark ? " mark" : ""}`, { left: lab + (r.from - 1) * wk, width: wide, top: y + (row - 56) / 2 }, fits ? `<span>${text}</span>` : "");
      if (!fits) out += at("val", { left: lab + r.to * wk + 14, top: y + row / 2 - 20, "font-size": 26, "font-weight": 400 }, span + (r.note ? ` · ${f(r.note)}` : ""));
    });
    out += at("gline", { left: 0, width: W, top: bottom });
    if (e.milestone) {
      const x = lab + e.milestone.week * wk;
      out += at("goal", { left: x - 4, top: 40, height: bottom - 40 });
      out += at("diamond", { left: x - 17, top: 26 });
      out += at("goallab", { right: W - x + 34, top: 20 }, f(e.milestone.label));
    }
    return out + asideOf(s, f);
  },

  summary: (s, f) => `
    <div class="kpis">${s.exhibit.figures.map((k) => `<div class="kpi"><div class="v">${f(k.value)}</div><div class="l">${f(k.label)}</div></div>`).join("")}</div>
    <div class="points">${s.exhibit.points.map((p) => `<div class="point"><div class="h">${f(p.head)}</div><div class="t">${f(p.text)}</div></div>`).join("")}</div>`,

  proof: (s, f) => `<div class="proofs">${s.exhibit.items.map((i) => `<div class="proof"><div class="v"><span>${f(i.value)}</span></div><div class="l">${f(i.label)}</div><div class="t">${f(i.text)}</div></div>`).join("")}</div>`,

  reference: (s, f) => `
    <div class="quote"><div class="q">${f(String(s.exhibit.quote).replace(/^["“]|["”]$/g, ""))}</div><div class="w">${f(s.exhibit.who)}</div></div>
    <div class="facts">${s.exhibit.facts.map((x) => `<div class="fact"><div class="v">${f(x.value)}</div><div class="l">${f(x.label)}</div></div>`).join("")}</div>${asideOf(s, f)}`,

  team: (s, f, model) => `
    <div class="people">${s.exhibit.people.map((p) => `<div class="person" style="--c:${OWNER[model.signed.find((x) => x.name === p.name)?.id] ?? "#10231f"}"><div class="mono">${esc(initials(p.name))}</div><div class="n">${esc(p.name)}</div><div class="r">${f(p.role)}</div><div>${f(p.text)}</div></div>`).join("")}</div>
    <div class="groups">${s.exhibit.groups.map((g) => `<div class="group"><span class="v">${f(g.value)}</span><span>${f(g.label)}</span><span class="heads">${"<i></i>".repeat(Math.min(12, Number(g.value) || 0))}</span></div>`).join("")}</div>${asideOf(s, f)}`,

  table: (s, f) => `
    <table class="grid"><thead><tr>${s.exhibit.columns.map((c) => `<th>${f(c)}</th>`).join("")}</tr></thead>
    <tbody>${s.exhibit.rows.map((r) => `<tr>${r.map((c) => `<td class="${/^you$/i.test(String(c)) ? "you" : ""}">${f(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>${asideOf(s, f)}`,

  checklist: (s, f) => `<div class="checks" style="grid-template-rows:44px repeat(${s.exhibit.items.length},1fr)"><div class="checkrow head"><span></span><span>What you require</span><span>What we offer</span><span class="st">Answer</span></div>${s.exhibit.items
    .map((i) => `<div class="checkrow${i.mark ? " mark" : ""}"><span class="id">${esc(i.id)}</span><span>${f(i.ask)}</span><span class="ans">${f(i.answer)}</span><span class="st">${f(i.status ?? "")}</span></div>`)
    .join("")}</div>`,

  signed: (s, f, model) => `
    <div class="signers">${model.signed
      .map(
        (p) => `<div class="signer" style="--c:${OWNER[p.id]}"><div class="mono">${esc(initials(p.name))}</div><div class="n" style="font:700 48px/1.05 'Garamond Deck',Georgia,serif;color:var(--ink)">${esc(p.name)}</div>
        <div class="part">${esc(p.job[0].toUpperCase() + p.job.slice(1))}. Answers for ${esc(PART[p.id] ?? p.part)}.</div>
        <div class="cnt"><div><b>${p.claims.length}</b><span>claims in this deck</span></div><div><b>${p.records}</b><span>records behind it</span></div></div>
        <div class="when">${p.at ? `Signed ${new Date(p.at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "America/New_York" })}` : "Not signed"}</div></div>`,
      )
      .join("")}</div>`,
};

const PART = { priya: "our experience, who leads, the price and the date", tomas: "the approach and the estimate", nora: "what this deck says about Larkmoor" };
const initials = (name) => String(name).split(/\s+/).map((w) => w[0]).join("").slice(0, 2);

/** The cover's drawing: hills, one line for each week of the plan. */
function hills() {
  let paths = "";
  for (let i = 0; i < 30; i++) {
    const y = 250 + i * 25;
    const a = 150 - i * 3.4;
    const p = i * 0.21;
    let d = `M -130 ${(y + a * Math.sin(-130 / 190 + p) * Math.cos(-130 / 410 + p / 2)).toFixed(1)}`;
    for (let x = -100; x <= 930; x += 30) d += ` L ${x} ${(y + a * Math.sin(x / 190 + p) * Math.cos(x / 410 + p / 2)).toFixed(1)}`;
    paths += `<path d="${d}" fill="none" stroke="${i === 29 ? "#ffd27a" : "#3fae8f"}" stroke-width="${i === 29 ? 5 : 2}" opacity="${i === 29 ? 1 : (0.16 + i * 0.02).toFixed(2)}"/>`;
  }
  return `<svg width="1000" height="1080" viewBox="-100 0 1000 1080"><defs><linearGradient id="fade"><stop offset="0" stop-color="#000"/><stop offset=".45" stop-color="#fff"/></linearGradient><mask id="m"><rect x="-100" width="1000" height="1080" fill="url(#fade)"/></mask></defs><g mask="url(#m)">${paths}</g></svg>`;
}

/** One page. `opts.stale` marks it as resting on a record that changed. */
export function renderSlide(slide, model, opts = {}) {
  const f = (t) => figured(slide, t);
  const e = slide.exhibit;
  if (e.kind === "cover") {
    return `<section class="slide cover" data-n="${slide.n}">${hills()}<div class="firm">${esc(e.from)}</div><div class="sub">${f(e.subtitle)}</div><h1>${f(slide.title)}</h1><div class="meta">${f(e.meta)}</div></section>`;
  }
  const draw = EXHIBIT[e.kind];
  return `<section class="slide${opts.stale ? " is-stale" : ""}" data-n="${slide.n}">
    ${opts.stale ? `<div class="stale">Evidence changed ${esc(opts.stale)}: check this page</div>` : ""}
    <div class="tracker">${f(slide.section)}</div>
    <h1>${f(slide.title)}</h1>
    <div class="body kind-${esc(e.kind)}">${draw ? draw(slide, f, model) : ""}</div>
    <div class="foot"><span class="src">${esc(slide.source)}</span><span class="firm">Fernhill Web Studio</span><span class="no">${slide.n}</span></div>
  </section>`;
}
