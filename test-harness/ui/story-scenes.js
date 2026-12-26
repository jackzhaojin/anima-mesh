// The scenes. Each is given its lines (with the moment every word is said)
// and the run, and returns what to draw at a time. Which claims, records and
// people are behind a page is the run's; what is written here is where they
// stand on the screen and the word they come in on.

import { GREEN, INK, RED, WHO, along, at, clamp, during, iconOf, lerp, pop } from "./story-kit.js";
import { bot, opening } from "./story-opening.js";
import { idea } from "./story-idea.js";
import { ending } from "./story-ending.js";
import { under } from "./story-under.js";

// ── the pages so far, along the top ────────────────────────────────────────

const SLOT = 0.034;
const SW = 1920 * SLOT;
const slotX = (n, count) => 960 - (count * (SW + 12) - 12) / 2 + (n - 1) * (SW + 12);
const slotY = 26;

/** The deck filling up: a place for each page, and the pages that are done. */
export function strip(w, s, t, under, alpha = 1) {
  const count = w.pages.size;
  const c = under.c;
  c.save();
  c.globalAlpha = 0.5 * alpha;
  c.strokeStyle = "#51627d";
  c.lineWidth = 2;
  for (let n = 1; n <= count; n++) {
    c.beginPath();
    c.roundRect(slotX(n, count), slotY, SW, 1080 * SLOT, 4);
    c.stroke();
  }
  c.restore();
  for (const n of w.doneBefore(s)) {
    const p = w.pages.get(n);
    if (n === s.page) continue;
    p.place(slotX(n, count), slotY, SLOT, alpha);
    p.all(1);
  }
}

/** Where the scene's page is: it comes up, stands at `rest`, and at the end goes to its place in the strip. */
export function stand(w, s, t, page, rest, leaveFor = 0.6) {
  const enter = at(t, 0, 0.75);
  const leave = at(t, s.dur - leaveFor, leaveFor);
  const [x, y, k] = rest;
  const n = page.slide.n;
  page.place(lerp(x, slotX(n, w.pages.size), leave), lerp(y + 70 * (1 - enter), slotY, leave), lerp(k * (0.94 + 0.06 * enter), SLOT, leave), enter);
  return 1 - at(t, s.dur - leaveFor - 0.1, 0.35);
}

// ── a page built from what is under it ─────────────────────────────────────

const STEP = { doc: 0, line: 0.3, why: 0.5, claim: 0.7, fly: 0.95, land: 1.45 };

/**
 * One page: each step brings in a claim with its records, on a word, and
 * lands it on the pieces of the page it holds up. Nora's stand on the left,
 * Priya's on the right and Tomas's below, always.
 */
