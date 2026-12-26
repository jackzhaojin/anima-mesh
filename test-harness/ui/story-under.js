// The talk's own scenes: the whole map first, then what is under it, as an
// engineer would look at it. The text in the terminals is cut out of what
// was recorded and what the commands print (under-text.js); only where it
// stands, and the word it comes in on, is written here.

import { GREEN, INK, RED, WHO, along, at, clamp, during, iconOf, lerp, pop } from "./story-kit.js";
import { bot } from "./story-opening.js";
import { PH, PK, PW, drawMap, layout } from "./story-ending.js";
import { Term } from "./story-term.js";

const YELLOW = "#ffd27a";
const PEOPLE = ["nora", "tomas", "priya"];
const PAGE = 10;
const LOG = "evidence/tomas/port-wren-2025-build-log.md";

/** The scene's way out: everything goes at once, a moment before it ends. */
const gone = (s, t) => 1 - at(t, s.dur - 0.45, 0.4);

/** Something that runs from one window to another and lands there. */
function send(pen, a, b, t0, d, t, color, { bend = "h", keep = 0.3, w = 7 } = {}) {
  const u = clamp((t - t0) / d);
  if (u <= 0) return;
  pen.flow(a, b, { color, p: u, w, t, sparks: u >= 1 ? 2 : 0, bend, alpha: lerp(0.9, keep, at(t, t0 + d + 0.6, 0.8)) });
  if (u < 1) {
    const [x, y] = along(a, b, u, bend);
    pen.about(x, y, 1, 1, () => {
      pen.c.beginPath();
      pen.c.arc(0, 0, 14, 0, 7);
      pen.c.fillStyle = "#fff";
      pen.c.shadowColor = color;
      pen.c.shadowBlur = 44;
      pen.c.fill();
    });
  }
  pen.ring(...b, t0 + d, t, color, 90, 0.6);
}

/** One number's way back: the page, the price, the days, the hours, the log. */
function thread(w) {
  const m = layout(w);
  return [
    { at: m.pages.get(PAGE), kind: "page", id: PAGE, who: "priya" },
    { at: m.claims.get("Q8"), kind: "claim", id: "Q8", who: "priya", label: "€1,080,000", off: [40, -6] },
    { at: m.claims.get("A7"), kind: "claim", id: "A7", who: "tomas", label: "900 days", off: [26, 0] },
    { at: m.claims.get("A4"), kind: "claim", id: "A4", who: "tomas", label: "24 h", off: [-34, 0] },
    { at: m.records.get(LOG), kind: "record", id: LOG, who: "tomas", label: "1,920 h", off: [0, 0] },
  ];
}
const onThread = (way) => (kind, id) => way.some((n) => n.kind === kind && n.id === id);

/** The lit thread over a map that has stepped back; `when` is the time each stop lights. */
function drawThread(pen, way, when, t, { size = 1 } = {}) {
  way.forEach((n, i) => {
    if (i) send(pen, way[i - 1].at, n.at, when[i] - 0.5, 0.5, t, WHO[n.who], { keep: 0.95, w: 8 / size, bend: i === 1 ? "h" : "v" });
  });
  way.forEach((n, i) => {
    const p = at(t, when[i] - 0.05, 0.45, clamp);
    if (p <= 0) return;
    const [x, y] = n.at;
    if (n.kind === "page") {
      const c = pen.c;
      c.save();
      c.globalAlpha *= clamp(p * 2);
      c.lineWidth = 8 / size;
      c.strokeStyle = YELLOW;
      c.shadowColor = YELLOW;
      c.shadowBlur = 36;
      c.beginPath();
      c.roundRect(x - PW / 2 - 6, y - PH / 2 - 6, PW + 12, PH + 12, 8);
      c.stroke();
      c.restore();
    } else if (n.kind === "claim") pen.claim(x + n.off[0] / size ** 2.6, y + n.off[1], { who: n.who, label: n.label, p, size: 0.78 / size, fs: 42 });
    else pen.doc(x, y, { who: n.who, icon: iconOf(n.id), label: size === 1 ? n.label : "", p, size: 0.9 / size, side: "right" });
  });
}

