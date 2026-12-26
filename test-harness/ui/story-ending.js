// What does not get in, the whole map, a change running through it, the deck
// as the client gets it, and what in all this ran and what is made up.

import { FIRST, GREEN, INK, RED, WHO, along, at, bezier, clamp, during, iconOf, io, lerp, out, pop, rnd } from "./story-kit.js";
import { HOLDS, bot, brain } from "./story-opening.js";
import { tick } from "./story-scenes.js";
import { DECK_END, DECK_LEAD } from "./talk.js";

const PEOPLE = ["nora", "tomas", "priya"];
const picture = Object.assign(new Image(), { src: "/ui/models-deck.jpg" });
await picture.decode().catch(() => {});

// ── the map ────────────────────────────────────────────────────────────────

export const PK = 0.074;
export const PW = 1920 * PK;
export const PH = 1080 * PK;
let mapped = null;

/** Every page in the middle, every claim round it, every record outside; each person keeps a side. */
export function layout(w) {
  if (mapped) return mapped;
  const { model } = w;
  const pages = new Map(model.slides.map((s, i) => [s.n, [960 + ((i % 5) - 2) * (PW + 22) + (i >= 10 ? (PW + 22) / 2 : 0), 540 + (Math.floor(i / 5) - 1) * (PH + 24)]]));
  const span = { nora: [2.56, 3.86], priya: [-0.72, 0.58], tomas: [0.95, 2.19], client: [-1.95, -1.2] };
  const place = (list, rx, ry, spread = 1) => {
    const out = new Map();
    for (const [who, [a, b]] of Object.entries(span)) {
      const mine = list.filter((x) => x.owner === who);
      mine.forEach((x, i) => {
        const mid = (a + b) / 2;
        const th = mine.length === 1 ? mid : mid + ((b - a) * spread * (i / (mine.length - 1) - 0.5));
        out.set(x.id, [960 + Math.cos(th) * rx, 540 + Math.sin(th) * ry]);
      });
    }
    return out;
  };
  const claims = place(model.claims, 640, 330);
  const recs = model.records.map((r) => ({ id: r.id, owner: r.owner === "team" ? "client" : r.owner }));
  const records = place(recs, 860, 474, 1.06);
  return (mapped = { pages, claims, records });
}

/** How far each record, claim and page is lit: `lit(kind, id)` gives 0 to 1, `hot` colours it. */
export function drawMap(w, pen, t, { grow = 1, dim = () => 1, color = () => null }) {
  const m = layout(w);
  const { model } = w;
  const g = (a, b) => io(clamp((grow - a) / (b - a)));
  const c = pen.c;
  for (const cl of model.claims) {
    const to = m.claims.get(cl.id);
    for (const r of cl.records) {
      const from = m.records.get(r);
      if (from) pen.flow(from, to, { color: color("edge", r, cl.id) ?? WHO[model.records.find((x) => x.id === r).owner], p: g(0.64, 0.95), t: t * 0.6 + rnd(cl.id.length + from[1]), w: 2.4, sparks: 1, alpha: 0.5 * Math.min(dim("record", r), dim("claim", cl.id)), bend: "h" });
    }
    for (const u of cl.uses) if (m.claims.get(u)) pen.flow(m.claims.get(u), to, { color: WHO[cl.owner], p: g(0.45, 0.7), w: 2, sparks: 0, alpha: 0.22 * dim("claim", cl.id), bend: "v" });
  }
  for (const s of model.slides) {
    if (s.exhibit.kind === "signed") continue;
    const end = m.pages.get(s.n);
    for (const id of s.claims) {
      const from = m.claims.get(id);
      pen.flow(from, end, { color: color("edge", id, s.n) ?? WHO[w.claim(id).owner], p: g(0.2, 0.55), t: t * 0.5 + s.n * 0.13, w: 2.4, sparks: 1, alpha: 0.42 * Math.min(dim("claim", id), dim("page", s.n)), bend: "h" });
    }
  }
  for (const r of model.records) {
    const [x, y] = m.records.get(r.id);
    c.save();
    c.globalAlpha = dim("record", r.id);
    pen.doc(x, y, { who: r.owner, icon: iconOf(r.id), p: g(0.45, 0.7), size: 0.5, lit: 0.5, color: color("record", r.id) ?? undefined });
    c.restore();
  }
  for (const cl of model.claims) {
    const [x, y] = m.claims.get(cl.id);
    pen.about(x, y, pop(g(0.3, 0.6)), dim("claim", cl.id), () => {
      c.beginPath();
      c.arc(0, 0, 19, 0, 7);
      c.fillStyle = color("claim", cl.id) ?? WHO[cl.owner];
      c.shadowColor = c.fillStyle;
      c.shadowBlur = 22;
      c.fill();
    });
  }
}