function build(steps, opts = {}) {
  return (s, w) => {
    const page = w.pages.get(s.page);
    const all = steps.map((x) => {
      const claim = x.id ? w.claim(x.id) : null;
      const who = x.who ?? claim.owner;
      const recs = x.docs.map((d) => {
        const [name, label = ""] = [].concat(d);
        const id = claim?.records.find((r) => r.includes(name)) ?? w.model.records.find((r) => r.id.includes(name))?.id;
        if (!id) throw new Error(`${s.id}: no record ${name} under ${x.id}`);
        return { id, label, who: w.record(id)?.owner ?? "client", icon: iconOf(id) };
      });
      return { ...x, who, recs, side: x.side ?? { nora: "left", priya: "right", client: "left" }[who] ?? "below", t0: x.on(w, s), also: [...new Set(recs.map((r) => r.who))].filter((o) => o !== who && o !== "client" && o !== "team") };
    });
    // Places: one slot for each record, the claim level with the middle of its own.
    const spots = { left: [], right: [], below: [] };
    for (const x of all) spots[x.side].push(x);
    const [L, R, B] = [spots.left.length ? 456 : 60, spots.right.length ? 1464 : 1860, spots.below.length ? 700 : 1010];
    const K = Math.min((R - L) / 1920, (B - 112) / 1080, 0.74);
    const rest = [(L + R) / 2 - 960 * K, 112, K];
    const mid0 = rest[0] + 960 * K;
    const faces = [];
    for (const [side, whose] of [["left", "nora"], ["right", "priya"]]) {
      const mine = spots[side].findIndex((x) => x.who === whose);
      const FACE = mine >= 0 ? 1.12 : 0;
      const n = spots[side].reduce((a, x) => a + x.recs.length, 0) + (spots[side].length - 1) * 0.3 + FACE;
      const h = Math.min(158, 900 / Math.max(1, n));
      let y = Math.max(110, 560 - (h * n) / 2) + h / 2;
      for (const [i, x] of spots[side].entries()) {
        const X = side === "left" ? [82, 204, 332] : [1838, 1716, 1588];
        if (i === mine) {
          faces.push({ who: whose, t0: x.t0 - 0.25, at: [X[0], y - h * 0.1], size: Math.min(0.8, h / 190) });
          y += h * FACE;
        }
        x.recs.forEach((r, i) => (r.at = [X[0], y + i * h]));
        const mid = y + ((x.recs.length - 1) * h) / 2;
        x.why = [X[1], mid];
        x.at = [X[2], mid];
        x.size = Math.min(1, h / 150);
        y += h * (x.recs.length + 0.3);
      }
    }
    {
      const n = spots.below.reduce((a, x) => a + x.recs.length, 0);
      const gap = Math.min(215, 1180 / Math.max(1, n));
      let x0 = mid0 - (gap * n) / 2 + gap / 2;
      for (const x of spots.below) {
        x.recs.forEach((r, i) => (r.at = [x0 + i * gap, 992]));
        const mid = x0 + ((x.recs.length - 1) * gap) / 2;
        x.why = [mid, 878];
        x.at = [mid, 776];
        x.size = Math.min(1, gap / 190);
        x0 += gap * x.recs.length;
      }
    }
    if (spots.below.length) faces.push({ who: "tomas", t0: Math.min(...spots.below.map((x) => x.t0)) - 0.25, at: [Math.min(...spots.below.flatMap((x) => x.recs.map((r) => r.at[0]))) - 170, 930], size: 0.86 });
    const first = Math.min(...all.map((x) => x.t0));
    const landings = all.map((x) => x.t0 + STEP.land);

    return (t, under, over) => {
      strip(w, s, t, under);
      const show = stand(w, s, t, page, rest);
      page.title(at(t, opts.title ?? 0.45, 0.6));
      if (page.frame) page.piece(page.frame, at(t, Math.max(0.4, first), 0.6));
      for (const e of page.foot) e.style.opacity = String(at(t, Math.max(...landings) + 0.3, 0.6));
      const done = new Set();
      all.forEach((x, i) => (x.to ?? []).forEach((p, j) => {
        // The first claim to reach a piece brings it.
        if (!done.has(p)) page.piece(p, clamp((t - landings[i] - j * (x.beat ?? 0.12)) / 0.65));
        done.add(p);
      }));
      page.pieces.forEach((p, i) => done.has(i) || page.piece(i, at(t, Math.max(...landings) + 0.2, 0.6)));
      for (const n of Object.keys(page.named)) if (!done.has(n)) page.piece(n, at(t, Math.max(...landings) + 0.2, 0.6));
      if (opts.focus) {
        const [on, only, off] = opts.focus;
        const back = 0.72 * during(t, on(w, s) - 0.1, off(w, s) + 0.4, 0.5);
        if (back > 0) page.pieces.forEach((p, i) => only.includes(i) || t < landings[0] + 0.9 || p.end || page.dim(i, 1 - back));
      }
      if (show <= 0) return;
      over.c.save();
      over.c.globalAlpha = show;
      opts.extra?.(t, over, { s, w, page, rest });
      for (const f of faces) over.face(...f.at, { who: f.who, p: at(t, f.t0, 0.5, clamp), size: f.size });
      all.forEach((x, i) => {
        const dt = t - x.t0;
        if (dt < 0) return;
        const v = x.side === "below" ? "v" : "h";
        const col = WHO[x.who];
        const landed = at(t, landings[i] + 0.2, 0.8);
        x.recs.forEach((r, j) => {
          const from = v === "v" ? [r.at[0], r.at[1] - 44] : [r.at[0] + (x.side === "left" ? 40 : -40), r.at[1]];
          over.flow(from, x.why, { color: WHO[r.who], p: at(dt, STEP.line + j * 0.08, 0.35), t: t + j * 0.37, w: 4, sparks: 1, bend: v, alpha: 0.7 });
        });
        over.flow(x.why, x.at, { color: col, p: at(dt, STEP.why + 0.12, 0.25), t, w: 4, sparks: 0, bend: v });
        // From the claim to each figure it holds: a line, and a light that runs down it and lands.
        (x.to ?? []).slice(0, 4).forEach((p, j) => {
          const piece = typeof p === "string" ? page.named[p] : page.pieces[p];
          const end = page.spot(piece.spots?.[x.id] ?? piece.spot);
          const a = STEP.fly + j * (x.beat ?? 0.12);
          const start = v === "v" ? [x.at[0], x.at[1] - 40] : [x.at[0] + (x.side === "left" ? 56 : -56), x.at[1]];
          over.flow(start, end, { color: col, p: at(dt, a, 0.5), w: 5, sparks: 0, bend: v, alpha: lerp(0.8, 0.13, landed) });
          const u = clamp((dt - a) / 0.5);
          if (u > 0 && u < 1) {
            const [lx, ly] = along(start, end, u, v);
            over.c.save();
            over.c.shadowColor = col;
            over.c.shadowBlur = 40;
            over.c.fillStyle = "#fff";
            over.c.beginPath();
            over.c.arc(lx, ly, 13, 0, 7);
            over.c.fill();
            over.c.restore();
          }
          over.ring(...end, x.t0 + a + 0.48, t, col, 92, 0.65);
        });
        x.recs.forEach((r, j) => over.doc(...r.at, { who: r.who, icon: r.icon, label: r.label, side: v === "v" ? "right" : "below", p: at(dt, STEP.doc + j * 0.1, 0.45, clamp), size: 0.8 * x.size, lit: 0.6 }));
        over.why(...x.why, { p: at(dt, STEP.why, 0.4, clamp), size: 0.72 * x.size });
        over.claim(...x.at, { who: x.who, also: x.also, label: x.label, p: at(dt, STEP.claim, 0.5, clamp), size: 0.86 * x.size, fs: x.label.length > 8 ? 31 : x.label.length > 6 ? 36 : 42, lit: 0.7 + 0.3 * Math.sin(t * 3 + i) });
      });
      over.c.restore();
    };
  };
}

