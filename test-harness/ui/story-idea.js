// Where claim, argument and evidence come from: the safety case, as people
// in nuclear power, aviation and medical devices write it. Everything here
// is in white, since it is nobody's in the story; the colours come in when
// the shape is handed over to the three of them.

import { GREEN, INK, RED, WHO, at, clamp, during, lerp, pop, rnd } from "./story-kit.js";

const PALE = "#e6ecf5";

/** A cooling tower, with steam that keeps rising. */
function tower(pen, x, y, k, alpha, t, steam = 1) {
  pen.about(x, y, k, alpha, () => {
    const c = pen.c;
    for (let i = 0; i < 9; i++) {
      const u = (t * 0.22 + i / 9) % 1;
      c.save();
      c.globalAlpha *= 0.34 * Math.sin(u * Math.PI) * steam;
      c.beginPath();
      c.arc(Math.sin(i * 2.4 + u * 3) * 26 + u * 46, -118 - u * 190, 24 + u * 46, 0, 7);
      c.fillStyle = PALE;
      c.fill();
      c.restore();
    }
    const side = (s) => {
      c.moveTo(s * 104, 120);
      c.bezierCurveTo(s * 62, 20, s * 46, -40, s * 72, -116);
    };
    c.beginPath();
    c.moveTo(-104, 120);
    c.bezierCurveTo(-62, 20, -46, -40, -72, -116);
    c.lineTo(72, -116);
    c.bezierCurveTo(46, -40, 62, 20, 104, 120);
    c.closePath();
    c.fillStyle = "#1d2938";
    c.fill();
    c.lineWidth = 7;
    c.lineCap = c.lineJoin = "round";
    c.strokeStyle = PALE;
    c.beginPath();
    side(-1);
    side(1);
    c.moveTo(-72, -116);
    c.lineTo(72, -116);
    c.moveTo(-128, 120);
    c.lineTo(128, 120);
    c.stroke();
  });
}

/** A plane from above, on its way. */
function plane(pen, x, y, k, alpha, turn = 0) {
  pen.about(x, y, k, alpha, () => {
    const c = pen.c;
    c.rotate(turn);
    c.beginPath();
    for (const s of [1, -1]) {
      const p = [[0, -128], [16 * s, -96], [16 * s, -34], [128 * s, 34], [128 * s, 58], [16 * s, 26], [12 * s, 88], [46 * s, 114], [46 * s, 130], [0, 118]];
      p.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b)));
      c.closePath();
    }
    c.fillStyle = "#1d2938";
    c.lineWidth = 7;
    c.lineJoin = "round";
    c.strokeStyle = PALE;
    c.stroke();
    c.fill();
  });
}

/** A heartbeat running across. */
function beat(pen, x, y, w, t, alpha, color = GREEN) {
  if (alpha <= 0) return;
  const c = pen.c;
  c.save();
  c.globalAlpha *= alpha;
  c.lineWidth = 7;
  c.lineCap = c.lineJoin = "round";
  c.strokeStyle = color;
  c.shadowColor = color;
  c.shadowBlur = 20;
  const wave = (u) => {
    const v = (((u * 1.6) % 1) + 1) % 1;
    return v > 0.4 && v < 0.46 ? -18 : v >= 0.46 && v < 0.5 ? 26 : v >= 0.5 && v < 0.56 ? -92 : v >= 0.56 && v < 0.62 ? 48 : 0;
  };
  c.beginPath();
  for (let i = 0; i <= 90; i++) {
    const u = i / 90;
    const py = y + wave(u - t * 0.42) * Math.sin(u * Math.PI);
    if (i) c.lineTo(x - w / 2 + u * w, py);
    else c.moveTo(x - w / 2 + u * w, py);
  }
  c.stroke();
  c.restore();
}

/** The pump: a bag, drops that fall at one pace, and the line to the patient. */
function pump(pen, x, y, k, alpha, t) {
  pen.about(x, y, k, alpha, () => {
    const c = pen.c;
    c.lineWidth = 7;
    c.lineCap = c.lineJoin = "round";
    c.strokeStyle = PALE;
    c.fillStyle = "#1d2938";
    c.beginPath();
    c.roundRect(-150, -210, 116, 158, 20);
    c.fill();
    c.stroke();
    c.save();
    c.beginPath();
    c.roundRect(-144, -204, 104, 146, 16);
    c.clip();
    c.fillStyle = "#4aa8e8";
    const level = -150 + Math.sin(t * 2) * 2;
    c.fillRect(-150, level, 116, 140);
    c.restore();
    c.beginPath();
    c.moveTo(-92, -52);
    c.lineTo(-92, -22);
    c.stroke();
    // The chamber, and a drop every so often.
    c.beginPath();
    c.roundRect(-118, -22, 52, 88, 12);
    c.stroke();
    const u = (t * 1.25) % 1;
    c.fillStyle = "#7cc7ff";
    c.beginPath();
    c.arc(-92, -10 + u * u * 62, 8, 0, 7);
    c.fill();
    c.beginPath();
    c.moveTo(-92, 66);
    c.bezierCurveTo(-92, 160, 20, 150, 60, 96);
    c.stroke();
    // The patient.
    c.beginPath();
    c.arc(118, 40, 76, 0, 7);
    c.fillStyle = "#1d2938";
    c.fill();
    c.stroke();
    pen.icon("person", 118, 42, 92, PALE, 1.9);
  });
}

