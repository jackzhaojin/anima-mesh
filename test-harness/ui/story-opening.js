// Before the build: what is wrong today, what a claim is, and who is here.

import { FIRST, GREEN, INK, RED, WHO, along, at, clamp, during, lerp, out, pop, rnd } from "./story-kit.js";
import { HELD_LOOP } from "./talk.js";

const PEOPLE = ["nora", "tomas", "priya"];

/** A sheet of paper with nothing on it anyone will read. */
function sheet(pen, x, y, k, tilt, alpha, { lines = 5, color = "#e9edf3", shade = "#a9b4c4" } = {}) {
  pen.about(x, y, k, alpha, () => {
    const c = pen.c;
    c.rotate(tilt);
    c.beginPath();
    c.roundRect(-80, -52, 160, 104, 7);
    c.fillStyle = color;
    c.shadowColor = "#0008";
    c.shadowBlur = 14;
    c.fill();
    c.shadowBlur = 0;
    c.fillStyle = shade;
    for (let i = 0; i < lines; i++) c.fillRect(-64, -36 + i * 16, i === 0 ? 74 : 128 - ((i * 37) % 46), i === 0 ? 8 : 5);
  });
}

/** An agent: a small machine in its person's colour. */
export function bot(pen, x, y, { who, p = 1, size = 1, wob = 0, color }) {
  pen.about(x, y, pop(p) * size, clamp(p * 2), () => {
    const c = pen.c;
    c.rotate(wob);
    c.beginPath();
    c.roundRect(-38, -38, 76, 76, 22);
    c.fillStyle = "#18212e";
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = color ?? WHO[who];
    c.shadowColor = color ?? WHO[who];
    c.shadowBlur = 20;
    c.stroke();
    c.shadowBlur = 0;
    pen.icon("bot", 0, 0, 54, "#fff", 2);
  });
}

/** Somebody's brain: their records, in a ring of their own colour, and an agent that goes round reading them. */
export function brain(pen, x, y, { who, t, p = 1, r = 190, docs, reading = 1, name = true, lit = 1 }) {
  if (p <= 0) return;
  const c = pen.c;
  c.save();
  c.globalAlpha *= clamp(p * 1.4);
  const g = c.createRadialGradient(x, y, r * 0.2, x, y, r);
  g.addColorStop(0, `${WHO[who]}2e`);
  g.addColorStop(1, `${WHO[who]}0c`);
  c.beginPath();
  c.arc(x, y, r * pop(p), 0, 7);
  c.fillStyle = g;
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = WHO[who];
  c.shadowColor = WHO[who];
  c.shadowBlur = 26 * lit;
  c.stroke();
  c.restore();
  docs.forEach((icon, i) => {
    if (!icon) return;
    const a = (i / docs.length) * 6.283 - 1.57;
    const q = clamp(p * 1.6 - i * 0.07);
    pen.doc(x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66, { who, icon, p: q, size: 0.46 * (r / 190), lit: 0.4 });
  });
  pen.face(x, y, { who, p, size: 0.78 * (r / 190), name: false, lit: 0.8 });
  if (reading > 0) {
    const a = t * 0.9 + (pen.idle / HELD_LOOP) * 2 * Math.PI - 1.2;
    bot(pen, x + Math.cos(a) * r, y + Math.sin(a) * r, { who, p: reading, size: 0.62 * (r / 190) });
  }
  if (name) pen.text(FIRST[who], x, y + r + 46, 38, { alpha: clamp(p) });
}

export const HOLDS = {
  nora: ["list", "calendar", "pin", "people", "mail", "pencil", "book"],
  tomas: ["clock", "grid", "code", "route", "flag", "warn"],
  priya: ["euro", "tag", "slides", "mail", "bars", "check", "list"],
};