/** A page of rows: each is sent by the person whose claim holds it, one after another, and keeps their colour at its side. */
function rows(list, from, gap) {
  return (s, w) => {
    const page = w.pages.get(s.page);
    const seat = { nora: [170, 440], tomas: [960, 940], priya: [1750, 440] };
    return (t, under, over) => {
      strip(w, s, t, under);
      const show = stand(w, s, t, page, [327, 112, 0.66]);
      page.title(at(t, 0.35, 0.6));
      page.piece(0, at(t, 0.5, 0.6));
      const done = new Set([0]);
      list.forEach(([, row], i) => {
        done.add(row);
        page.piece(row, clamp((t - from - i * gap - 0.55) / 0.5));
      });
      const end = from + list.length * gap + 0.6;
      page.pieces.forEach((p, i) => done.has(i) || page.piece(i, at(t, end, 0.6)));
      for (const e of page.foot) e.style.opacity = String(at(t, end, 0.6));
      if (show <= 0) return;
      over.c.save();
      over.c.globalAlpha = show;
      list.forEach(([id, row], i) => {
        const claim = w.claim(id);
        const who = claim.owner;
        const a = from + i * gap;
        const y = page.spot(page.pieces[row].spot)[1];
        const x = page.at.x + (who === "priya" ? 1920 * page.at.k - 26 : 26);
        const [sx, sy] = seat[who];
        const start = who === "tomas" ? [sx, sy - 70] : [sx + (who === "nora" ? 66 : -66), sy];
        const u = clamp((t - a) / 0.6);
        over.flow(start, [x, y], { color: WHO[who], p: at(t, a, 0.55), w: 5, sparks: 0, bend: "h", alpha: lerp(0.85, 0.16, at(t, a + 0.8, 0.6)) });
        if (u > 0 && u < 1) {
          const [px, py] = along(start, [x, y], u, "h");
          over.about(px, py, 1, 1, () => {
            over.c.beginPath();
            over.c.arc(0, 0, 15, 0, 7);
            over.c.fillStyle = "#fff";
            over.c.shadowColor = WHO[who];
            over.c.shadowBlur = 40;
            over.c.fill();
          });
        }
        over.about(x, y, pop(at(t, a + 0.52, 0.35, clamp)), 1, () => {
          over.c.beginPath();
          over.c.arc(0, 0, 11, 0, 7);
          over.c.fillStyle = WHO[who];
          over.c.fill();
        });
        over.ring(x, y, a + 0.52, t, WHO[who], 80);
      });
      for (const who of new Set(list.map(([id]) => w.claim(id).owner))) {
        const mine = list.map(([id], i) => (w.claim(id).owner === who ? from + i * gap : -9));
        const beat = Math.max(...mine.map((a) => during(t, a - 0.1, a + 0.5, 0.2)));
        over.face(...seat[who], { who, p: at(t, 0.15, 0.5, clamp), size: 1.05 * (1 + 0.1 * beat), lit: 0.7 + beat });
      }
      over.c.restore();
    };
  };
}

const say = (id, word, off = 0, n = 0) => (w, s) => Math.max(0.35, w.cue(s, id, word, n) + off);
const L = -STEP.land; // land on the word