/** "Trust me, bro", in a bubble that does not hold. */
function bubble(pen, x, y, p, fall) {
  pen.about(x + fall * 60, y + fall * fall * 760, pop(p), clamp(p * 2) * (1 - clamp(fall * 1.3 - 0.4)), () => {
    const c = pen.c;
    c.rotate(fall * 0.7);
    c.beginPath();
    c.roundRect(-250, -78, 500, 156, 46);
    c.moveTo(-96, 60);
    c.lineTo(-214, 134);
    c.lineTo(-170, 60);
    c.closePath();
    c.fillStyle = fall > 0 ? RED : "#fff";
    c.shadowColor = "#0009";
    c.shadowBlur = 40;
    c.fill();
    c.shadowBlur = 0;
    pen.text("trust me, bro", 0, 2, 66, { color: fall > 0 ? "#fff" : INK, weight: 750 });
  });
}

// The case, pulled back: one claim over smaller ones, each on its argument and its tests.
const TREE = (() => {
  const nodes = [{ kind: "claim", at: [960, 300], who: null }];
  const edges = [];
  ["nora", "tomas", "priya"].forEach((who, i) => {
    const x = 960 + (i - 1) * 470;
    nodes.push({ kind: "claim", at: [x, 500], who }, { kind: "why", at: [x, 640], who });
    edges.push([[x, 500], [960, 300], who], [[x, 640], [x, 500], who]);
    for (let k = 0; k < 3; k++) {
      const dx = x + (k - 1) * 132;
      nodes.push({ kind: "doc", at: [dx, 830], who, icon: ["bars", "check", "list"][k] });
      edges.push([[dx, 830], [x, 640], who]);
    }
  });
  return { nodes, edges };
})();