export const opening = {
  /** More pages than anyone can read, and one number nobody can explain. */
  why(s, w) {
    const c = (id, word, n) => w.cue(s, id, word, n);
    const tPages = c("why1", "Fourteen");
    const tPrice = c("why1", "price");
    const tDate = c("why1", "a date");
    const tFri = c("why1", "Friday");
    const tAI = c("why2", "AI");
    const tAgent = c("why2", "agent");
    const tPoint = c("why3", "points");
    const tWhere = c("why3", "where");
    const tNobody = c("why4", "nobody");
    const tPerson = c("why4", "person");
    const tBot = c("why4", "agent");
    const N = 420;
    return (t, under, over) => {
      const pen = over;
      const calm = 1 - at(t, tAgent - 0.2, 0.5);
      // Fourteen empty pages, a price, a date, Friday.
      for (let i = 0; i < 14; i++) {
        const p = at(t, tPages + i * 0.06, 0.4, clamp);
        const x = 960 + ((i % 7) - 3) * 178;
        const y = 380 + Math.floor(i / 7) * 124;
        pen.about(x, y, pop(p), p * calm, () => {
          pen.c.setLineDash([9, 9]);
          pen.c.lineWidth = 3;
          pen.c.strokeStyle = "#6d7f9b";
          pen.c.beginPath();
          pen.c.roundRect(-76, -46, 152, 92, 6);
          pen.c.stroke();
          pen.c.setLineDash([]);
        });
      }
      [["euro", tPrice, 760], ["calendar", tDate, 960], ["clock", tFri, 1160]].forEach(([icon, a, x]) => {
        const p = at(t, a, 0.45, clamp);
        pen.about(x, 690, pop(p), p * calm, () => {
          pen.c.beginPath();
          pen.c.arc(0, 0, 62, 0, 7);
          pen.c.fillStyle = icon === "clock" ? RED : "#2a374a";
          pen.c.fill();
          pen.icon(icon, 0, 0, 66, "#fff", 2);
        });
      });
      // The people, then their agents, then the pages.
      const gone = at(t, tPoint - 0.45, 0.6);
      PEOPLE.forEach((who, i) => {
        const x = 420 + i * 540;
        pen.face(x, 938, { who, p: at(t, 0.35 + i * 0.12, 0.5, clamp) * (1 - gone), name: false });
        bot(pen, x + 104, 910, { who, p: at(t, tAI - 0.2 + i * 0.16, 0.45, clamp) * (1 - gone), size: 1.05, wob: t > tAgent ? Math.sin(t * 21 + i) * 0.07 : 0 });
      });
      // Slow at first, then a flood.
      const span = tPoint - tAgent;
      for (let i = 0; i < N; i++) {
        const a = tAgent + span * 0.94 * (i / N) ** 0.52;
        const p = clamp((t - a) / 0.6);
        if (p <= 0) continue;
        const who = i % 3;
        const from = [524 + who * 540, 880];
        const to = [90 + rnd(i, 1) * 1740, 790 - (i / N) * 700 + (rnd(i, 2) - 0.5) * 230];
        const [x, y] = [lerp(from[0], to[0], out(p)), lerp(from[1], to[1], out(p)) - Math.sin(p * Math.PI) * 90];
        const drop = gone * (1250 + rnd(i, 4) * 500);
        const far = clamp((t - a) / 8);
        sheet(pen, x, y + drop, lerp(0.5, 1.05, p), (rnd(i, 3) - 0.5) * 0.7, 1, { color: far > 0.3 ? "#cfd6e0" : "#e9edf3" });
      }
      // One number.
      const num = at(t, tPoint - 0.25, 0.7);
      if (num > 0) {
        pen.about(960, 470, lerp(0.7, 1, num), num, () => {
          const cx = pen.c;
          cx.beginPath();
          cx.roundRect(-430, -170, 860, 340, 18);
          cx.fillStyle = "#fff";
          cx.shadowColor = "#000a";
          cx.shadowBlur = 60;
          cx.fill();
          cx.shadowBlur = 0;
          pen.text("€1,416,000", 0, 6, 158, { color: "#10231f", serif: true });
        });
        // A finger on it.
        const ring = at(t, tPoint + 0.25, 0.7);
        const cx = pen.c;
        cx.save();
        cx.lineWidth = 11;
        cx.lineCap = "round";
        cx.strokeStyle = RED;
        cx.beginPath();
        cx.ellipse(960, 474, 412, 118, -0.04, -2.2, -2.2 + 6.6 * ring);
        if (ring > 0) cx.stroke();
        cx.restore();
        pen.about(1452, 300, pop(at(t, tWhere, 0.4, clamp)) * (1 + 0.04 * Math.sin(t * 5)), 1, () => pen.text("?", 0, 0, 230, { color: "#ffd27a", serif: true }));
        // Lines go looking, and find nobody.
        const ends = [[300, 900, tPerson, "person"], [740, 960, tNobody + 0.2, ""], [1180, 960, tNobody + 0.4, ""], [1620, 900, tBot, "bot"]];
        for (const [x, y, a, icon] of ends) {
          const p = at(t, tNobody + 0.1, 0.9);
          if (p <= 0) continue;
          const fade = 1 - (w.talk ? 0.35 : 0.75) * at(t, Math.max(a, tNobody) + 1.1, 0.8);
          pen.flow([960, 640], [x, y - 60], { color: "#8fa0b8", p, sparks: 0, dash: true, bend: "v", alpha: 0.9 * fade, w: 6 });
          if (icon) pen.about(x, y, pop(at(t, a, 0.45, clamp)), 0.9 * fade, () => {
            pen.c.setLineDash([10, 10]);
            pen.c.lineWidth = 4;
            pen.c.strokeStyle = "#8fa0b8";
            pen.c.beginPath();
            pen.c.arc(0, 0, 62, 0, 7);
            pen.c.stroke();
            pen.c.setLineDash([]);
            pen.icon(icon, 0, 0, 66, "#8fa0b8", 2);
          });
          else pen.about(x, y - 36, pop(at(t, a + 0.7, 0.4, clamp)), fade, () => pen.text("?", 0, 0, 76, { color: "#8fa0b8", serif: true }));
        }
      }
    };
  },

  /** A brain each, one shared, and what crosses between them. */
  what(s, w) {
    const c = (id, word, n) => w.cue(s, id, word, n);
    const tOwn = c("what1", "Everybody");
    const tFolder = c("what1", "folder");
    const tAgent = c("what1", "agent");
    const tTeam = c("what2");
    const tClaims = c("what2", "claims");
    const tC = c("what3b");
    const tSay = c("what3b", "The claim");
    const tE = c("what3b", "evidence");
    const tA = c("what3b", "argument");
    const seat = { nora: [430, 470], tomas: [960, 470], priya: [1490, 470] };
    const away = { nora: [300, 300], tomas: [960, 850], priya: [1620, 300] };
    return (t, under, over) => {
      const pen = over;
      // The name, alone; then it makes room for what it is.
      const nm = Math.min(at(t, 0.05, 0.6), 1 - at(t, tTeam - 0.5, 0.5));
      const small = at(t, tOwn - 0.35, 0.8);
      pen.about(960, lerp(540, 900, small), lerp(1.75, 1, small), nm, () => pen.text("AnimaMesh", 0, 0, 104, { serif: true }));
      const go = at(t, tTeam - 0.1, 1);
      const close = at(t, tC - 0.3, 0.8);
      const cx = pen.c;
      // The shared one.
      const team = at(t, tTeam + 0.2, 0.8);
      if (team > 0 && close < 1) {
        cx.save();
        cx.globalAlpha = 1 - close;
        cx.beginPath();
        cx.arc(960, 400, 200 * pop(team), 0, 7);
        cx.fillStyle = "#ffffff12";
        cx.fill();
        cx.lineWidth = 5;
        cx.strokeStyle = "#fff";
        cx.shadowColor = "#fff";
        cx.shadowBlur = 30;
        cx.stroke();
        cx.restore();
      }
      PEOPLE.forEach((who, i) => {
        const [x, y] = [lerp(seat[who][0], away[who][0], go), lerp(seat[who][1], away[who][1], go)];
        const p = at(t, tOwn + i * 0.16, 0.7, clamp) * (1 - close);
        const docs = HOLDS[who].slice(0, Math.max(0, Math.ceil(HOLDS[who].length * at(t, tFolder - 0.2, 1.1))));
        brain(pen, x, y, { who, t: t + i * 2, p, r: lerp(210, 165, go), docs, reading: at(t, tAgent - 0.2 + i * 0.1, 0.5, clamp) * (1 - close), name: false });
        // What each brings.
        for (let k = 0; k < 3; k++) {
          const u = clamp((t - tClaims + 0.7 - i * 0.16 - k * 0.34) / 0.75);
          if (u <= 0 || close >= 1) continue;
          const to = [960 + [-92, 0, 92][i], 330 + k * 70];
          const [px, py] = along([x, y], to, u, "h");
          cx.save();
          cx.globalAlpha = 1 - close;
          pen.claim(px, py, { who, label: ["1,140", "24 h", "€1,200", "212", "3,900", "“Yes”", "20,000", "500", "10 + 6"][i + k * 3], p: clamp(u * 3), size: 0.44, fs: 44, lit: 0.6 });
          cx.restore();
        }
      });
      // One of them, up close: evidence, argument, claim.
      const near = at(t, tC - 0.1, 0.7);
      if (near > 0) {
        const X = [400, 960, 1500];
        const Y = 480;
        const pc = at(t, tSay, 0.5, clamp);
        const pe = at(t, tE - 0.1, 0.6, clamp);
        const pa = at(t, tA - 0.1, 0.6, clamp);
        const line = at(t, tE + 0.45, 0.7);
        [pe, pa, pc].forEach((full, i) => pen.outlines([0, 1, 2].map((k) => (k === i ? [X[i], Y] : [-900, 0])), [2.5, 2.5, 1.7], 1 - clamp(full * 2), WHO.nora, [0, 1, 2].map((k) => at(t, tC + 0.1 + k * 0.16, 0.45, clamp))));
        pen.flow([X[0] + 150, Y], [X[2] - 170, Y], { color: WHO.nora, p: line, t, w: 9, sparks: 4 });
        pen.doc(X[0], Y, { who: "nora", icon: "list", p: pe, size: 2.5 });
        pen.why(X[1], Y, { p: pa, size: 2.5 });
        pen.claim(X[2], Y, { who: "nora", label: "212", p: pc, size: 2.1, fs: 50 });
        [["evidence", X[0], pe], ["argument", X[1], pa], ["claim", X[2], pc]].forEach(([word, x, p]) => pen.text(word, x, Y + 226, 58, { weight: 650, alpha: clamp(p), color: "#fff" }));
      }
    };
  },

  /** Three of them, because each knows something the others do not. */
  care(s, w) {
    const c = (id, word, n) => w.cue(s, id, word, n);
    const tEach = c("care1", "each");
    const tIf = c("care1", "If one");
    const tAll = c("care1", "all of it");
    const tOne = c("care1", "one person and");
    return (t, under, over) => {
      const pen = over;
      const cx = pen.c;
      const only = during(t, tIf - 0.1, s.dur + 1, 0.6);
      const R = 290;
      // A ring in three parts; a page in the middle that is only whole when the ring is.
      const arc = (a, b, color, p, alpha = 1) => {
        if (p <= 0) return;
        cx.save();
        cx.globalAlpha = alpha;
        cx.lineWidth = 46;
        cx.lineCap = "butt";
        cx.strokeStyle = color;
        cx.shadowColor = color;
        cx.shadowBlur = 30;
        cx.beginPath();
        cx.arc(960, 520, R, a, a + (b - a) * p);
        cx.stroke();
        cx.restore();
      };
      const third = 6.283 / 3;
      const filled = PEOPLE.map((who, i) => at(t, tEach - 0.3 + i * 0.42, 0.7));
      PEOPLE.forEach((who, i) => {
        const a = -1.57 - third / 2 + i * third + 0.05;
        arc(a, a + third - 0.1, WHO[who], filled[i], 1 - only);
        const mid = a + third / 2;
        const [x, y] = [960 + Math.cos(mid) * (R + 170), 520 + Math.sin(mid) * (R + (i === 0 ? 130 : 170))];
        cx.save();
        cx.globalAlpha = 1 - only;
        pen.face(x, y, { who, p: at(t, 0.3 + i * 0.12, 0.5, clamp), name: false });
        HOLDS[who].slice(0, 3).forEach((icon, k) => {
          const q = at(t, tEach - 0.1 + i * 0.42 + k * 0.08, 0.4, clamp);
          const dx = i === 0 ? (k - 1) * 90 : i === 1 ? 110 : -110;
          const dy = i === 0 ? 0 : (k - 1) * 92;
          if (i === 0) pen.doc(x + (k === 1 ? 0 : dx * 1.4), y, { who, icon, p: k === 1 ? 0 : q, size: 0.6 });
          else pen.doc(x + dx, y + dy, { who, icon, p: q, size: 0.6 });
        });
        cx.restore();
      });
      const whole = (filled[0] + filled[1] + filled[2]) / 3;
      sheet(pen, 960, 520, 2.1, 0, lerp(0.15, 1, whole), { lines: Math.round(1 + whole * 4) });
      // One who knew it all.
      if (only > 0) {
        cx.save();
        cx.globalAlpha = only;
        const a = at(t, tAll - 0.5, 0.9);
        arc(-1.57, 4.713, "#b9c3d3", a);
        const p = at(t, tIf, 0.5, clamp);
        pen.about(960 - 560, 520, pop(p), 1, () => {
          cx.beginPath();
          cx.arc(0, 0, 66, 0, 7);
          cx.fillStyle = "#b9c3d3";
          cx.fill();
          pen.icon("person", 0, 0, 76, INK, 2);
        });
        bot(pen, 960 + 560, 520, { who: "client", p: at(t, tOne + 0.7, 0.5, clamp), size: 1.4 });
        pen.flow([480, 520], [960 - R - 30, 520], { color: "#b9c3d3", p: at(t, tAll - 0.6, 0.5), t, sparks: 1 });
        pen.flow([960 + R + 30, 520], [1460, 520], { color: "#b9c3d3", p: at(t, tOne + 0.7, 0.5), t, sparks: 1 });
        cx.restore();
      }
    };
  },

  /** Who they are, by what they hold; and what the client wants. */
  cast(s, w) {
    const c = (id, word, n) => w.cue(s, id, word, n);
    const when = { nora: c("cast1", "Nora"), tomas: c("cast1", "Tomas"), priya: c("cast1", "Priya") };
    const role = { nora: "account", tomas: "architect", priya: "sales" };
    const t2 = c("cast2");
    const tSite = c("cast2", "whole website");
    const cover = w.pages.get(1);
    return (t, under, over) => {
      const pen = over;
      const cx = pen.c;
      const up = at(t, t2 - 0.2, 0.8);
      PEOPLE.forEach((who, i) => {
        const [x, y] = [430 + i * 530, lerp(430, 1300, up)];
        pen.face(x, y, { who, p: at(t, 0.15 + i * 0.12, 0.5, clamp) * (1 - at(t, when[who] + 0.1, 0.5)), name: false, size: 0.82 });
        brain(pen, x, y, { who, t: t + i * 2, p: at(t, when[who] - 0.15, 0.7, clamp), r: 200, docs: HOLDS[who], reading: at(t, when[who] + 0.5, 0.5, clamp), name: false });
        pen.text(FIRST[who], x, y + 268, 54, { alpha: at(t, when[who], 0.4) });
        pen.text(role[who], x, y + 326, 38, { alpha: at(t, when[who] + 0.3, 0.4), weight: 500, color: "#aeb9ca" });
      });
      // A garden: rows of plants that turn into rows of pages.
      const turn = at(t, tSite - 0.2, 0.9);
      const leave = at(t, s.dur - 1.5, 0.6);
      for (let i = 0; i < 60; i++) {
        const p = at(t, t2 + 0.1 + (i % 12) * 0.03 + Math.floor(i / 12) * 0.05, 0.5, clamp);
        if (p <= 0) continue;
        const x = 960 + ((i % 12) - 5.5) * 112;
        const y = 330 + Math.floor(i / 12) * 118;
        pen.about(x, y, pop(p) * (1 - leave * 0.6), 1 - leave, () => {
          if (turn < 0.5) {
            cx.scale(1 - turn * 1.6, 1);
            pen.icon("leaf", 0, 0, 74, GREEN, 2);
          } else {
            cx.scale((turn - 0.5) * 2, 1);
            cx.beginPath();
            cx.roundRect(-42, -30, 84, 60, 6);
            cx.fillStyle = "#e9edf3";
            cx.fill();
            cx.fillStyle = "#9fb0c4";
            cx.fillRect(-32, -20, 34, 6);
            cx.fillRect(-32, -6, 64, 4);
            cx.fillRect(-32, 5, 52, 4);
          }
        });
      }
      const show = at(t, s.dur - 1.5, 0.7);
      if (show > 0) {
        cover.place(960 - 960 * 0.52, lerp(330, 240, show), 0.52, show);
        cover.all(1);
      }
    };
  },
};