export const SCENES = {
  ...opening,
  ...idea,
  ...ending,
  ...under,

  site: build([
    { id: "C1", label: "1,140", docs: ["support-contract", "request-log"], on: say("p3a", "eleven hundred", -0.9), to: [0, 1, 2, 3, 4, 5, 6], beat: 0.09 },
    { id: "C2", label: "212", docs: ["request-log", "open-requests"], on: say("p3b", "dealer locator", L + 0.3), to: [1, 7], beat: 0.5 },
    { id: "A9", label: "first", docs: ["request-log", "words:"], on: say("p3b", "we build", -1.1), to: [8] },
  ], { focus: [say("p3b", "dealer locator"), [1], say("p3b", "we build")] }),

  count: build([
    { who: "client", label: "14,000", docs: ["inventory"], on: say("p4a", "fourteen", -0.9), to: [0] },
    { id: "C3", side: "left", label: "20,000", docs: ["regional-sites", "addendum"], on: say("p4a", "eleven", -0.5), to: [1, 2, 3], beat: 0.5 },
  ], {
    // The page is hers; the other two are not on it.
    extra: (t, over, { s, w, rest: [x, y, k] }) => {
      const t0 = w.cue(s, "p4b");
      const c = over.c;
      const p = at(t, t0 + 0.1, 1.1);
      if (p <= 0) return;
      c.save();
      c.lineWidth = 8;
      c.strokeStyle = WHO.nora;
      c.shadowColor = WHO.nora;
      c.shadowBlur = 34;
      const around = 2 * (1920 * k + 1080 * k);
      c.setLineDash([around * p, around]);
      c.beginPath();
      c.roundRect(x - 6, y - 6, 1920 * k + 12, 1080 * k + 12, 14);
      c.stroke();
      c.restore();
      const t3 = w.cue(s, "p4b", "all three");
      ["nora", "tomas", "priya"].forEach((who, i) => {
        const q = at(t, w.cue(s, "p4b", "A page") + i * 0.12, 0.5, clamp);
        const off = who === "nora" ? 0 : 0.78 * at(t, t3 - 0.2, 0.6);
        c.save();
        c.globalAlpha *= 1 - off;
        over.face(x + 960 * k + (i - 1) * 170, y + 1080 * k + 78, { who, p: q, size: 0.72, name: false });
        c.restore();
      });
    },
  }),

  proof: build([
    { id: "Q3", label: "“Yes”", docs: ["reference"], on: say("p5a", "said yes", L + 0.4), to: [0] },
    { id: "Q1", label: "3,900", docs: ["closeout"], on: say("p5a", "call me", -0.4), to: [1, 2, 3] },
  ]),

  plan: build([
    { id: "A3", label: "500", docs: ["content-log"], on: say("p6a", "Now", 0.2), to: [0] },
    { id: "A2", label: "18 + 12", docs: ["scripts", "words:"], on: say("p6a", "Eighteen", L + 0.5), to: [1, 2] },
    { id: "Q9", label: "30 weeks", docs: ["delivery-team", "rfp"], on: say("p6a", "twelve", L + 0.4), to: [3, "goal"], beat: 0.4 },
    { id: "C5", label: "5 people", docs: ["web-team"], on: say("p6a", "pages", 0.2), to: [4] },
    { id: "C4", label: "Mar - May", docs: ["year"], on: say("p6a", "March", L + 0.5), to: ["band"] },
  ]),

  /** Twelve weeks, and the thirteen that only somebody else's records could show. */
  race(s, w) {
    const page = w.pages.get(7);
    const c = (id, word, n) => w.cue(s, id, word, n);
    const t12 = c("p7a", "twelve");
    const tNora = c("p7a", "Nora");
    const tCheck = c("p7a", "checks");
    const tApprove = c("p7b", "approve");
    const t13 = c("p7b", "thirteen");
    const tNoWay = c("p7c", "Tomas");
    const tClaim = c("p7c", "claim");
    const tDealers = c("p7c", "dealers");
    const t9 = c("p7d", "nine");
    const tFits = c("p7d", "fits");
    return (t, under, over) => {
      strip(w, s, t, under);
      const turn = tApprove - 0.75;
      const plan = w.pages.get(6);
      const down = at(t, 0.05, 0.9);
      const away = at(t, turn - 0.2, 0.7);
      const slot = [slotX(6, w.pages.size), slotY, SLOT];
      const pk = lerp(lerp(slot[2], 0.625, down), slot[2], away);
      plan.place(lerp(lerp(slot[0], 560, down), slot[0], away), lerp(lerp(slot[1], 150, down), slot[1], away), pk, 1, 2);
      plan.all(1);
      const row = plan.pieces[3];
      const bar = [...plan.spot(row.bar), row.bar[2] * pk, row.bar[3] * pk];
      const show = t < turn ? 1 : 1 - at(t, s.dur - 0.7, 0.35);
      if (t >= turn) stand(w, { ...s, dur: s.dur - turn }, t - turn, page, [560, 150, 0.625]);
      else page.hide();
      page.title(at(t, tClaim + 0.7, 0.7));
      page.piece(page.frame, at(t, turn + 0.4, 0.6));
      page.piece("limit", at(t, turn + 0.4, 0.6));
      page.piece(0, clamp((t - t13 + 0.75) / 1.1));
      page.piece(1, clamp((t - t9 + 0.35) / 0.9));
      page.piece(2, at(t, tClaim + 0.6, 0.7));
      page.piece(3, at(t, tFits, 0.6));
      for (const e of page.foot) e.style.opacity = String(at(t, tFits, 0.6));
      if (show <= 0) return;
      over.c.save();
      over.c.globalAlpha = show;
      // Twelve weeks is a bar in the plan, and then the line on this page.
      const limBar = page.named.limit.bar;
      const lim = t < turn ? [bar[0] + bar[2] / 2, bar[1] + bar[3] / 2] : page.spot([limBar[0] + limBar[2] / 2, limBar[1] + limBar[3]]);
      const lit = during(t, t12 - 0.2, turn - 0.1, 0.5);
      if (lit > 0) {
        over.c.save();
        over.c.globalAlpha *= lit;
        over.c.lineWidth = 8;
        over.c.strokeStyle = WHO.tomas;
        over.c.shadowColor = WHO.tomas;
        over.c.shadowBlur = 36;
        over.c.beginPath();
        over.c.roundRect(bar[0] - 9, bar[1] - 9, bar[2] + 18, bar[3] + 18, 10);
        over.c.stroke();
        over.c.restore();
      }
      // Tomas and his twelve weeks.
      over.face(150, 900, { who: "tomas", p: at(t, c("p7a", "Tomas") - 0.1, 0.5, clamp) });
      over.flow([212, 900], [370, 900], { color: WHO.tomas, p: at(t, t12 - 0.5, 0.3), t, sparks: 1 });
      over.claim(470, 900, { who: "tomas", label: "12 weeks", p: at(t, t12 - 0.35, 0.5, clamp) });
      const joined = t < turn ? at(t, t12 - 0.1, 0.5) : at(t, turn + 0.7, 0.5);
      over.flow([580, 900], lim, { color: WHO.tomas, p: joined * (t < turn ? 1 - at(t, turn - 0.4, 0.35) : 1), t, sparks: 1, alpha: t < turn ? 0.8 : lerp(0.8, 0.35, at(t, turn + 1.4, 0.8)) });
      over.ring(...lim, t < turn ? t12 + 0.35 : turn + 1.1, t, WHO.tomas, 110);
      // Nora's records come over to look at it.
      over.face(150, 190, { who: "nora", p: at(t, tNora - 0.1, 0.5, clamp) });
      const docs = [["catalogue", 380], ["regional", 520]];
      const claim = [330, 640];
      docs.forEach(([name, y], i) => {
        const p = at(t, tCheck - 0.5 + i * 0.18, 0.5, clamp);
        const down = at(t, tApprove - 0.2 + i * 0.12, 0.7);
        over.flow([192, y], [claim[0] - 172, claim[1]], { color: WHO.nora, p: down, t: t + i * 0.4, sparks: 2 });
        over.doc(150, y, { who: "nora", icon: iconOf(name), p, size: 0.95 });
      });
      // Checking: a glass runs down the plan.
      const look = at(t, tCheck - 0.1, Math.max(1.2, turn - tCheck - 0.1));
      const [gx, gy] = [lerp(bar[0] - 330, bar[0] + bar[2] * 0.6, look), bar[1] + bar[3] / 2];
      if (look > 0 && look < 1) {
        over.c.save();
        over.c.globalAlpha *= clamp(Math.sin(look * Math.PI) * 2.2);
        over.c.lineWidth = 9;
        over.c.strokeStyle = WHO.nora;
        over.c.beginPath();
        over.c.arc(gx, gy, 62, 0, 7);
        over.c.moveTo(gx + 45, gy + 45);
        over.c.lineTo(gx + 88, gy + 88);
        over.c.stroke();
        over.c.restore();
        bot(over, gx + 126, gy + 124, { who: "nora", p: Math.sin(look * Math.PI) * 1.4, size: 1.05 });
      }
      over.why(claim[0] - 172, claim[1], { p: at(t, tApprove + 0.3, 0.4, clamp), size: 0.8 });
      const b0 = page.spot(page.pieces[0].spots.A10 ?? page.pieces[0].spot);
      const hot = Math.max(0, Math.sin((t - t13) * 7)) * during(t, t13, t13 + 2.2);
      over.flow([claim[0] - 146, claim[1]], [claim[0] - 100, claim[1]], { color: WHO.nora, p: at(t, t13 - 0.8, 0.3), sparks: 0 });
      over.claim(...claim, { who: "nora", label: "13 weeks", p: at(t, t13 - 0.75, 0.5, clamp), also: t > tClaim ? ["tomas"] : [], lit: 1 + hot });
      over.flow([claim[0] + 105, claim[1]], [b0[0] - 60, b0[1]], { color: WHO.nora, p: at(t, t13 - 0.45, 0.45), t, sparks: 1, alpha: lerp(0.85, 0.2, at(t, t13 + 1.6, 0.8)) });
      over.ring(...b0, t13, t, RED, 150, 0.9);
      over.ring(...b0, t13 + 0.4, t, RED, 190, 0.9);
      // He could not have seen it: the records are not in his brain.
      const no = during(t, tNoWay + 0.1, tClaim - 0.2);
      over.about(150, 780, 1, no, () => over.text("?", 0, 0, 86, { color: WHO.tomas, serif: true }));
      // It goes in as a claim of his, on her evidence.
      over.flow([claim[0], claim[1] + 44], [400, 856], { color: WHO.tomas, p: at(t, tClaim - 0.2, 0.5) * (1 - at(t, tClaim + 2, 0.6)), t, sparks: 2, bend: "v" });
      // The dealers take their own pages.
      const b1 = page.spot(page.pieces[1].spots.A10 ?? page.pieces[1].spot);
      for (let i = 0; i < 11; i++) {
        const p = at(t, tDealers - 0.2 + i * 0.07, 0.4, clamp);
        const go = at(t, t9 - 1 + i * 0.05, 0.6);
        if (p <= 0 || go >= 1) continue;
        over.about(lerp(790 + i * 74, b1[0], go), lerp(930, b1[1], go), pop(p) * lerp(1, 0.4, go), 1, () => {
          over.c.beginPath();
          over.c.arc(0, 0, 30, 0, 7);
          over.c.fillStyle = "#b9c3d3";
          over.c.fill();
          over.icon("pin", 0, 0, 38, INK, 2.2);
        });
      }
      over.ring(...b1, t9 - 0.1, t, GREEN, 170, 0.9);
      over.about(b1[0] + 120, b1[1], pop(at(t, tFits - 0.1, 0.5, clamp)), 1, () => tick(over, 34));
      over.c.restore();
    };
  },

  launch: build([
    { id: "A1", label: "3,900", docs: ["launch-procedure", "launch-day"], on: say("p8a", "thirty-nine", -0.8), to: [0] },
    { id: "A3", label: "500", docs: ["content-log"], on: say("p8a", "last launch", -0.2), to: [1] },
    { id: "C6", label: "11", docs: ["who-decides", "words:"], on: say("p8a", "every", -0.2), to: [2] },
  ]),

  team: build([
    { id: "Q4", label: "Tomas", docs: ["closeout", "words:"], on: say("p9a", "Who", -0.1), to: [0, 2] },
    { id: "C1", label: "1,140", docs: ["request-log"], on: say("p9a", "Who", 0.5), to: [1] },
    { id: "Q2", label: "10 + 6", docs: ["delivery-team"], on: say("p9a", "Ten", L + 0.6), to: [3, 4, 5], beat: 0.35 },
  ]),

  /** The price, worked out in front of you: records into claims, claims into bars. */
  price(s, w) {
    const page = w.pages.get(10);
    const c = (id, word, n) => w.cue(s, id, word, n);
    const K = 0.5;
    const PX = 912;
    const PY = 262;
    // The first bar.
    const tHours = c("p10b", "nineteen");
    const tEighty = c("p10b", "eighty");
    const tEach = c("p10b", "twenty-four");
    const tThree = c("p10c", "three hundred");
    const tDays = c("p10c", "nine hundred");
    const tRate = c("p10c", "Priya");
    const tSum = c("p10d");
    const tBar1 = c("p10d", "first");
    // The second.
    const t2 = c("p10e");
    const tDesk = c("p10e", "six hundred");
    const tEight = c("p10e", "one in eight");
    const tScript = c("p10e", "A script");
    const tBar2 = c("p10e", "second");
    // The rest, and the whole.
    const tRest = c("p10f");
    const tTotal = c("p10f", "one million");
    const tThreeP = c("p10g");
    const tDoc = c("p10g", "document");
    const land = (i) => page.spot(page.pieces[i].spot);
    const D = 1.12; // how large the sheets are here
    return (t, under, over) => {
      strip(w, s, t, under);
      const enter = at(t, 0, 0.9);
      const wide = at(t, tTotal - 0.7, 1.1);
      const leave = at(t, s.dur - 0.6, 0.6);
      const k = lerp(lerp(0.44, K, enter), 0.6, wide);
      page.place(lerp(lerp(PX, 384, wide), slotX(10, w.pages.size), leave), lerp(lerp(lerp(340, PY, enter), 96, wide), slotY, leave), lerp(k, SLOT, leave), enter);
      // The page as it ends up; then it comes apart to be worked out.
      const apart = at(t, c("p10a", "math") - 0.15, 0.8);
      const first = at(t, 0, 0.4) * (1 - apart);
      page.title(Math.max(first, at(t, tTotal + 0.2, 0.7)));
      page.piece(page.frame, Math.max(first, at(t, 0.5, 0.7)));
      // Which piece is which: four steps, the total, the takeaway, the line under it.
      const starts = [tBar1 - 0.1, tBar2 - 0.1, tRest + 0.15, tRest + 0.75, tTotal + 0.1];
      starts.forEach((a, n) => page.piece(n, Math.max(first, clamp((t - a) / 0.8))));
      page.piece(5, Math.max(first, at(t, tThreeP, 0.8)));
      page.piece(6, Math.max(first, at(t, tThreeP, 0.8)));
      for (const e of page.foot) e.style.opacity = String(Math.max(first, at(t, tThreeP, 0.8)));
      const [qx, qy] = land(4);
      // The question the page answers, until it does.
      over.about(qx, qy + 86, 1 + 0.05 * Math.sin(t * 2.6), Math.min(apart, 1 - at(t, tTotal - 0.9, 0.5)), () => over.text("€ ?", 0, 0, 92, { color: "#0a7a5c", serif: true }));

      // ── 1,920 hours / 80 -> 24 hours x 300 -> 900 days x 1,200 -> the first bar ──
      const a1 = 1 - at(t, t2 - 0.1, 0.6);
      if (a1 > 0) {
        over.c.save();
        over.c.globalAlpha = a1;
        over.c.translate(-60 * (1 - a1), 0);
        const X = 120;
        const [y1, y2, y7, y8, y3, y4] = [322, 474, 590, 702, 822, 958];
        const M = 690;
        over.face(X, 132, { who: "tomas", size: 0.9, p: at(t, c("p10b", "Tomas"), 0.6, clamp), name: true });
        over.flow([over.endOf(X, "1,920 h", D), y1], [462, y1], { color: WHO.tomas, p: at(t, tEighty + 0.2, 0.5), t, sparks: 1 });
        over.doc(X, y1, { who: "tomas", icon: "clock", label: "1,920 h", p: at(t, tHours, 0.6, clamp), size: D });
        over.why(488, y1, { sign: "÷", p: at(t, tEighty + 0.45, 0.5, clamp), size: 1.15 });
        // Eighty of them, counted under the sign.
        dots(over, 488, y1 + 84, 80, t, tEighty, WHO.tomas);
        over.flow([516, y1], [M - 80, y1], { color: WHO.tomas, p: at(t, tEach - 0.15, 0.4), t, sparks: 1 });
        over.claim(M, y1, { who: "tomas", label: "24 h", p: at(t, tEach, 0.6, clamp), size: 1.12 });
        over.doc(X, y2, { who: "client", icon: "grid", label: "300", p: at(t, tThree, 0.6, clamp), size: D });
        over.flow([over.endOf(X, "300", D), y2], [M - 30, y2], { color: WHO.client, p: at(t, tThree + 0.15, 0.35), t, sparks: 2 });
        over.flow([M, y1 + 46], [M, y2 - 28], { color: WHO.tomas, p: at(t, tThree + 0.1, 0.3), t, sparks: 1, bend: "v" });
        over.why(M, y2, { sign: "×", p: at(t, tThree + 0.35, 0.4, clamp), size: 1.05 });
        over.flow([M, y2 + 28], [M, y7 - 30], { color: WHO.tomas, p: at(t, tThree + 0.6, 0.25), t, sparks: 0, bend: "v" });
        over.claim(M, y7, { who: "tomas", label: "7,200 h", p: at(t, tThree + 0.7, 0.4, clamp), size: 0.74 });
        // A day of his is eight hours.
        over.doc(X, y8, { who: "tomas", icon: "person", label: "8 h", p: at(t, tThree + 0.85, 0.45, clamp), size: D * 0.92 });
        over.flow([over.endOf(X, "8 h", D * 0.92), y8], [M - 30, y8], { color: WHO.tomas, p: at(t, tThree + 1.05, 0.4), t, sparks: 1 });
        over.flow([M, y7 + 30], [M, y8 - 28], { color: WHO.tomas, p: at(t, tThree + 1.1, 0.25), t, sparks: 0, bend: "v" });
        over.why(M, y8, { sign: "÷", p: at(t, tDays - 0.4, 0.4, clamp), size: 1.05 });
        over.flow([M, y8 + 28], [M, y3 - 42], { color: WHO.tomas, p: at(t, tDays - 0.15, 0.3), t, sparks: 0, bend: "v" });
        over.claim(M, y3, { who: "tomas", label: "900 days", p: at(t, tDays, 0.6, clamp), size: 0.98 });
        over.doc(X, y4, { who: "priya", icon: "euro", label: "€1,200", p: at(t, tRate, 0.6, clamp), size: D });
        over.face(X + 420, y4 - 6, { who: "priya", p: at(t, tRate, 0.6, clamp), size: 0.62 });
        over.flow([X + 468, y4], [M - 30, y4], { color: WHO.priya, p: at(t, tSum - 0.55, 0.45), t, sparks: 1 });
        over.flow([over.endOf(X, "€1,200", D), y4], [X + 376, y4], { color: WHO.priya, p: at(t, tRate + 0.4, 0.4), sparks: 0 });
        over.flow([M, y3 + 42], [M, y4 - 30], { color: WHO.tomas, p: at(t, tSum - 0.5, 0.45), t, sparks: 1, bend: "v" });
        over.why(M, y4, { sign: "×", p: at(t, tSum - 0.25, 0.5, clamp), size: 1.15 });
        over.c.restore();
        // The number goes to the bar it is.
        const [lx, ly] = land(0);
        const p = at(t, tBar1 - 0.8, 0.85);
        const born = at(t, tSum - 0.05, 0.5, clamp);
        const [x, y] = along([M + 200, y4], [lx, ly + 120], p, "v");
        if (born > 0 && p < 1) over.claim(x, y, { who: "priya", also: ["tomas"], label: "1,080,000", p: born, size: lerp(1.15, 0.5, p) });
        over.ring(lx, ly + 100, tBar1, t, WHO.tomas, 170);
      }

      // ── one page in eight by hand -> the second bar ──
      const a2 = Math.min(at(t, t2 + 0.2, 0.5), 1 - at(t, tRest - 0.15, 0.55));
      if (a2 > 0) {
        over.c.save();
        over.c.globalAlpha = a2;
        const X = 120;
        const [y1, y2, y5] = [390, 660, 920];
        const H = 770;
        over.face(X, 180, { who: "nora", p: at(t, c("p10e", "Nora"), 0.6, clamp) });
        over.doc(X, y1, { who: "nora", icon: "pencil", label: "640", p: at(t, tDesk, 0.6, clamp), size: D });
        over.flow([over.endOf(X, "640", D), y1], [448, y1], { color: WHO.nora, p: at(t, tDesk + 0.5, 0.4), t, sparks: 1 });
        tally(over, 560, y1, t, tEight - 0.35);
        over.doc(X, y2, { who: "tomas", icon: "code", p: at(t, tScript, 0.6, clamp), size: D });
        over.about(X + 38, y2 + 46, pop(at(t, tScript + 0.45, 0.4, clamp)), 1, () => cross(over, 27));
        over.flow([560, y1 + 96], [560, y2 - 34], { color: WHO.nora, p: at(t, tScript + 0.7, 0.5), t, sparks: 1, bend: "v" });
        over.flow([X + 66, y2], [530, y2], { color: WHO.tomas, p: at(t, tScript + 0.7, 0.6), t, sparks: 2 });
        const hand = at(t, tScript + 1, 0.4, clamp);
        over.why(560, y2, { p: hand, size: 1.3 });
        over.icon("pencil", 560, y2, 36, INK, 2.4, hand);
        // So many days of that, at her rate.
        over.flow([596, y2], [H - 100, y2], { color: WHO.tomas, p: at(t, tScript + 1.35, 0.25), t, sparks: 0 });
        over.claim(H, y2, { who: "tomas", also: ["nora"], label: "250 days", p: at(t, tScript + 1.45, 0.4, clamp), size: 0.9, fs: 38 });
        over.doc(X, y5, { who: "priya", icon: "euro", label: "€800", p: at(t, tScript + 1.6, 0.4, clamp), size: D });
        over.flow([over.endOf(X, "€800", D), y5], [H - 32, y5], { color: WHO.priya, p: at(t, tScript + 1.8, 0.35), t, sparks: 1 });
        over.flow([H, y2 + 40], [H, y5 - 32], { color: WHO.tomas, p: at(t, tScript + 1.8, 0.35), t, sparks: 1, bend: "v" });
        over.why(H, y5, { sign: "×", p: at(t, tScript + 2, 0.4, clamp), size: 1.15 });
        over.c.restore();
        const [lx, ly] = land(1);
        const p = at(t, tBar2 - 0.8, 0.85);
        const born = at(t, tBar2 - 1.35, 0.4, clamp);
        const [x, y] = along([H + 190, y5], [lx, ly + 34], p, "v");
        if (born > 0 && p < 1) over.claim(x, y, { who: "priya", also: ["nora", "tomas"], label: "200,000", p: born, size: lerp(1.15, 0.5, p) });
        over.ring(lx, ly + 30, tBar2, t, WHO.nora, 140);
      }

      // ── the rest drops in, and the whole ──
      [2, 3].forEach((i) => {
        const [lx, ly] = land(i);
        const p = at(t, starts[i] - 0.45, 0.6);
        if (p > 0 && p < 1) over.claim(lerp(560, lx, p), lerp(560 + i * 60, ly, p), { who: "tomas", label: i === 2 ? "80,000" : "56,000", p: at(t, starts[i] - 0.5, 0.35, clamp), size: lerp(0.8, 0.4, p) });
        over.ring(lx, ly + 20, starts[i], t, WHO.tomas, 110);
      });
      const [tx, ty] = land(4);
      over.ring(tx, ty + 60, tTotal + 0.15, t, GREEN, 260, 1);
      const off = 1 - at(t, s.dur - 0.7, 0.35);
      for (const [who, x, a, icon] of [["tomas", 560, tThreeP + 0.1, "clock"], ["priya", 960, tThreeP + 0.35, "euro"], ["nora", 1360, tThreeP + 0.6, "pencil"]]) {
        const p = at(t, a, 0.7, clamp) * off;
        if (p <= 0) continue;
        const swap = at(t, tDoc - 0.35, 0.5);
        under.flow([x, 874], [tx, 706], { color: WHO[who], p: at(t, a + 0.25, 0.7) * off, t, w: 7, sparks: 3, bend: "v" });
        over.face(x, 930, { who, p: Math.min(p, 1 - swap), size: 1.05 });
        over.doc(x, 956, { who, icon, p: Math.min(p, swap), size: 1.15 });
      }
    };
  },

  fair: build([
    { id: "Q6", label: "3 jobs", docs: ["award"], on: say("p11a", "three jobs", L + 0.5), to: [0, 1, 3], beat: 0.18 },
    { id: "Q8", label: "€1,416,000", docs: ["rate-card"], on: say("p11a", "lands", L + 0.4), to: [2] },
    { id: "C3", label: "20,000", docs: ["regional"], on: say("p11a", "lands", L + 0.7), to: [2] },
  ]),

  asks: rows([["C3", 1], ["A1", 2], ["Q9", 3], ["Q8", 4], ["Q2", 5], ["A10", 6], ["A8", 7], ["Q4", 8]], 0.5, 0.42),

  needs: rows([["A10", 1], ["A8", 2], ["A5", 3], ["Q9", 4]], 0.5, 0.75),

  /** The summary only says what the other pages hold: each of them sends it a line. */
  summary(s, w) {
    const page = w.pages.get(2);
    const t0 = w.cue(s, "p2a", "goes in");
    const from = [[4, 0], [10, 1], [6, 2], [3, 3], [5, 4], [6, 5], [7, 6]];
    return (t, under, over) => {
      strip(w, s, t, under);
      const show = stand(w, s, t, page, [360, 210, 0.625]);
      page.title(at(t, 0.5, 0.6));
      from.forEach(([n, piece], i) => {
        const a = t0 + i * 0.42;
        page.piece(piece, clamp((t - a - 0.62) / 0.6));
        const start = [slotX(n, w.pages.size) + SW / 2, slotY + 1080 * SLOT];
        const end = page.spot(page.pieces[piece].spot);
        const u = clamp((t - a) / 0.65);
        if (show <= 0 || u <= 0) return;
        over.c.save();
        over.c.globalAlpha = show;
        over.flow(start, end, { color: GREEN, p: at(t, a, 0.6), w: 5, sparks: 0, bend: "v", alpha: lerp(0.9, 0.12, at(t, a + 0.9, 0.7)) });
        if (u < 1) {
          const [x, y] = along(start, end, u, "v");
          const k = 0.032;
          over.c.fillStyle = "#fff";
          over.c.shadowColor = GREEN;
          over.c.shadowBlur = 40;
          over.c.beginPath();
          over.c.roundRect(x - 960 * k, y - 540 * k, 1920 * k, 1080 * k, 6);
          over.c.fill();
        }
        over.ring(...end, a + 0.62, t, GREEN, 110);
        over.c.restore();
      });
      for (const e of page.foot) e.style.opacity = String(at(t, t0 + 3.4, 0.6));
    };
  },

  /** Three people, three signatures. An agent's bounces off. */
  sign(s, w) {
    const page = w.pages.get(13);
    const t0 = w.cue(s, "p13a", "Each");
    const tBot = w.cue(s, "p13a", "an agent");
    const order = w.model.signed.map((x) => x.id);
    return (t, under, over) => {
      strip(w, s, t, under);
      const show = stand(w, s, t, page, [300, 118, 0.6875]);
      page.title(at(t, 0.5, 0.6));
      order.forEach((who, i) => page.piece(i, at(t, 0.8 + i * 0.25, 0.6)));
      for (const e of page.foot) e.style.opacity = String(at(t, tBot, 0.6));
      if (show <= 0) return;
      over.c.save();
      over.c.globalAlpha = show;
      order.forEach((who, i) => {
        const [x, y] = page.spot(page.pieces[i].spot);
        const a = t0 + i * 0.55;
        signature(over, x - 60, y + 250, clamp((t - a) / 0.9), WHO[who], i);
        over.about(x + 130, y + 240, pop(at(t, a + 0.85, 0.4, clamp)), 1, () => tick(over, 26));
        over.face(x, 960, { who, p: at(t, a - 0.35, 0.45, clamp), size: 0.86 });
        over.flow([x, 902], [x, 866], { color: WHO[who], p: at(t, a - 0.1, 0.4), t, sparks: 1, bend: "v", alpha: 0.6 });
      });
      // The agent has a go.
      const go = clamp((t - tBot) / 0.55);
      const back = clamp((t - tBot - 0.55) / 0.7);
      if (go > 0) {
        const wall = 1660;
        const x = back > 0 ? lerp(wall, 1790, 1 - (1 - back) ** 2) : lerp(1990, wall, go * go);
        over.about(x, 500 + 90 * back * back, 1.25, 1 - at(t, tBot + 1.7, 0.5), () => {
          over.c.rotate(back * 0.7);
          over.c.beginPath();
          over.c.roundRect(-46, -46, 92, 92, 24);
          over.c.fillStyle = "#6b7a92";
          over.c.fill();
          over.icon("bot", 0, 0, 64, "#fff", 2);
        });
        over.ring(wall - 40, 500, tBot + 0.52, t, RED, 150, 0.8);
        over.about(wall - 50, 500, pop(at(t, tBot + 0.55, 0.35, clamp)), 1 - at(t, tBot + 1.9, 0.5), () => cross(over, 34));
      }
      over.c.restore();
    };
  },
};