export const idea = {
  idea(s, w) {
    const c = (id, word, n) => w.cue(s, id, word, n);
    const tNuc = c("idea1", "nuclear");
    const tAir = c("idea1", "aviation");
    const tMed = c("idea1", "medical");
    const tSwitch = c("idea1", "switch on");
    const tBro = c("idea1", "trust me");
    const t2 = c("idea2");
    const tPump = c("idea2", "a pump");
    const tClaim = c("idea2", "The claim");
    const tDose = c("idea2", "right dose");
    const tTests = c("idea3", "tests");
    const tWhy = c("idea3", "argument");
    const tElse = c("idea4", "somebody");
    const tFormal = c("idea4", "formal");
    const tName = c("idea4", "safety case");
    const t5 = c("idea5");
    const tWork = c("idea5", "everyday");
    const tProp = c("idea5", "proposal");
    const E = [420, 560];
    const A = [960, 560];
    const C = [1490, 560];
    return (t, under, over) => {
      const pen = over;
      const cx = pen.c;

      // ── three places where being wrong is not an option ──
      const one = at(t, tSwitch - 0.35, 0.8);
      const gone = at(t, t2 - 0.15, 0.6);
      if (gone < 1) {
        cx.save();
        cx.globalAlpha = 1 - gone;
        const pn = at(t, Math.min(0.3, tNuc - 0.5), 0.6, clamp);
        tower(pen, lerp(400, 660, one), lerp(520, 640, one), pop(pn) * lerp(1, 1.75, one), 1, t, 1);
        const pa = at(t, tAir - 0.25, 0.7, clamp);
        plane(pen, 960 + one * 700, 500 + 26 * Math.sin(t * 1.3) - one * 520, pop(pa), clamp(pa * 2) * (1 - one), 0.5 + 0.05 * Math.sin(t * 1.1) + one * 0.4);
        const pm = at(t, tMed - 0.25, 0.6, clamp) * (1 - one);
        pen.about(1520, 500, pop(pm), pm, () => {
          cx.beginPath();
          cx.roundRect(-150, -108, 300, 216, 26);
          cx.fillStyle = "#1d2938";
          cx.fill();
          cx.lineWidth = 7;
          cx.strokeStyle = PALE;
          cx.stroke();
          beat(pen, 0, 10, 250, t, 1);
        });
        // The switch goes over, and nobody is reassured.
        const sw = at(t, tSwitch - 0.05, 0.5, clamp);
        pen.about(1130, 800, pop(sw), 1, () => {
          const on = at(t, tSwitch + 0.45, 0.25);
          cx.beginPath();
          cx.roundRect(-96, -48, 192, 96, 48);
          cx.fillStyle = on > 0.5 ? RED : "#2b394d";
          cx.shadowColor = RED;
          cx.shadowBlur = 50 * on;
          cx.fill();
          cx.shadowBlur = 0;
          cx.beginPath();
          cx.arc(lerp(-48, 48, on), 0, 38, 0, 7);
          cx.fillStyle = "#fff";
          cx.fill();
        });
        bubble(pen, 1280, 430, at(t, tBro - 0.15, 0.45, clamp), clamp((t - tBro - 1.05) / 0.9));
        cx.restore();
      }

      // ── one claim, on its evidence, by an argument ──
      const back = at(t, tFormal - 0.3, 1.1); // the camera pulls back
      const onto = at(t, tPump - 0.2, 0.7);
      if (t > t2 - 0.2 && back < 1) {
        const up = at(t, tClaim - 0.3, 0.8);
        pump(pen, lerp(960, 960, up), lerp(520, 236, up), lerp(1.55, 0.78, up) * pop(onto), 1 - back, t);
        beat(pen, 960 + lerp(420, 250, up), lerp(585, 270, up), lerp(330, 190, up), t, onto * (1 - back));
        cx.save();
        cx.globalAlpha = 1 - back;
        const pull = lerp(1, 0.4, back);
        cx.translate(960, 300);
        cx.scale(pull, pull);
        cx.translate(-960, -lerp(300, 560, back));
        const pc = at(t, tClaim, 0.5, clamp);
        const pw = at(t, tWhy - 0.1, 0.55, clamp);
        // Three places to fill.
        const three = c("idea2", "three parts");
        const open = [0, 1, 2].map((i) => at(t, three - 0.35 + i * 0.2, 0.5, clamp));
        const aside = lerp(1, 0.16, during(t, tPump - 0.3, tClaim + 0.1, 0.5));
        [E, A, C].forEach((place, i) => {
          const full = [at(t, tTests + 0.75, 0.6), pw, pc][i];
          pen.outlines([0, 1, 2].map((k) => (k === i ? place : [-900, 0])), [2.1, 2.3, 1.55], (1 - clamp(full * 2)) * aside, undefined, open);
        });
        // The tests come in one at a time, and they land in the band.
        const from = c("idea3") + 0.05;
        const file = at(t, tTests + 0.75, 0.6);
        const chart = at(t, from, 0.5) * (1 - file);
        if (chart > 0) pen.about(...E, lerp(0.35, 1, 1 - file), chart, () => {
          cx.beginPath();
          cx.roundRect(-250, -150, 500, 300, 18);
          cx.fillStyle = "#141d29";
          cx.fill();
          cx.lineWidth = 4;
          cx.strokeStyle = PALE;
          cx.stroke();
          cx.fillStyle = `${GREEN}33`;
          cx.fillRect(-236, -44, 472, 88);
          for (let i = 0; i < 34; i++) {
            const q = clamp((t - from - 0.25 - i * 0.042) / 0.3);
            if (q <= 0) continue;
            cx.beginPath();
            cx.arc(-222 + i * 13.4, (rnd(i, 5) - 0.5) * 66 - (1 - q) ** 2 * 130, 7.5, 0, 7);
            cx.fillStyle = GREEN;
            cx.fill();
          }
        });
        pen.flow([E[0] + 130, E[1]], [C[0] - 200, C[1]], { color: PALE, p: at(t, tWhy + 0.15, 0.7), t, w: 8, sparks: 4 });
        pen.doc(...E, { who: "client", color: PALE, icon: "bars", p: file, size: 2.1 });
        pen.why(...A, { p: pw, size: 2.3 });
        pen.claim(...C, { who: "client", color: PALE, label: "right dose", p: pc, size: 1.55, fs: 46, lit: 0.6 + 0.9 * during(t, tDose, tDose + 1) });
        [["claim", C[0], pc], ["evidence", E[0], at(t, c("idea3", "evidence") - 0.05, 0.5, clamp)], ["argument", A[0], pw]].forEach(([word, x, p]) => pen.text(word, x, 768, 58, { weight: 650, alpha: clamp(p) }));
        // Somebody else walks back along it.
        const come = at(t, tElse - 0.15, 0.5, clamp);
        const walk = at(t, tElse + 0.35, Math.max(1, tFormal - tElse - 0.9));
        const ix = lerp(C[0], E[0], walk);
        if (come > 0) {
          pen.about(ix, 930, pop(come), 1, () => {
            cx.beginPath();
            cx.arc(0, 0, 46, 0, 7);
            cx.fillStyle = "#fff";
            cx.fill();
            pen.icon("person", 0, 0, 54, INK, 2.1);
          });
          cx.lineWidth = 9;
          cx.strokeStyle = "#ffd27a";
          cx.beginPath();
          cx.arc(ix, 560, 118 * pop(come), 0, 7);
          cx.moveTo(ix + 20, 678);
          cx.lineTo(ix + 14, 872);
          cx.stroke();
          for (const [x, y] of [[C[0] + 168, C[1] - 74], [A[0] + 60, A[1] - 74], [E[0] + 92, E[1] - 110]]) {
            const u = (C[0] - x + 100) / (C[0] - E[0] + 100);
            pen.about(x, y, pop(at(t, tElse + 0.35 + u * Math.max(1, tFormal - tElse - 0.9), 0.35, clamp)), 1, () => {
              cx.beginPath();
              cx.arc(0, 0, 32, 0, 7);
              cx.fillStyle = GREEN;
              cx.fill();
              pen.icon("check", 0, 0, 46, INK, 3.2);
            });
          }
        }
        cx.restore();
      }

      // ── and that is one of many in a case ──
      if (back > 0) {
        const mine = at(t, tWork - 0.1, 0.9); // handed over: the colours come in
        const grow = (k) => at(t, tFormal - 0.1 + k * 0.16, 0.6, clamp);
        const tone = (who) => (mine > 0.02 && who ? WHO[who] : PALE);
        const order = { claim: 0, why: 2, doc: 3 };
        cx.save();
        cx.globalAlpha = back;
        for (const [a, b, who] of TREE.edges) pen.flow(a, b, { color: tone(who), p: at(t, tFormal + 0.35 + (a[1] > 700 ? 0.3 : 0), 0.7), t: t + a[0] * 0.003, w: 5, sparks: 2, bend: "v" });
        TREE.nodes.forEach((n, i) => {
          const p = grow(n.at[1] === 300 ? 0 : order[n.kind] + 1 + (i % 5) * 0.2);
          if (n.kind === "why") pen.why(...n.at, { p, size: 1 });
          else if (n.kind === "doc") pen.doc(...n.at, { who: "client", color: tone(n.who), icon: n.icon, p, size: 0.86 });
          else pen.about(...n.at, pop(p) * (n.at[1] === 300 ? 1.25 : 0.9), 1, () => {
            cx.beginPath();
            cx.roundRect(-86, -38, 172, 76, 38);
            cx.fillStyle = tone(n.who);
            cx.shadowColor = tone(n.who);
            cx.shadowBlur = 30;
            cx.fill();
            cx.shadowBlur = 0;
            pen.icon("check", 0, 0, 52, INK, 3);
          });
        });
        // The three trades it belongs to, over the top of it; then the page it is for here.
        const swap = at(t, tProp - 0.45, 0.6);
        const tr = at(t, tFormal + 0.5, 0.6, clamp) * (1 - swap);
        if (tr > 0) {
          tower(pen, 730, 158, 0.52 * pop(tr), 1, t, 0.8);
          plane(pen, 960, 142, 0.56 * pop(tr), 1, 0.5);
          pen.about(1190, 146, pop(tr) * 0.56, 1, () => {
            cx.beginPath();
            cx.roundRect(-150, -108, 300, 216, 26);
            cx.fillStyle = "#1d2938";
            cx.fill();
            cx.lineWidth = 8;
            cx.strokeStyle = PALE;
            cx.stroke();
            beat(pen, 0, 10, 250, t, 1);
          });
        }
        pen.text("safety case", 960, 978, 74, { serif: true, alpha: at(t, tName - 0.15, 0.4) * (1 - at(t, t5 - 0.1, 0.4)) });
        if (swap > 0) pen.about(960, 138, pop(swap), 1, () => {
          cx.beginPath();
          cx.roundRect(-150, -92, 300, 184, 12);
          cx.fillStyle = "#fff";
          cx.shadowColor = "#fff";
          cx.shadowBlur = 40;
          cx.fill();
          cx.shadowBlur = 0;
          cx.fillStyle = "#0a7a5c";
          [52, 74, 96, 118].forEach((h, i) => cx.fillRect(-106 + i * 58, 66 - h * at(t, tProp - 0.2 + i * 0.1, 0.5), 38, h * at(t, tProp - 0.2 + i * 0.1, 0.5)));
        });
        cx.restore();
      }
    };
  },
};