export const under = {
  /** Everything they made, from the middle out; then one number and its way back. */
  whole(s, w) {
    const c = (id, word, n) => w.cue(s, id, word, n);
    const tPages = c("big1", "Fourteen");
    const tClaims = c("big1", "every claim");
    const tRecords = c("big2", "outside");
    const tPick = c("big3", "pick");
    const when = [c("big3", "Page ten"), c("big3", "Priya"), c("big3", "Tomas"), c("big3", "on a log") - 0.35, c("big3", "last job") - 0.4];
    return (t, under, over) => {
      const m = layout(w);
      const way = thread(w);
      const mine = onThread(way);
      const focus = at(t, tPick - 0.1, 0.8) * (1 - at(t, c("big3", "Every number"), 0.9));
      const near = lerp(2.1, 1, at(t, tClaims - 0.8, 1.2));
      const off = gone(s, t);
      let i = 0;
      for (const [n, p] of w.pages) {
        const q = at(t, 0.15 + i++ * ((tPages + 0.6) / w.pages.size), 0.5, clamp);
        const [x, y] = m.pages.get(n).map((v, k) => [960, 540][k] + (v - [960, 540][k]) * near);
        const k = PK * near * lerp(0.6, 1, pop(q));
        p.place(x - 960 * k, y - 540 * k, k, clamp(q * 2) * off * (n === PAGE ? 1 : lerp(1, 0.3, focus)));
        p.all(1);
      }
      under.c.save();
      over.c.save();
      under.c.globalAlpha = over.c.globalAlpha = off;
      const grow = Math.max(0.55 * at(t, tClaims - 0.45, 1.1), t >= tRecords - 0.4 ? 0.6 + 0.4 * at(t, tRecords - 0.35, 1.3) : 0);
      drawMap(w, under, t, { grow, dim: (kind, id) => (mine(kind, id) ? 1 : lerp(1, 0.16, focus)) });
      drawThread(over, way, when, t);
      under.c.restore();
      over.c.restore();
    };
  },

  /** The whole prompt runs past; then the two parts of it that matter. */
  prompt(s, w) {
    const x = w.text.prompt;
    const c = (id, word, n) => w.cue(s, id, word, n);
    const tCmd = c("pr1", "one command");
    const tPrints = c("pr1", "prints");
    const t2 = c("pr2");
    const box = { x: 300, y: 80, w: 1540, h: 920, who: "tomas", title: "tomas's brain", size: 32 };
    const all = new Term({ ...box, size: 24, blocks: [
      { text: x.cmd, mark: "$", how: "type", from: tCmd - 0.2, to: tPrints - 0.15 },
      { text: x.all, how: "lines", from: tPrints, to: tPrints + x.all.split("\n").length / 80, on: true },
    ] });
    const part = new Term({ ...box, blocks: [
      { text: x.shape, how: "lines", from: 0, to: 0.01, lit: [
        { words: "- Evidence: what the records say, in a few words.[^record]", at: c("pr2", "The evidence") - 0.1, until: c("pr2", "And it says") - 0.2 },
        { words: "- Argument: why that evidence lets us say the claim; it adds no fact.", at: c("pr2", "the argument") - 0.1, until: c("pr2", "And it says") - 0.2 },
        { words: "- Limits: where it stops (as of when, how far, wording to avoid).", at: c("pr2", "where it stops") - 0.1, until: c("pr2", "And it says") - 0.2 },
      ] },
      { text: x.never, how: "lines", from: c("pr2", "And it says") - 0.4, to: c("pr2", "And it says"), lit: [{ words: x.never.slice(0, x.never.indexOf("** in") + 2), at: c("pr2", "never"), color: RED }] },
    ] });
    return (t, under, over) => {
      over.c.save();
      over.c.globalAlpha = gone(s, t);
      PEOPLE.forEach((who, i) => bot(over, 150, 300 + i * 220, { who, p: at(t, 0.1 + i * 0.12, 0.5, clamp) * lerp(1, 0.86, who === "tomas" ? 0 : at(t, tCmd - 0.6, 0.5)), size: who === "tomas" ? 1.6 : 1.3 }));
      over.flow([222, 520], [298, 520], { color: WHO.tomas, p: at(t, tCmd - 0.5, 0.4), t, sparks: 2 });
      const turn = at(t, t2 + 0.15, 0.6);
      all.draw(over, t, at(t, 0.35, 0.6, clamp) * (1 - turn));
      part.draw(over, t, turn);
      const lock = at(t, c("pr2", "private"), 0.5, clamp);
      over.about(1720, 860, pop(lock), 1, () => {
        const k = over.c;
        k.beginPath();
        k.arc(0, 0, 62, 0, 7);
        k.fillStyle = RED;
        k.shadowColor = RED;
        k.shadowBlur = 40;
        k.fill();
        k.shadowBlur = 0;
        over.icon("lock", 0, -3, 76, "#fff", 2.2);
      });
      over.c.restore();
    };
  },

  /** One model asks, another answers, with the seconds it took. */
  ask(s, w) {
    const x = w.text.ask;
    const c = (id, word, n) => w.cue(s, id, word, n);
    const tModel = c("ask1", "a model");
    const t3 = c("ask3");
    const tBack = c("ask3", "it comes back");
    const mine = "If a claim has no record behind it, mark it as an assumption or leave it out.";
    const a = new Term({ x: 50, y: 190, w: 885, h: 790, who: "tomas", title: `tomas · ${w.text.model}`, size: 35, blocks: [
      { text: x.ask, mark: ">", how: "type", from: c("ask1", "asks"), to: c("ask1", "prompting") + 0.6, lit: [{ words: mine, at: c("ask2", "If a claim") - 0.1, until: tBack }] },
    ] });
    const b = new Term({ x: 985, y: 190, w: 885, h: 790, who: "tomas", title: `tomas's agent · ${w.text.model}`, size: 35, blocks: [
      { text: x.reply, mark: ">", how: "type", from: tBack - 0.1, to: c("ask3", "Nineteen") + 1.9, lit: [{ words: "1,920 h / 80 = 24 h each.", at: c("ask3", "Nineteen") + 0.7, color: YELLOW }] },
    ] });
    return (t, under, over) => {
      over.c.save();
      over.c.globalAlpha = gone(s, t);
      // Tomas, until it turns out a model is playing him.
      const flip = at(t, tModel - 0.1, 0.6);
      over.about(495, 100, flip < 0.5 ? 1 - flip * 2 : 0, 1, () => over.face(0, 0, { who: "tomas", p: at(t, 0.1, 0.5, clamp), name: false, size: 1.1 }));
      over.about(495, 100, flip > 0.5 ? (flip - 0.5) * 2 : 0, 1, () => bot(over, 0, 0, { who: "tomas", size: 1.4 }));
      bot(over, 1425, 100, { who: "tomas", p: at(t, 0.3, 0.5, clamp), size: 1.4, wob: t > t3 && t < tBack ? Math.sin(t * 20) * 0.08 : 0 });
      a.draw(over, t, at(t, 0.2, 0.6, clamp));
      b.draw(over, t, at(t, 0.4, 0.6, clamp));
      send(over, [560, 100], [1360, 100], t3 - 0.1, 0.6, t, WHO.tomas, { keep: 0.35 });
      // The seconds between the two turns, as they were.
      const wait = during(t, t3 + 0.2, tBack + 0.15, 0.25);
      if (wait > 0) over.text(`${Math.round(x.took * at(t, t3 + 0.3, tBack - t3 - 0.5, clamp))} s`, 1425, 560, 190, { serif: true, alpha: wait, color: YELLOW });
      over.c.restore();
    };
  },

  /** The claim as the file has it; its footnote, followed into the record. */
  file(s, w) {
    const x = w.text.file;
    const c = (id, word, n) => w.cue(s, id, word, n);
    const tClaim = c("fil1", "One claim");
    const tEv = c("fil1", "its evidence");
    const tArg = c("fil1", "its argument");
    const tLim = c("fil1", "its limits");
    const tNote = c("fil2", "footnote");
    const tFollow = c("fil2", "Follow");
    const tLog = c("fil2", "the log");
    const t80 = c("fil2", "Eighty");
    const clear = tNote - 0.3;
    const a = new Term({ x: 0, y: 70, w: 1010, h: 940, who: "tomas", title: x.path, size: 30, blocks: [
      { text: x.title, how: "lines", from: 0.4, to: 0.5, tone: "#fff", lit: [{ words: x.title, at: tClaim, until: clear }] },
      { text: x.evidence, how: "lines", from: 0.6, to: 0.8, lit: [{ words: x.evidence, at: tEv, until: clear }, { words: "[^build]", at: tNote - 0.1, color: YELLOW }] },
      { text: x.argument, how: "lines", from: 0.9, to: 1.1, lit: [{ words: x.argument, at: tArg, until: clear }] },
      { text: x.limits, how: "lines", from: 1.2, to: 1.3, lit: [{ words: x.limits, at: tLim, until: clear }] },
      { text: x.source, how: "lines", from: 1.4, to: 1.6, tone: "#93a3b8", lit: [{ words: x.source.split("\n").slice(0, 2).join("\n"), at: tFollow - 0.1, color: YELLOW }] },
    ] });
    const b = new Term({ x: 1222, y: 70, w: 660, h: 720, who: "tomas", title: x.record.split("/").at(-1), size: 28, blocks: [
      { text: x.log, how: "lines", from: tLog - 0.4, to: tLog, lit: [{ words: "The 80 components took 1,920 hours to build and test.", at: t80 - 0.1, color: YELLOW }] },
    ] });
    return (t, under, over) => {
      const off = gone(s, t);
      over.c.save();
      over.c.globalAlpha = off;
      const over1 = at(t, clear, 0.8);
      a.x = lerp(530, 160, over1);
      a.draw(over, t, at(t, 0.1, 0.6, clamp));
      // The three shapes, beside the lines they are.
      const row = (n, words) => [a.x - 78, a.spot(n, words, t).start[1]];
      const beside = at(t, 0.1, 0.6);
      over.claim(row(0, "##")[0], row(0, "##")[1] + 18, { who: "tomas", label: "A2", p: at(t, tClaim - 0.1, 0.5, clamp) * beside, size: 0.86 });
      over.doc(row(1, "-")[0], row(1, "-")[1] + 40, { who: "tomas", icon: "clock", p: at(t, tEv - 0.1, 0.5, clamp), size: 0.92 });
      over.why(row(2, "-")[0], row(2, "-")[1] + 26, { p: at(t, tArg - 0.1, 0.5, clamp), size: 1.15 });
      over.about(row(3, "-")[0], row(3, "-")[1] + 8, pop(at(t, tLim - 0.1, 0.5, clamp)), 1, () => over.icon("flag", 0, 0, 66, "#fff", 2));
      b.draw(over, t, at(t, tLog - 0.7, 0.6, clamp));
      // Footnote, source, record.
      const note = a.spot(1, "[^build]", t);
      const src = a.spot(4, "/evidence/tomas/", t);
      const side = a.x + a.w - 26;
      // Out along the row, down the margin, across to the record: never over the text.
      send(over, [note.end[0] + 12, note.end[1]], [side, note.end[1]], tFollow - 0.35, 0.3, t, YELLOW, { keep: 0.8 });
      send(over, [side, note.end[1]], [side, src.start[1]], tFollow - 0.05, 0.4, t, YELLOW, { bend: "v", keep: 0.8 });
      send(over, [side, src.start[1]], [b.x, 330], tLog - 0.75, 0.6, t, YELLOW, { keep: 0.8 });
      // And under the record, the spreadsheet it was read from.
      const sheet = at(t, t80 + 1.6, 0.6, clamp);
      over.flow([1552, 792], [1552, 850], { color: WHO.tomas, p: at(t, t80 + 1.4, 0.4), t, sparks: 1, bend: "v" });
      over.doc(1552, 916, { who: "tomas", icon: "grid", p: sheet, size: 1.05 });
      over.text(x.sheet.split("/").at(-1), 1552, 1002, 32, { weight: 600, alpha: sheet, color: "#d5deea" });
      over.c.restore();
    };
  },

  /** Nora's agent reads Tomas's claim, and finds what is wrong with it in Priya's record. */
  review(s, w) {
    const x = w.text.review;
    const c = (id, word, n) => w.cue(s, id, word, n);
    const tNora = c("rev1", "Nora");
    const tCatch = c("rev2", "catches");
    const tNo = c("rev2", "there's no record");
    const tPriya = c("rev2", "Priya");
    const tPlan = c("rev2", "Planned");
    const tFix = c("rev3", "fixes");
    const wrong = "Port Wren's duration in weeks is not in the records.";
    const box = { w: 885, size: 30 };
    const a = new Term({ ...box, x: 50, y: 100, h: 490, who: "tomas", title: "approach-claims.md", blocks: [
      { text: x.draft, how: "lines", from: 0.3, to: 0.6, lit: [{ words: wrong, at: tNo - 0.1, color: RED, strike: tFix + 0.5 }] },
    ] });
    const b = new Term({ ...box, x: 985, y: 100, h: 490, who: "nora", title: `nora's agent · ${w.text.model}`, blocks: [
      { text: x.ask, mark: ">", how: "type", from: tNora, to: c("rev1", "wrote"), tone: "#93a3b8" },
      { text: x.found, how: "type", from: tCatch - 0.2, to: tPriya + 0.4, lit: [{ words: "Port Wren planned 16 weeks and took 22", at: tPlan, color: YELLOW }] },
    ] });
    const r = new Term({ ...box, x: 985, y: 665, h: 345, who: "priya", title: "port-wren-2025-closeout.md", blocks: [
      { text: x.record, how: "lines", from: tPriya - 0.4, to: tPriya - 0.2, lit: [{ words: "The job was planned for 16 weeks and took 22.", at: tPlan, color: YELLOW }] },
    ] });
    const f = new Term({ ...box, x: 50, y: 665, h: 345, who: "tomas", title: `tomas's agent · ${w.text.model}`, blocks: [
      { text: x.fixed, mark: ">", how: "type", from: tFix - 0.1, to: tFix + 1.7, lit: [{ words: "Port Wren 16 to 22", at: tFix + 1.7, color: GREEN }] },
    ] });
    return (t, under, over) => {
      over.c.save();
      over.c.globalAlpha = gone(s, t);
      a.draw(over, t, at(t, 0.1, 0.6, clamp));
      b.draw(over, t, at(t, tNora - 0.5, 0.6, clamp));
      r.draw(over, t, at(t, tPriya - 0.6, 0.6, clamp));
      f.draw(over, t, at(t, tFix - 0.6, 0.6, clamp));
      send(over, [935, 330], [985, 330], tNora - 0.1, 0.5, t, WHO.tomas, { keep: 0.8 });
      send(over, [1430, 665], [1430, 592], tPriya + 0.1, 0.5, t, WHO.priya, { bend: "v", keep: 0.8 });
      send(over, [985, 530], [935, 740], c("rev3", "Tomas"), 0.6, t, WHO.nora, { keep: 0.8 });
      send(over, [490, 665], [490, 592], tFix + 1.8, 0.5, t, GREEN, { bend: "v", keep: 0.8 });
      // Whose each one is.
      over.face(875, 100, { who: "tomas", p: at(t, 0.3, 0.5, clamp), size: 0.74, name: false });
      bot(over, 1810, 100, { who: "nora", p: at(t, tNora - 0.3, 0.5, clamp), size: 1.05, wob: t > tNora && t < tCatch ? Math.sin(t * 20) * 0.08 : 0 });
      over.face(1810, 665, { who: "priya", p: at(t, tPriya - 0.3, 0.5, clamp), size: 0.74, name: false });
      bot(over, 875, 665, { who: "tomas", p: at(t, tFix - 0.3, 0.5, clamp), size: 1.05 });
      over.about(116, 555, pop(at(t, tFix + 2.2, 0.45, clamp)), 1, () => mark(over, true, 34));
      over.c.restore();
    };
  },

  /** Code says no; one model tells another what to fix; code says yes. Then four things that never get in. */
  refuse(s, w) {
    const x = w.text.refuse;
    const c = (id, word, n) => w.cue(s, id, word, n);
    const tSends = c("ref1", "sends");
    const tNo = c("ref1", "refused");
    const tWhy = c("ref1", "one footnote");
    const tTells = c("ref2", "tells");
    const tFix = c("ref2", "fix only");
    const tDoes = c("ref2", "It does");
    const tIn = c("ref2", "goes in");
    const t3 = c("ref3");
    const tries = [c("ref3", "pay") - 1.1, c("ref3", "pay") - 0.1, c("ref3", "health") - 0.1, c("ref3", "All four")];
    const g = new Term({ x: 180, y: 60, w: 1560, h: 290, who: "team", title: "the team's brain · code", size: 31, blocks: [
      { text: x.no, how: "lines", from: tNo - 0.05, to: tNo, gap: 0, tone: "#ff8fa3", lit: [{ words: "footnote [^ask3] matches no `sources[].id`", at: tWhy, until: t3 - 0.1, color: RED }] },
      { text: x.yes, how: "lines", from: tIn - 0.05, to: tIn, tone: "#7fe0b0" },
      ...x.tries.map((text, i) => ({ text, how: "lines", from: tries[i] - 0.02, to: tries[i], tone: "#ff8fa3", gap: 0 })),
    ] });
    const p = new Term({ x: 100, y: 450, w: 835, h: 540, who: "priya", title: `priya · ${w.text.model}`, size: 32, blocks: [
      { text: x.ask, mark: ">", how: "type", from: tTells - 0.6, to: tFix + 0.8, lit: [{ words: "Fix only that.", at: tFix + 0.6, until: t3 }] },
    ] });
    const q = new Term({ x: 985, y: 450, w: 835, h: 540, who: "priya", title: `priya's agent · ${w.text.model}`, size: 32, blocks: [
      { text: x.fix, mark: ">", how: "type", from: tDoes - 0.4, to: tIn - 0.3, lit: [{ words: "`[^ask3]` to `[^ask-3]`", at: tIn - 0.4, until: t3, color: GREEN }] },
    ] });
    // What was tried, and whose it was.
    const what = [["nora", "mail"], ["tomas", "leaf"], ["priya", "euro"], ["tomas", "leaf"]];
    return (t, under, over) => {
      const pen = over;
      pen.c.save();
      pen.c.globalAlpha = gone(s, t);
      const last = at(t, t3 - 0.2, 0.7);
      g.h = lerp(290, 670, last);
      g.fit = Math.floor((g.h - 96) / g.lh);
      const hot = during(t, tNo, tNo + 1.2, 0.2) + tries.reduce((a, k) => a + during(t, k, k + 0.5, 0.15), 0);
      if (hot > 0) {
        pen.c.save();
        pen.c.globalAlpha *= clamp(hot);
        pen.c.shadowColor = RED;
        pen.c.shadowBlur = 90;
        pen.c.fillStyle = RED;
        pen.c.beginPath();
        pen.c.roundRect(g.x, g.y, g.w, g.h, 18);
        pen.c.fill();
        pen.c.restore();
      }
      g.draw(pen, t, at(t, 0.1, 0.6, clamp));
      // Her file goes up, and comes back.
      const X = 960;
      const go = clamp((t - tSends + 0.1) / Math.max(0.4, tNo - tSends + 0.05));
      const back = clamp((t - tNo) / 0.9);
      const show = 1 - at(t, tTells - 0.9, 0.4);
      if (show > 0) {
        pen.c.save();
        pen.c.globalAlpha *= show;
        pen.face(X, 900, { who: "priya", p: at(t, c("ref1", "Priya") - 0.5, 0.5, clamp), size: 1.15, name: false });
        pen.doc(X, back > 0 ? lerp(420, 720, 1 - (1 - back) ** 2) : lerp(790, 420, go * go), { who: "priya", icon: "script", p: at(t, tSends - 0.5, 0.4, clamp), size: 1.05, color: back > 0 ? RED : undefined });
        pen.c.restore();
      }
      pen.ring(X, 356, tNo, t, RED, 220, 0.9);
      if (last < 1) {
        pen.c.save();
        pen.c.globalAlpha *= 1 - last;
        p.draw(pen, t, at(t, tTells - 0.9, 0.6, clamp));
        q.draw(pen, t, at(t, tTells - 0.6, 0.6, clamp));
        send(pen, [520, 352], [520, 448], tTells - 0.6, 0.45, t, RED, { bend: "v", keep: 0.7 });
        send(pen, [935, 720], [985, 720], tFix + 0.9, 0.3, t, WHO.priya, { keep: 0.8 });
        send(pen, [1400, 448], [1400, 352], tIn - 0.5, 0.45, t, GREEN, { bend: "v", keep: 0.8 });
        bot(pen, 875, 450, { who: "priya", p: at(t, tTells - 0.5, 0.5, clamp), size: 1.05 });
        bot(pen, 1760, 450, { who: "priya", p: at(t, tTells - 0.3, 0.5, clamp), size: 1.05 });
        pen.c.restore();
      }
      const wall = g.y + g.h + 66;
      what.forEach(([who, icon], i) => {
        const x0 = 510 + i * 300;
        const up = clamp((t - tries[i] + 0.45) / 0.45);
        const down = clamp((t - tries[i]) / 0.8);
        if (up <= 0) return;
        const y = down > 0 ? lerp(wall, 900, 1 - (1 - down) ** 2) : lerp(1010, wall, up * up);
        pen.doc(x0, y, { who, icon, p: clamp(up * 3), size: 1.15, color: down > 0 && down < 0.6 ? RED : undefined });
        pen.ring(x0, g.y + g.h + 8, tries[i], t, RED, 130, 0.7);
        pen.about(x0 + 46, y + 56, pop(at(t, tries[i] + 0.5, 0.4, clamp)), 1, () => {
          pen.c.beginPath();
          pen.c.arc(0, 0, 32, 0, 7);
          pen.c.fillStyle = WHO[who];
          pen.c.fill();
          pen.icon("lock", 0, -2, 40, INK, 2.3);
        });
      });
      pen.c.restore();
    };
  },

  /** The same way back from the command line, beside the map. */
  trace(s, w) {
    const x = w.text.trace;
    const c = (id, word, n) => w.cue(s, id, word, n);
    const tAsk = c("tra1", "Ask");
    const tOut = c("tra1", "prints");
    const words = ["The deck", "the price", "the days", "the log", "the spreadsheet"].map((k) => c("tra2", k));
    const files = x.out.split("\n").filter((l) => l.trim() !== "...").map((l) => l.trim());
    const shown = files.map((l) => (l.startsWith("<- ") ? l.replace(/^<- \w+: /, "") : l).split("  [")[0].split(" (")[0].split(" - ")[0]);
    const a = new Term({ x: 40, y: 40, w: 1070, h: 990, who: "team", title: "the team's brain", size: 27, blocks: [
      { text: x.cmd, mark: "$", how: "type", from: tAsk, to: tOut - 0.1 },
      { text: x.out, how: "lines", from: tOut, to: tOut + 1.1, lit: shown.map((words_, i) => ({ words: words_, at: words[i] - 0.1, color: ["priya", "priya", "tomas", "tomas", "tomas"].map((k) => WHO[k])[i] })) },
    ] });
    const K = 0.46;
    const mid = [1512, 540];
    const put = ([px, py]) => [mid[0] + (px - 960) * K, mid[1] + (py - 540) * K];
    return (t, under, over) => {
      const off = gone(s, t);
      const m = layout(w);
      const way = thread(w);
      const mine = onThread(way);
      const show = at(t, 0.2, 0.8);
      const focus = at(t, words[0] - 0.3, 0.7);
      for (const [n, p] of w.pages) {
        const [px, py] = put(m.pages.get(n));
        const k = PK * K;
        p.place(px - 960 * k, py - 540 * k, k, show * off * (n === PAGE ? 1 : lerp(1, 0.35, focus)));
        p.all(1);
      }
      under.c.save();
      under.c.globalAlpha = off;
      under.c.translate(...mid);
      under.c.scale(K, K);
      under.c.translate(-960, -540);
      drawMap(w, under, t, { grow: show, dim: (kind, id) => (mine(kind, id) ? 1 : lerp(0.8, 0.2, focus)) });
      under.c.restore();
      over.c.save();
      over.c.globalAlpha = off;
      a.draw(over, t, at(t, 0.1, 0.6, clamp));
      // Each line of the output, to the place on the map it is; under the map's own labels.
      if (a.rows) [0, 1, 2, 4].forEach((stop, i) => {
        const from = a.spot(1, shown[i], t).end;
        over.flow([Math.min(1098, from[0] + 14), from[1]], put(way[stop].at), { color: i < 2 ? WHO.priya : WHO.tomas, p: at(t, words[i] - 0.1, 0.5), t, w: 4, sparks: 2, alpha: lerp(0.9, 0.35, at(t, words[i] + 1.4, 0.8)) });
      });
      over.c.save();
      over.c.translate(...mid);
      over.c.scale(K, K);
      over.c.translate(-960, -540);
      const when = [words[0], words[1], words[2], words[3] - 0.45, words[3]];
      drawThread(over, way, when, t, { size: 0.62 });
      over.c.restore();
      over.c.restore();
    };
  },

  /** What still rests on the old number. */
  flag(s, w) {
    const x = w.text.flag;
    const c = (id, word, n) => w.cue(s, id, word, n);
    const tTells = c("flg1", "tells");
    const tOld = c("flg1", "old number");
    const tFlag = c("flg1", "flagged");
    const a = new Term({ x: 170, y: 150, w: 1580, h: 760, who: "team", title: "the team's brain", size: 34, blocks: [
      { text: x.cmd, mark: "$", how: "type", from: 0.6, to: tTells + 0.1 },
      { text: x.out, how: "lines", from: tTells + 0.3, to: tTells + 0.9, lit: [
        { words: "was \"23 requests were open on 2026-09-30.\"", at: tOld - 0.2, color: RED },
        { words: "2026-10-23-review-of-client-claims.md", at: c("flg1", "This review") - 0.1, color: WHO.nora },
        { words: "5 flagged edge(s) in 4 concept(s)", at: tFlag, color: YELLOW },
      ] },
    ] });
    return (t, under, over) => {
      const off = gone(s, t);
      const m = layout(w);
      for (const [n, p] of w.pages) {
        const [px, py] = m.pages.get(n);
        p.place(px - PW / 2, py - PH / 2, PK, 0.25 * off);
        p.all(1);
      }
      under.c.save();
      under.c.globalAlpha = off;
      drawMap(w, under, t, { dim: () => 0.35 });
      under.c.restore();
      over.c.save();
      over.c.globalAlpha = off;
      a.draw(over, t, at(t, 0.1, 0.6, clamp));
      over.about(1720, 160, pop(at(t, tFlag - 0.1, 0.45, clamp)), 1, () => {
        const k = over.c;
        k.beginPath();
        k.arc(0, 0, 56, 0, 7);
        k.fillStyle = YELLOW;
        k.shadowColor = YELLOW;
        k.shadowBlur = 40;
        k.fill();
        k.shadowBlur = 0;
        over.icon("flag", 3, 0, 64, INK, 2.4);
      });
      over.c.restore();
    };
  },
};

function mark(pen, ok, r) {
  const { c } = pen;
  c.beginPath();
  c.arc(0, 0, r, 0, 7);
  c.fillStyle = ok ? GREEN : RED;
  c.shadowColor = c.fillStyle;
  c.shadowBlur = 24;
  c.fill();
  c.shadowBlur = 0;
  pen.icon("check", 0, 0, r * 1.45, INK, 3.2);
}