// ── small marks ────────────────────────────────────────────────────────────

export function tick(pen, r) {
  const c = pen.c;
  c.beginPath();
  c.arc(0, 0, r, 0, 7);
  c.fillStyle = GREEN;
  c.shadowColor = GREEN;
  c.shadowBlur = 24;
  c.fill();
  c.shadowBlur = 0;
  pen.icon("check", 0, 0, r * 1.45, INK, 3.2);
}

export function cross(pen, r) {
  const c = pen.c;
  c.beginPath();
  c.arc(0, 0, r, 0, 7);
  c.fillStyle = RED;
  c.shadowColor = RED;
  c.shadowBlur = 24;
  c.fill();
  c.shadowBlur = 0;
  pen.text("✕", 0, r * 0.06, r * 1.15);
}

/** A name being written: loops, different for each person. */
function signature(pen, x, y, p, color, seed) {
  if (p <= 0) return;
  const c = pen.c;
  c.save();
  c.lineWidth = 6;
  c.lineCap = c.lineJoin = "round";
  c.strokeStyle = color;
  c.beginPath();
  const n = 90;
  for (let i = 0; i <= n * p; i++) {
    const u = i / n;
    const a = u * (22 + seed * 3);
    const px = x - 70 + u * 190 + Math.cos(a) * (10 - u * 6);
    const py = y + Math.sin(a) * (30 - u * 20) * (0.7 + 0.3 * Math.sin(seed * 2 + u * 9)) - u * 12;
    if (i) c.lineTo(px, py);
    else c.moveTo(px, py);
  }
  c.stroke();
  c.restore();
}