// Where to find it, and the same as a code for a phone (version 3, level M): 1 is dark.
export const REPO = { url: "https://github.com/jackzhaojin/anima-mesh", rows: [
  "11111110111010101010001111111",
  "10000010010000101100101000001",
  "10111010101101011100101011101",
  "10111010011001100110001011101",
  "10111010000110100000001011101",
  "10000010101000101100101000001",
  "11111110101010101010101111111",
  "00000000010110101000000000000",
  "10100011000110001001100100101",
  "10111000010110011101111100011",
  "10011010100111010111101111101",
  "11110000100010100001010011000",
  "00111011110100001000101100001",
  "00000100011010111001101100011",
  "11111010111010111111011110001",
  "10100100010100111011101100000",
  "11000110001100001000111000001",
  "01111001011001011101001100111",
  "11110010110101110001000011001",
  "00010001100110000010101010000",
  "11011110110011111000111111010",
  "00000000110110011100100011101",
  "11111110110001110010101010001",
  "10000010000010011001100010010",
  "10111010000001101001111111010",
  "10111010001100010101110011101",
  "10111010110010011110010010011",
  "10000010011011111010100111000",
  "11111110101111101000100011001"
] };

/** The code on its white card, once: whole pixels for every module, and the four modules of nothing a reader needs round it. */
const MODULE = 16;
const CARD = (REPO.rows.length + 8) * MODULE;
const code = Object.assign(document.createElement("canvas"), { width: CARD, height: CARD });
{
  const c = code.getContext("2d");
  c.fillStyle = "#fff";
  c.fillRect(0, 0, CARD, CARD);
  c.fillStyle = "#0a0d12";
  REPO.rows.forEach((row, y) => [...row].forEach((m, x) => m === "1" && c.fillRect((x + 4) * MODULE, (y + 4) * MODULE, MODULE, MODULE)));
}

