// A page of the deck that can draw itself. The page is the deck's own HTML
// (slides.js), taken apart into the pieces a reader sees as one thing (a bar
// with its name and its number), each tied to the claim its figure came
// from. A claim lands on the figure it holds, and that piece appears.

import { renderSlide } from "./slides.js";
import { clamp, out } from "./story-kit.js";

/** What starts a new piece, by exhibit; the pieces before the first are the frame. */
const HEADS = {
  bars: ".rowlab", columns: ".col", stack: ".col", waterfall: ".col", timeline: ".rowlab", proof: ".proof", reference: ".quote, .fact", team: ".person, .group",
  table: "thead, tbody tr", checklist: ".checkrow", signed: ".signer", summary: ".kpi, .point",
};
const ALONE = ".take, .aside, .month, .unit, .base";
/** Parts with a name of their own, that a scene brings in when it needs them. */
const NAMED = { limit: ".limit, .limitlab", goal: ".goal, .diamond, .goallab", band: ".band, .bandlab" };
const WHOLE = new Set(["proof", "reference", "team", "table", "checklist", "signed", "summary"]);

export class Page {
  constructor(slide, model, host) {
    this.slide = slide;
    this.kind = slide.exhibit.kind;
    const box = document.createElement("div");
    box.className = "pg";
    box.innerHTML = renderSlide(slide, model);
    host.append(box);
    this.box = box;
    this.el = box.firstElementChild;
    this.head = [...this.el.querySelectorAll(":scope > .tracker, :scope > h1, :scope > .sub, :scope > .meta, :scope > .firm")];
    this.foot = [...this.el.querySelectorAll(":scope > .foot")];
    this.pieces = [];
    this.named = {};
    const body = this.el.querySelector(".body");
    if (body) this.takeApart(body);
    this.at = { x: 0, y: 0, k: 1 };
    // Where each piece is, in the page's own pixels, before anything moves it.
    const r = this.el.getBoundingClientRect();
    const k = r.width / 1920 || 1;
    for (const p of [...this.pieces, ...Object.values(this.named)]) {
      // A bar's own number before a figure in its name.
      const figs = p.els.flatMap((e) => [...e.querySelectorAll(".fig")]).sort((a, b) => Number(!!b.closest(".val")) - Number(!!a.closest(".val")));
      const fig = figs[0];
      const q = (fig ?? p.els[0]).getBoundingClientRect();
      p.spot = [(q.left - r.left + q.width / 2) / k, (q.top - r.top + q.height / 2) / k];
      // Its bar, where it has one: [left, top, width, height].
      const bar = p.els.find((e) => e.matches(".hbar, .gbar, .limit"))?.getBoundingClientRect();
      if (bar) p.bar = [(bar.left - r.left) / k, (bar.top - r.top) / k, bar.width / k, bar.height / k];
      p.claims = [...new Set(figs.map((f) => f.dataset.claim))];
      p.spots = Object.fromEntries(figs.map((f) => {
        const b = f.getBoundingClientRect();
        return [f.dataset.claim, [(b.left - r.left + b.width / 2) / k, (b.top - r.top + b.height / 2) / k]];
      }).reverse());
    }
    this.all(0);
    this.hide();
  }

  takeApart(body) {
    const heads = HEADS[this.kind];
    if (WHOLE.has(this.kind)) {
      for (const e of body.querySelectorAll(heads)) this.pieces.push({ els: [e] });
      for (const e of body.querySelectorAll(".aside")) this.pieces.push({ els: [e], end: true });
      return;
    }
    let now = null;
    const ends = [];
    for (const e of body.children) {
      const own = Object.entries(NAMED).find(([, sel]) => e.matches(sel))?.[0];
      if (own) (this.named[own] ??= { els: [], claims: [] }).els.push(e);
      else if (e.matches(".take, .aside")) ends.push({ els: [e], end: true });
      else if (e.matches(ALONE) || (!now && !e.matches(heads))) (this.frame ??= { els: [], frame: true }).els.push(e);
      else if (e.matches(heads)) this.pieces.push((now = { els: [e] }));
      else now.els.push(e);
    }
    this.pieces.push(...ends);
  }

  place(x, y, k, alpha = 1, front = 0) {
    this.at = { x, y, k };
    this.box.style.cssText = `display:block;opacity:${alpha};transform:translate(${x}px,${y}px) scale(${k});z-index:${front}`;
  }

  hide() {
    this.box.style.display = "none";
  }

  /** A point on the page, on the stage. */
  spot(p) {
    return [this.at.x + p[0] * this.at.k, this.at.y + p[1] * this.at.k];
  }

  /** The piece a claim lands on first. */
  pieceOf(claim) {
    return this.pieces.find((p) => p.claims.includes(claim));
  }

  piece(i, p) {
    const q = typeof i === "number" ? this.pieces[i] : typeof i === "string" ? this.named[i] : i;
    if (q) for (const e of q.els) reveal(e, p);
  }

  /** Stand a piece back, or bring it forward again. */
  dim(i, alpha) {
    for (const e of this.pieces[i].els) e.style.opacity = String(alpha);
  }

  title(p) {
    for (const e of this.head) reveal(e, p);
  }

  all(p) {
    this.title(p);
    for (const e of this.foot) reveal(e, p);
    if (this.frame) this.piece(this.frame, p);
    for (const q of [...this.pieces, ...Object.values(this.named)]) this.piece(q, p);
  }

  /** Say something else where a figure stands (the count as it was, before it changed). */
  say(selector, text) {
    const e = this.el.querySelector(selector);
    if (e && e.textContent !== text) e.textContent = text;
  }
}

function reveal(e, p) {
  const s = e.style;
  const q = out(clamp(p));
  if (e.matches(".hbar, .gbar, .link, .base, .gline")) {
    s.transformOrigin = "0 50%";
    s.transform = `scaleX(${q})`;
    s.opacity = q > 0 ? "" : "0";
  } else if (e.matches(".col")) {
    s.transformOrigin = "50% 100%";
    s.transform = `scaleY(${q})`;
    s.opacity = q > 0 ? "" : "0";
  } else s.opacity = String(q);
}