/** So many of something, as a field of dots. */
function dots(pen, x, y, n, t, t0, color) {
  const c = pen.c;
  const cols = 20;
  c.save();
  const base = c.globalAlpha;
  c.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const p = at(t, t0 + i * 0.008, 0.25, clamp);
    if (p <= 0) continue;
    c.globalAlpha = 0.85 * p * base;
    c.beginPath();
    c.arc(x + ((i % cols) - (cols - 1) / 2) * 11, y + Math.floor(i / cols) * 13, 3.6 * pop(p), 0, 7);
    c.fill();
  }
  c.restore();
}

/** Eight little pages, and the one that was built by hand. */
function tally(pen, x, y, t, t0) {
  for (let i = 0; i < 8; i++) {
    const p = at(t, t0 - 0.5 + i * 0.05, 0.35, clamp);
    const hand = i === 5;
    const lit = hand ? at(t, t0 + 0.35, 0.4) : 0;
    pen.about(x - 66 + (i % 4) * 50, y - 34 + Math.floor(i / 4) * 66, pop(p) * (1 + lit * 0.28), clamp(p * 2), () => {
      const c = pen.c;
      c.beginPath();
      c.roundRect(-18, -25, 36, 50, 5);
      c.fillStyle = hand && lit > 0 ? WHO.nora : "#334156";
      c.shadowColor = WHO.nora;
      c.shadowBlur = 34 * lit;
      c.fill();
      c.shadowBlur = 0;
      if (lit > 0.3) pen.icon("pencil", 0, 0, 28, INK, 2.6);
    });
  }
}