export const ending = {
  /** An invented number has nothing under it; a private record does not leave its brain. */
  gate(s, w) {
    const c = (id, word, n) => w.cue(s, id, word, n);
    const tWrites = c("gate1", "writes");
    const tForty = c("gate1", "forty");
    const tNothing = c("gate1", "Nothing");
    const tKick = c("gate1", "kicked");
    const t2 = c("gate2");
    const tPay = c("gate2", "pay");
    const page = w.pages.get(10);
    return (t, under, over) => {
      const pen = over;
      const cx = pen.c;
      const gone = at(t, s.dur - 0.5, 0.45);
      const second = at(t, t2 - 0.25, 0.8);
      page.place(lerp(960 - 960 * 0.42, 130, second), 300, 0.42, 1 - gone);
      page.all(1);
      const P = [lerp(960, 533, second), 527];
      cx.save();
      cx.globalAlpha = 1 - gone;
      // The edge of what the team shares.
      const flash = during(t, tKick - 0.05, tKick + 0.9, 0.2) + during(t, tPay + 0.55, tPay + 1.5, 0.2);
      cx.lineWidth = 6 + 6 * flash;
      cx.strokeStyle = flash > 0.05 ? RED : "#ffffff66";
      cx.shadowColor = cx.strokeStyle;
      cx.shadowBlur = 26 + 40 * flash;
      cx.setLineDash([2, 18]);
      cx.lineDashOffset = -t * 16;
      cx.lineCap = "round";
      cx.beginPath();
      cx.ellipse(P[0], P[1], 520, 350, 0, 0, 7);
      cx.stroke();
      cx.setLineDash([]);
      cx.shadowBlur = 0;
      // "Save forty percent."
      if (second < 1) {
        cx.globalAlpha = (1 - second) * (1 - gone);
        const B = [1700, 230];
        bot(pen, ...B, { who: "client", p: at(t, 0.3, 0.5, clamp), size: 1.5, wob: t > tWrites && t < tForty ? Math.sin(t * 24) * 0.08 : 0 });
        // It is writing: line after line on a sheet of its own.
        const wrote = at(t, 0.7, 0.5, clamp) * (1 - at(t, tForty - 0.1, 0.4));
        pen.about(B[0] - 172, B[1] + 34, pop(wrote), wrote, () => {
          cx.beginPath();
          cx.roundRect(-74, -92, 148, 184, 10);
          cx.fillStyle = "#e9edf3";
          cx.fill();
          cx.fillStyle = "#93a3b8";
          for (let i = 0; i < 9; i++) cx.fillRect(-56, -72 + i * 17, (i % 3 === 2 ? 70 : 112) * clamp((t - 0.95 - i * 0.42) / 0.4), 7);
        });
        const born = at(t, tForty - 0.25, 0.5, clamp);
        const fly = at(t, tForty + 0.35, 0.9);
        const hang = [1492, 560];
        const [hx, hy] = along([B[0] - 60, B[1] + 50], hang, fly, "v");
        const kick = clamp((t - tKick) / 1.3);
        const x = hx + 420 * kick;
        const y = hy + (kick > 0 ? -260 * kick + 1150 * kick * kick : 0);
        // It reaches for something to stand on.
        for (let i = 0; i < 5; i++) {
          const q = at(t, tNothing - 0.2 + i * 0.12, 0.55) * (1 - clamp(kick * 4));
          const tip = [hang[0] - 180 + i * 90, 900 + (i % 2) * 40];
          pen.flow([hang[0], hang[1] + 60], tip, { color: "#8fa0b8", p: q, sparks: 0, dash: true, bend: "v", w: 6 });
          if (q >= 1) pen.text("?", tip[0], tip[1] + 44, 56, { color: "#8fa0b8", serif: true });
        }
        pen.about(x, y, 1.5 * pop(born), 1, () => {
          cx.rotate(kick * 5 + (kick > 0 ? 0 : Math.sin(t * 9) * 0.03 * at(t, tNothing, 0.3)));
          pen.claim(0, 0, { who: "client", label: "40%", p: 1, color: kick > 0 ? RED : "#8fa0b8" });
        });
        pen.ring(hang[0], hang[1], tKick, t, RED, 230, 0.9);
      }
      // Priya's pay.
      if (second > 0) {
        cx.globalAlpha = second * (1 - gone);
        const C = [1530, 527];
        brain(pen, ...C, { who: "priya", t, p: second, r: 230, docs: [null, ...HOLDS.priya.slice(1)], reading: 0, name: false });
        const go = clamp((t - tPay + 0.05) / 0.62);
        const back = clamp((t - tPay - 0.62) / 0.75);
        const wall = P[0] + 520 + 48;
        const home = [C[0], C[1] - 150];
        const x = back > 0 ? lerp(wall, home[0], out(back)) : lerp(home[0], wall, io(go));
        const y = back > 0 ? lerp(P[1], home[1], out(back)) - Math.sin(back * Math.PI) * 60 : lerp(home[1], P[1], io(go));
        pen.doc(x, y, { who: "priya", icon: "euro", p: at(t, tPay - 0.75, 0.5, clamp), size: 0.86, color: go >= 1 && back < 0.35 ? RED : undefined });
        pen.ring(wall - 40, P[1], tPay + 0.58, t, RED, 180, 0.9);
        const lock = at(t, c("gate2", "That's hers"), 0.5, clamp);
        pen.about(x + 44, y + 50, pop(lock), 1, () => {
          cx.beginPath();
          cx.arc(0, 0, 36, 0, 7);
          cx.fillStyle = WHO.priya;
          cx.shadowColor = WHO.priya;
          cx.shadowBlur = 26;
          cx.fill();
          cx.shadowBlur = 0;
          pen.icon("lock", 0, -2, 44, INK, 2.3);
        });
      }
      cx.restore();
    };
  },

  /** Pull back from the pages to everything under them. */
  map(s, w) {
    const tPage = w.cue(s, "map1", "Every page");
    const tClaim = w.cue(s, "map1", "every claim");
    const tRecord = w.cue(s, "map1", "every record");
    return (t, under, over) => {
      const m = layout(w);
      const gather = at(t, 0.1, Math.max(0.9, tPage - 0.2));
      // The pages fill the screen, then stand back for what is under them.
      const near = lerp(2.15, 1, at(t, tClaim - 0.75, 1.1));
      const count = w.pages.size;
      for (const [n, p] of w.pages) {
        const [x, y] = m.pages.get(n).map((v, i) => [960, 540][i] + (v - [960, 540][i]) * near);
        const k = 0.034;
        const sx = 960 - (count * (1920 * k + 12) - 12) / 2 + (n - 1) * (1920 * k + 12);
        p.place(lerp(sx, x - (PW * near) / 2, gather), lerp(26, y - (PH * near) / 2, gather), lerp(k, PK * near, gather));
        p.all(1);
      }
      const grow = t < tClaim ? 0.55 * at(t, tClaim - 0.5, 1) : 0.6 + 0.4 * at(t, tRecord - 0.35, 1.2);
      drawMap(w, under, t, { grow: Math.max(0.55 * at(t, tClaim - 0.5, 1), t >= tClaim ? grow : 0) });
    };
  },

  /** One record changes; it runs down one claim to two pages, and they catch up. */
  change(s, w) {
    const c = (id, word, n) => w.cue(s, id, word, n);
    const { change } = w.model;
    const rec = change.record;
    const claim = w.model.claims.find((x) => x.owner === "nora" && x.records.includes(rec)).id;
    const tRec = c("chg1", "one of Nora");
    const tWas = c("chg1", "Twenty-three");
    const tNow = c("chg1", "twenty-seven");
    const tWatch = c("chg2", "watch");
    const tClaim = c("chg2", "One claim");
    const tTwo = c("chg2", "two pages");
    const tOther = c("chg2", "The other");
    const tUp = c("chg3", "updates");
    const tSign = c("chg3", "signs");
    const tCatch = c("chg3", "the page");
    const page = w.pages.get(change.redone[0]);
    return (t, under, over) => {
      const m = layout(w);
      const cx = over.c;
      const R = m.records.get(rec);
      const C = m.claims.get(claim);
      const focus = at(t, tRec - 0.2, 0.7);
      const fixed = at(t, tCatch, 0.6);
      const lift = at(t, tUp - 0.4, 0.9);
      const calm = at(t, tOther - 0.1, 0.6);
      const isPage = (n) => change.pages.includes(n);
      const dim = (kind, id) => {
        const mine = (kind === "record" && id === rec) || (kind === "claim" && id === claim) || (kind === "page" && isPage(id));
        return mine ? 1 : lerp(1, 0.2, focus);
      };
      const tone = fixed > 0.5 ? GREEN : RED;
      drawMap(w, under, t, { dim, color: (kind, id) => (kind === "record" && id === rec && t > tNow - 0.1 ? tone : kind === "claim" && id === claim && t > tClaim - 0.2 ? (t > tSign ? GREEN : RED) : null) });
      for (const [n, p] of w.pages) {
        const [x, y] = m.pages.get(n);
        if (p === page && lift > 0) continue;
        p.place(x - PW / 2, y - PH / 2, PK, isPage(n) ? 1 : lerp(1, 0.4 + 0.35 * calm, focus));
        p.all(1);
      }
      const frame = (n, col, a) => {
        const [x, y] = m.pages.get(n);
        cx.save();
        cx.globalAlpha = a;
        cx.lineWidth = 7;
        cx.strokeStyle = col;
        cx.shadowColor = col;
        cx.shadowBlur = 30;
        cx.beginPath();
        cx.roundRect(x - PW / 2 - 5, y - PH / 2 - 5, PW + 10, PH + 10, 7);
        cx.stroke();
        cx.restore();
      };
      // The record, up close.
      const big = during(t, tRec, tWatch + 0.5, 0.45);
      if (big > 0) {
        const at0 = [lerp(R[0], 430, big), lerp(R[1], 540, big)];
        over.about(...at0, lerp(0.4, 1, big), big, () => {
          cx.beginPath();
          cx.roundRect(-250, -170, 500, 340, 26);
          cx.fillStyle = "#101824f5";
          cx.fill();
          cx.lineWidth = 6;
          cx.strokeStyle = t > tNow - 0.1 ? RED : WHO.nora;
          cx.shadowColor = cx.strokeStyle;
          cx.shadowBlur = 40;
          cx.stroke();
          cx.shadowBlur = 0;
          over.icon("mail", -130, 0, 150, WHO.nora, 1.6);
          const flip = at(t, tNow - 0.25, 0.45);
          over.text(change.was, 105, -flip * 150, 170, { serif: true, alpha: at(t, tWas - 0.2, 0.3) * (1 - flip) });
          over.text(change.now, 105, (1 - flip) * 150, 170, { serif: true, alpha: flip, color: "#ffd27a" });
        });
      }
      // The pulse: record, claim, two pages.
      const run = (a, b, t0, d, bend = "h") => {
        const u = clamp((t - t0) / d);
        if (u <= 0) return;
        over.flow(a, b, { color: tone, p: u, w: 8, sparks: u >= 1 ? 2 : 0, t, alpha: 0.95, bend });
        if (u < 1) {
          const [x, y] = bezier(a, b, bend)(u);
          cx.save();
          cx.fillStyle = "#fff";
          cx.shadowColor = RED;
          cx.shadowBlur = 50;
          cx.beginPath();
          cx.arc(x, y, 16, 0, 7);
          cx.fill();
          cx.restore();
        }
      };
      run(R, C, tWatch + 0.1, Math.max(0.5, tClaim - tWatch - 0.2));
      over.ring(...C, tClaim - 0.1, t, RED, 130);
      change.pages.forEach((n, i) => {
        const e = m.pages.get(n);
        run(C, e, tClaim + 0.25, Math.max(0.5, tTwo - tClaim - 0.2 + i * 0.12));
        const hit = at(t, tTwo + i * 0.14, 0.3);
        if (!(page.slide.n === n && lift > 0)) frame(n, t > tCatch ? GREEN : RED, hit * (0.75 + 0.25 * Math.sin(t * 7)));
        over.ring(...e, tTwo + i * 0.14, t, RED, 170);
      });
      // She updates it and signs; the page comes up and its number turns over.
      if (lift > 0) {
        over.face(R[0] + 20, R[1] + (R[1] < 540 ? 130 : -130), { who: "nora", p: at(t, tUp - 0.2, 0.5, clamp), size: 0.9, name: false });
        over.about(C[0], C[1] - 34, pop(at(t, tSign, 0.4, clamp)), 1, () => tick(over, 24));
        const k = lerp(PK, 0.44, lift);
        const [x, y] = m.pages.get(page.slide.n);
        const to = [lerp(x, 1440, lift), lerp(y, 786, lift)];
        cx.save();
        cx.globalAlpha = lift;
        cx.fillStyle = "#ffffff2b";
        cx.fillRect(x - PW / 2, y - PH / 2, PW, PH);
        cx.restore();
        frame(page.slide.n, t > tCatch ? GREEN : RED, lift);
        under.flow([x + PW / 2, y + PH / 2], [to[0] - 700 * k, to[1] - 540 * k], { color: tone, p: lift, w: 7, sparks: 2, t, bend: "v" });
        page.place(to[0] - 960 * k, to[1] - 540 * k, k, 1, 5);
        page.all(1);
        const flip = at(t, tCatch - 0.05, 0.5);
        page.say(".take .v .fig", flip > 0.5 ? change.now : change.was);
        const v = page.spot(page.pieces.find((q) => q.els[0].matches(".take")).spot);
        const col = flip > 0.5 ? GREEN : RED;
        cx.save();
        cx.globalAlpha = at(t, tUp + 0.3, 0.4);
        cx.lineWidth = 9;
        cx.strokeStyle = col;
        cx.shadowColor = col;
        cx.shadowBlur = 40;
        cx.beginPath();
        cx.roundRect(v[0] - 88, v[1] - 58, 176, 118, 18);
        cx.stroke();
        cx.restore();
        over.ring(...v, tCatch + 0.1, t, GREEN, 260, 1);
      }
    };
  },

  /** The deck, page by page, as the client sees it. */
  deck(s, w) {
    const order = [...w.pages.keys()].sort((a, b) => a - b);
    const lead = DECK_LEAD;
    const each = (s.dur - lead - DECK_END) / order.length;
    return (t) => {
      const { change } = w.model;
      w.pages.get(change.redone[0]).say(".take .v .fig", change.now);
      const u = clamp((t - lead) / each, 0, order.length - 0.001);
      const i = Math.floor(u);
      const into = clamp((u - i) * each / 0.45);
      const start = at(t, 0, 0.9);
      const end = at(t, s.dur - 0.9, 0.8);
      const k = lerp(lerp(0.62, 1, start), 0.36, end);
      const turn = (n, dx, a) => {
        const p = w.pages.get(order[n]);
        p.place(960 - 960 * k + dx, 540 - 540 * k, k, a, n + 1);
        p.all(1);
      };
      for (const n of order) w.pages.get(n).hide();
      if (i > 0 && into < 1) {
        turn(i - 1, -520 * io(into), 1);
        turn(i, 1920 * (1 - io(into)), 1);
      } else turn(i, 0, start);
    };
  },

  /** Everybody's in it, and it goes back to each of them. */
  matters(s, w) {
    const tYou = w.cue(s, "mat1", "You get");
    const tWhose = w.cue(s, "mat1", "whose");
    const seat = { nora: [330, 330], priya: [1590, 330], tomas: [960, 860] };
    return (t, under, over) => {
      const page = w.pages.get(14);
      const k = 0.36;
      page.place(960 - 960 * k, lerp(540, 380, at(t, 0, 0.8)) - 540 * k, k, 1, 5);
      page.all(1);
      for (const i of [2, 1]) {
        const p = w.pages.get(i === 2 ? 3 : 10);
        p.place(960 - 960 * k + i * 16, 380 - 540 * k - i * 16, k, at(t, 0.2, 0.6), 3 - i);
        p.all(1);
      }
      PEOPLE.forEach((who, i) => {
        const [x, y] = seat[who];
        brain(over, x, y, { who, t: t + i * 2, p: at(t, 0.2 + i * 0.15, 0.7, clamp), r: 175, docs: HOLDS[who], reading: 1, name: false });
        const edge = who === "tomas" ? [960, 585] : who === "nora" ? [612, 380] : [1308, 380];
        const from = who === "tomas" ? [960, y - 178] : [x + (who === "nora" ? 178 : -178), y];
        const bend = who === "tomas" ? "v" : "h";
        over.flow(from, edge, { color: WHO[who], p: at(t, tYou - 0.2 + i * 0.25, 0.7), t, w: 9, sparks: t < tWhose ? 4 : 0, bend });
        if (t > tWhose - 0.1) {
          // And back again.
          for (let j = 0; j < 4; j++) {
            const u = ((t - tWhose) * 0.62 + j / 4) % 1;
            const [px, py] = bezier(edge, from, bend)(u);
            over.c.save();
            over.c.globalAlpha = Math.sin(u * Math.PI);
            over.c.fillStyle = "#fff";
            over.c.shadowColor = "#fff";
            over.c.shadowBlur = 26;
            over.c.beginPath();
            over.c.arc(px, py, 11, 0, 7);
            over.c.fill();
            over.c.restore();
          }
          over.text(FIRST[who], x, y + (who === "tomas" ? -2 : 226), 46, { alpha: who === "tomas" ? 0 : at(t, tWhose + i * 0.12, 0.4) });
          if (who === "tomas") over.text(FIRST[who], x + 270, y, 46, { alpha: at(t, tWhose + i * 0.12, 0.4) });
        }
      });
    };
  },

  /** What ran and what is made up, and how the runs with actual models went. */
  ran(s, w) {
    const c = (id, word, n) => w.cue(s, id, word, n);
    const tPeople = c("ran1", "The people");
    const tClient = c("ran1", "the client");
    const tNumbers = c("ran1", "the numbers");
    const tMade = c("ran1", "made up");
    const tScript = c("ran1", "script");
    const planted = w.said(s, "ran1", "planted");
    const tPlant = planted ? c("ran1", "planted") : 1e9;
    // The talk has shown prompts from the runs with models: they ran.
    const tPrompts = w.said(s, "ran1", "The prompts") ? c("ran1", "The prompts") : 1e9;
    const tChecks = c("ran2", "checks");
    const tTrace = c("ran2", "tracing");
    const t3 = c("ran3d");
    const tNone = c("ran3d", "None");
    const tBest = c("ran3d", "The best");
    const tDeck = c("ran3d", "it wrote");
    // The runs with models and a deck, in order: ai-docs/2026-12-20-multiplayer-harness/04-real-model-results.md
    const runs = [16, 18, 14, 18, 19];
    // The best one, and it is its deck in the picture: 12 pages, 4 across.
    const top = runs.lastIndexOf(Math.max(...runs));
    const PAGES = 12;
    return (t, under, over) => {
      const pen = over;
      const cx = pen.c;
      const a = 1 - at(t, t3 - 0.35, 0.5);
      if (a > 0) {
        cx.save();
        cx.globalAlpha = a;
        cx.save();
        // Made up: the outlines of things.
        const dashed = at(t, tMade - 0.2, 0.5);
        const ghost = (x, y, r, icon, color, p) => pen.about(x, y, p > 1 ? p : pop(p), 1, () => {
          cx.beginPath();
          cx.arc(0, 0, r, 0, 7);
          cx.globalAlpha *= lerp(1, 0.22, dashed);
          cx.fillStyle = color;
          cx.fill();
          cx.globalAlpha /= lerp(1, 0.22, dashed);
          cx.setLineDash(dashed > 0.3 ? [12, 11] : []);
          cx.lineWidth = 5;
          cx.strokeStyle = color;
          cx.stroke();
          cx.setLineDash([]);
          pen.icon(icon, 0, 0, r * 1.2, dashed > 0.5 ? color : INK, 2);
        });
        PEOPLE.forEach((who, i) => ghost(210 + i * 170, 330, 64, "person", WHO[who], at(t, tPeople - 0.25 + i * 0.12, 0.5, clamp) * (1 + 0.12 * during(t, tPeople, tPeople + 0.8))));
        ghost(295, 540, 64, "leaf", WHO.client, at(t, tClient - 0.2, 0.5, clamp) * (1 + 0.12 * during(t, tClient, tClient + 0.7)));
        ghost(465, 540, 64, "euro", WHO.client, at(t, tNumbers - 0.2, 0.5, clamp) * (1 + 0.12 * during(t, tNumbers, tNumbers + 0.7)));
        PEOPLE.forEach((who, i) => bot(pen, 210 + i * 170, 760, { who, p: at(t, c("ran1", "The agents") - 0.1 + i * 0.12, 0.45, clamp), size: 1.1 }));
        const sc = at(t, tScript - 0.1, 0.5, clamp);
        pen.about(380, 930, pop(sc), 1, () => pen.icon("script", 0, 0, 110, "#fff", 1.7));
        PEOPLE.forEach((who, i) => pen.flow([380, 872], [210 + i * 170, 806], { color: "#ffffff", p: at(t, tScript + 0.2, 0.5), t, w: 4, sparks: 1, bend: "v", alpha: 0.6 }));
        const pl = at(t, tPlant - 0.2, 0.5, clamp);
        pen.claim(760, 760, { who: "client", label: "40%", p: pl, color: "#8fa0b8" });
        pen.about(760, 690, pop(at(t, tPlant + 0.1, 0.5, clamp)), 1, () => pen.icon("leaf", 0, 0, 74, GREEN, 2.4));
        cx.restore();
        // Ran: solid.
        const wall = at(t, 0.15, 0.7);
        pen.text("made up", 380, 172, 58, { alpha: at(t, c("ran1", "mocked"), 0.4) });
        pen.text("ran", 1420, 172, 58, { alpha: at(t, c("ran1", "what ran"), 0.4) });
        cx.fillStyle = "#ffffff30";
        cx.fillRect(958, 540 - 380 * wall, 4, 760 * wall);
        cx.save();
        cx.setLineDash([3, 16]);
        cx.lineDashOffset = -t * 14;
        cx.lineWidth = 5;
        cx.lineCap = "round";
        cx.globalAlpha *= 0.55 * at(t, 0.05, 0.4);
        cx.strokeStyle = "#8fa0b8";
        for (const x of [70, 1010]) {
          cx.beginPath();
          cx.roundRect(x, 96, 840, 912, 40);
          cx.stroke();
        }
        cx.restore();
        const said = at(t, tPrompts - 0.1, 0.5, clamp) * (1 - at(t, tChecks - 0.5, 0.4));
        if (said > 0) for (const [i, who] of PEOPLE.entries()) {
          const q = at(t, tPrompts - 0.1 + i * 0.14, 0.5, clamp) * said;
          bot(pen, 1190 + i * 230, 420, { who, p: q, size: 1.35 });
          pen.about(1190 + i * 230, 600, pop(q), 1, () => {
            cx.beginPath();
            cx.roundRect(-92, -58, 184, 116, 12);
            cx.fillStyle = "#070b11";
            cx.fill();
            cx.lineWidth = 4;
            cx.strokeStyle = WHO[who];
            cx.stroke();
            pen.text(">", -58, 2, 46, { color: WHO[who] });
            cx.fillStyle = "#d5deea";
            cx.fillRect(-32, -4, 96 * at(t, tPrompts + 0.2 + i * 0.14, 0.7), 9);
          });
        }
        for (let i = 0; i < 20; i++) pen.about(1184 + (i % 5) * 118, 300 + Math.floor(i / 5) * 112, pop(at(t, tChecks - 0.15 + i * 0.045, 0.35, clamp)), 1, () => tick(pen, 40));
        const tr = at(t, tTrace - 0.1, 0.8);
        const chain = [[1130, 860], [1330, 860], [1530, 860], [1740, 860]];
        for (let i = 0; i < 3; i++) pen.flow(chain[i], chain[i + 1], { color: WHO.nora, p: clamp(tr * 3 - i), t, w: 8, sparks: 2 });
        pen.doc(...chain[0], { who: "nora", icon: "list", p: clamp(tr * 3), size: 1 });
        pen.why(...chain[1], { p: clamp(tr * 3 - 0.6) });
        pen.claim(...chain[2], { who: "nora", label: "212", p: clamp(tr * 3 - 1.2) });
        pen.about(...chain[3], pop(clamp(tr * 3 - 2)), 1, () => {
          cx.beginPath();
          cx.roundRect(-70, -42, 140, 84, 8);
          cx.fillStyle = "#fff";
          cx.fill();
          pen.icon("bars", 0, 0, 60, "#0a7a5c", 2.6);
        });
        cx.restore();
      }
      // The runs with models: twenty checks each, and what failed.
      const b = at(t, t3 - 0.1, 0.5);
      if (b > 0) {
        const best = at(t, tBest - 0.2, 0.6);
        const up = at(t, tDeck - 0.7, 0.8);
        // However many runs there are, they stand in the same room: high while they are counted, then lifted clear of the deck.
        const row = (r) => lerp(270, 160, up) + (r * lerp(510, 262, up)) / (runs.length - 1);
        cx.save();
        cx.globalAlpha = b;
        runs.forEach((ok, r) => {
          const y = row(r);
          const mine = r === top;
          cx.save();
          cx.globalAlpha *= mine ? 1 : lerp(1, 0.32, best);
          bot(pen, 250, y, { p: at(t, t3 + 0.1 + r * 0.22, 0.45, clamp), size: lerp(1.1, 0.62, up), color: mine && best > 0.3 ? GREEN : "#8fa0b8" });
          for (let i = 0; i < 20; i++) {
            const p = at(t, t3 + 0.35 + r * 0.22 + i * 0.05, 0.3, clamp);
            const bad = i >= ok;
            pen.about(390 + i * 66, y, pop(p) * lerp(1, 0.72, up) * (bad ? 1 + 0.18 * during(t, tNone, tNone + 1.4) : 1), 1, () => {
              cx.beginPath();
              cx.arc(0, 0, 23, 0, 7);
              cx.fillStyle = bad ? RED : GREEN;
              cx.fill();
            });
          }
          cx.restore();
        });
        pen.about(1790, row(top), pop(best) * lerp(1, 0.8, up), 1, () => pen.text(`${runs[top]}/20`, 0, 0, 62, { weight: 750 }));
        // The deck it wrote.
        if (picture.width) for (let i = 0; i < PAGES; i++) {
          const p = at(t, tDeck - 0.35 + i * 0.07, 0.5, clamp);
          const W = 262, H = 147;
          pen.about(960 + ((i % 6) - 2.5) * (W + 18), 642 + Math.floor(i / 6) * (H + 28) + 7 * Math.sin(t * 2.2 - i * 0.55), pop(p), clamp(p * 2), () => cx.drawImage(picture, (i % 4) * 640, Math.floor(i / 4) * 360, 640, 360, -W / 2, -H / 2, W, H));
        }
        cx.restore();
      }
    };
  },

  /** The whole map once more, and where to find it: this is what stands there while people ask. */
  close(s, w) {
    const tDemo = w.cue(s, "end2", "this demo");
    const tRepo = w.cue(s, "end2", "same repo");
    const tCode = w.cue(s, "end2", "QR code");
    // The middle of the code: whole pixels, so it is as sharp as it was drawn.
    const X = 1568;
    const Y = 540;
    return (t, under, over) => {
      const m = layout(w);
      const fade = 1 - at(t, s.dur - 0.8, 0.8);
      // From close up on the pages back to all of it, then over to the left to make room.
      const side = at(t, tRepo - 0.1, Math.max(0.9, tCode - tRepo + 0.1));
      const k = lerp(lerp(1.7, 1, at(t, 0, tDemo)), 0.67, side);
      const cx = lerp(960, 632, side);
      let i = 0;
      for (const [n, p] of w.pages) {
        const q = at(t, i++ * 0.045, 0.45, out);
        const [x, y] = m.pages.get(n);
        const size = PK * k * lerp(0.8, 1, q);
        p.place(cx + (x - 960) * k - 960 * size, 540 + (y - 540) * k - 540 * size, size, q * fade);
        p.all(1);
      }
      const c = under.c;
      c.save();
      c.translate(cx, 540);
      c.scale(k, k);
      c.translate(-960, -540);
      drawMap(w, under, t, { grow: at(t, 0.1, tDemo + 0.2, clamp) });
      c.restore();
      // The map goes out as one picture, its lights with it.
      if (fade < 1) {
        c.save();
        c.globalCompositeOperation = "destination-out";
        c.globalAlpha = 1 - fade;
        c.fillRect(0, 0, 1920, 1080);
        c.restore();
      }
      // The name, the code and the address come in as one, and then nothing here moves.
      const come = at(t, tCode - 0.15, 0.8, out);
      over.about(X + 70 * (1 - come), Y, 1, come * fade, () => {
        over.text("AnimaMesh", 0, -CARD / 2 - 56, 72, { serif: true });
        over.c.drawImage(code, -CARD / 2, -CARD / 2);
        over.text("github.com/jackzhaojin/anima-mesh", 0, CARD / 2 + 46, 33.25, { weight: 600 });
      });
    };
  },
};
