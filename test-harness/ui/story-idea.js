// Where claim, argument and evidence come from: the safety case, as people who
// run nuclear power plants write it. One example all the way through: a
// reactor that stays hot, and the pump that has to keep turning. Everything
// here is in white, since it is nobody's in the story; the colours come in
// when the shape is handed over to the three of them.

import { GREEN, INK, RED, WHO, at, clamp, during, lerp, pop } from "./story-kit.js";
import { HELD_LOOP } from "./talk.js";

const PALE = "#e6ecf5";
const BODY = "#1d2938";
const DEAD = "#52627a";
const HOT = "#ff8a4a";

/** How often the picture has gone round. What moves by whole turns of this runs on in a wait, and closes. */
const rounds = (pen, t) => (t + pen.idle) / HELD_LOOP;

/** Steam or smoke: `n` puffs that rise and are gone. */
function puffs(pen, t, x, y, { n, size, rise, drift, times, alpha }) {
  const c = pen.c;
  for (let i = 0; i < n; i++) {
    const u = (rounds(pen, t) * times + i / n) % 1;
    c.save();
    c.globalAlpha *= alpha * Math.sin(u * Math.PI);
    c.beginPath();
    c.arc(x + Math.sin(i * 2.4 + u * 3) * drift + u * drift * 1.8, y - u * rise, size * (1 + u * 1.9), 0, 7);
    c.fillStyle = PALE;
    c.fill();
    c.restore();
  }
}

/** A cooling tower, with steam that keeps rising. */
function tower(pen, x, y, k, alpha, t, steam = 1) {
  pen.about(x, y, k, alpha, () => {
    const c = pen.c;
    puffs(pen, t, 0, -118, { n: 9, size: 24, rise: 190, drift: 26, times: 2, alpha: 0.34 * steam });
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
    c.fillStyle = BODY;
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

/** A switch, off to the left and on to the right. */
function toggle(pen, x, y, k, alpha, on) {
  pen.about(x, y, k, alpha, () => {
    const c = pen.c;
    c.beginPath();
    c.roundRect(-96, -48, 192, 96, 48);
    c.fillStyle = on > 0.5 ? RED : "#2b394d";
    c.shadowColor = RED;
    c.shadowBlur = 50 * on;
    c.fill();
    c.shadowBlur = 0;
    c.beginPath();
    c.arc(lerp(-48, 48, on), 0, 38, 0, 7);
    c.fillStyle = "#fff";
    c.fill();
  });
}

/** The reactor: a vessel, and a core that is hot when it runs (`on`) and hot when it does not. */
function reactor(pen, x, y, k, t, on) {
  pen.about(x, y, k, 1, () => {
    const c = pen.c;
    const breath = 0.5 + 0.5 * Math.sin(rounds(pen, t) * 4 * 2 * Math.PI);
    const heat = lerp(0.74, 1, on) + 0.1 * breath;
    c.beginPath();
    c.roundRect(-112, -200, 224, 400, 108);
    c.fillStyle = BODY;
    c.fill();
    const g = c.createRadialGradient(0, 46, 20, 0, 46, 260);
    g.addColorStop(0, `rgba(255,138,74,${0.8 * heat})`);
    g.addColorStop(0.45, `rgba(255,120,60,${0.3 * heat})`);
    g.addColorStop(1, "rgba(255,120,60,0)");
    c.fillStyle = g;
    c.fillRect(-270, -220, 540, 540);
    // The rods that stop it come down between the ones that burn.
    c.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.moveTo(-68 + i * 34, -22);
      c.lineTo(-68 + i * 34, 116);
      c.lineWidth = 17;
      c.strokeStyle = on > 0.5 ? "#ffe9d2" : HOT;
      c.shadowColor = HOT;
      c.shadowBlur = 40 * heat;
      c.stroke();
    }
    c.shadowBlur = 0;
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(-51 + i * 34, -128);
      c.lineTo(-51 + i * 34, lerp(114, -56, on));
      c.lineWidth = 9;
      c.strokeStyle = PALE;
      c.stroke();
    }
    c.beginPath();
    c.moveTo(-66, -128);
    c.lineTo(66, -128);
    c.stroke();
    c.beginPath();
    c.roundRect(-112, -200, 224, 400, 108);
    c.lineWidth = 8;
    c.strokeStyle = PALE;
    c.stroke();
  });
}

/** The pump, turning: it never does anything else. */
function pump(pen, x, y, k, t) {
  pen.about(x, y, k, 1, () => {
    const c = pen.c;
    c.beginPath();
    c.arc(0, 0, 92, 0, 7);
    c.fillStyle = BODY;
    c.fill();
    c.lineWidth = 8;
    c.strokeStyle = PALE;
    c.stroke();
    c.rotate((rounds(pen, t) * 4 * 2 * Math.PI) % (2 * Math.PI));
    c.fillStyle = PALE;
    for (let i = 0; i < 5; i++) {
      c.rotate((2 * Math.PI) / 5);
      c.beginPath();
      c.moveTo(8, -16);
      c.quadraticCurveTo(34, -62, 66, -28);
      c.quadraticCurveTo(44, -26, 16, 8);
      c.closePath();
      c.fill();
    }
    c.beginPath();
    c.arc(0, 0, 20, 0, 7);
    c.fill();
  });
}

/** A pylon: the grid. `live` is whether anything comes out of it. */
function pylon(pen, x, y, k, alpha, live) {
  pen.about(x, y, k, alpha, () => {
    const c = pen.c;
    c.lineCap = c.lineJoin = "round";
    const draw = () => {
      c.beginPath();
      for (const s of [-1, 1]) {
        c.moveTo(s * 74, 200);
        c.lineTo(s * 24, -70);
        c.lineTo(0, -200);
        // The braces, from one leg over to the other.
        [[74, 200, 48, 60], [48, 60, 24, -70]].forEach(([a, b, d, e]) => {
          c.moveTo(s * a, b);
          c.lineTo(-s * d, e);
        });
        c.moveTo(0, -142);
        c.lineTo(s * 104, -118);
        c.lineTo(s * 104, -96);
        c.moveTo(s * 104, -118);
        c.lineTo(s * 20, -92);
      }
      c.stroke();
    };
    c.lineWidth = 8;
    c.strokeStyle = DEAD;
    draw();
    c.globalAlpha *= live;
    c.strokeStyle = PALE;
    draw();
  });
}

/** A backup generator: lit and smoking when it runs, an empty box when it does not. */
function generator(pen, x, y, k, alpha, t, on) {
  pen.about(x, y, k, alpha, () => {
    const c = pen.c;
    if (on > 0) puffs(pen, t, 74, -112, { n: 5, size: 9, rise: 46, drift: 9, times: 5, alpha: 0.6 * on });
    c.translate(0, on * 1.2 * Math.sin(rounds(pen, t) * 58 * 2 * Math.PI));
    c.lineCap = c.lineJoin = "round";
    c.lineWidth = 8;
    c.strokeStyle = on > 0.5 ? PALE : DEAD;
    c.beginPath();
    c.moveTo(74, -66);
    c.lineTo(74, -100);
    c.moveTo(-92, 66);
    c.lineTo(-92, 84);
    c.moveTo(92, 66);
    c.lineTo(92, 84);
    c.moveTo(-134, 84);
    c.lineTo(134, 84);
    c.stroke();
    c.beginPath();
    c.roundRect(-124, -66, 248, 132, 20);
    c.fillStyle = on > 0.5 ? PALE : BODY;
    c.shadowColor = PALE;
    c.shadowBlur = 36 * on;
    c.fill();
    c.shadowBlur = 0;
    c.stroke();
    c.beginPath();
    for (const dx of [58, 78, 98]) {
      c.moveTo(dx, -34);
      c.lineTo(dx, 34);
    }
    c.lineWidth = 7;
    c.strokeStyle = on > 0.5 ? "#8fa0b8" : DEAD;
    c.stroke();
    c.beginPath();
    [[-28, -48], [-72, 8], [-44, 8], [-56, 48], [-10, -10], [-39, -10]].forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b)));
    c.closePath();
    c.fillStyle = on > 0.5 ? INK : DEAD;
    c.fill();
  });
}

/** Where power comes from, to where the pump takes it: lights run along it while there is any. */
function wire(pen, a, b, t, { p = 1, live = 1, alpha = 1 }) {
  pen.flow(a, b, { color: DEAD, p, w: 8, sparks: 0, alpha });
  pen.flow(a, b, { color: PALE, p, t, w: 8, sparks: 3, alpha: 0.95 * live * alpha });
}

// The plant, about its own middle: the reactor, the water that goes round through it, the pump, and what the pump runs on.
const REACTOR = [-450, 0];
const PUMP = [40, 10];
const SOCKET = [152, 10];
const GRID = [510, 0];
const GENS = [[440, -104], [440, 122]];

/** The plant, seen from [x, y, k]. `come` is the seconds since it began to arrive, `on` the reactor, `grid` and `gens` the power. */
function plant(pen, [x, y, k], t, { come, on, grid, pylons, gens, two }) {
  pen.about(x, y, k, 1, () => {
    const c = pen.c;
    // The pipes: out hot at the top, back at the bottom.
    const reach = at(come, 0.35, 0.7);
    if (reach > 0) {
      c.save();
      c.beginPath();
      c.rect(REACTOR[0], -260, (PUMP[0] - REACTOR[0] + 60) * reach, 520);
      c.clip();
      const legs = [
        () => {
          c.moveTo(REACTOR[0] + 90, -118);
          c.arcTo(PUMP[0], -118, PUMP[0], 0, 44);
          c.lineTo(PUMP[0], 0);
        },
        () => {
          c.moveTo(PUMP[0], 0);
          c.arcTo(PUMP[0], 142, REACTOR[0], 142, 44);
          c.lineTo(REACTOR[0] + 80, 142);
        },
      ];
      c.lineJoin = "round";
      legs.forEach((leg, i) => {
        c.beginPath();
        leg();
        c.lineCap = "butt";
        c.lineWidth = 46;
        c.strokeStyle = PALE;
        c.stroke();
        c.lineWidth = 31;
        c.strokeStyle = BODY;
        c.stroke();
        const g = c.createLinearGradient(REACTOR[0] + 100, 0, PUMP[0], 0);
        g.addColorStop(0, i ? PALE : HOT);
        g.addColorStop(1, PALE);
        c.lineCap = "round";
        c.lineWidth = 11;
        c.strokeStyle = g;
        c.setLineDash([24, 36]);
        c.lineDashOffset = -((rounds(pen, t) * 18) % 1) * 60;
        c.stroke();
        c.setLineDash([]);
      });
      c.restore();
    }
    reactor(pen, ...REACTOR, pop(clamp(come / 0.55)), t, on);
    // The grid, and then the two that stand by for it.
    const line = at(come, 1.05, 0.5);
    wire(pen, [GRID[0] - 104, -96], SOCKET, t, { p: line, live: grid, alpha: pylons });
    pylon(pen, ...GRID, pop(clamp((come - 0.85) / 0.5)), pylons, grid);
    GENS.forEach((g, i) => {
      wire(pen, [g[0] - 124, g[1]], SOCKET, t, { p: at(two[i], 0.35, 0.65), live: gens[i] });
      generator(pen, ...g, pop(two[i]), 1, t, gens[i]);
    });
    pump(pen, ...PUMP, pop(clamp((come - 0.6) / 0.5)), t);
    const plug = clamp((come - 1) / 0.3);
    if (plug > 0) {
      c.beginPath();
      c.arc(...SOCKET, 17 * plug, 0, 7);
      c.fillStyle = Math.max(grid * pylons, gens[0] * two[0], gens[1] * two[1]) > 0.5 ? "#fff" : DEAD;
      c.fill();
    }
  });
}

/** A year of tests: every month the generator is started, takes the load, and passes. `s` is how many months are done. */
function year(pen, x, y, k, alpha, t, { months, s, running, landed }) {
  pen.about(x, y, k, alpha, () => {
    const c = pen.c;
    c.beginPath();
    c.roundRect(-284, -162, 568, 324, 20);
    c.fillStyle = "#141d29";
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = PALE;
    c.stroke();
    // It puts its back into it every time the load comes on.
    generator(pen, 0, -66, 0.66 + 0.05 * Math.sin((s % 1) * Math.PI), 1, t, running);
    const w = 42;
    const x0 = -6 * w;
    c.fillStyle = `${GREEN}3a`;
    c.fillRect(x0 - 8, 26, 12 * w + 16, 44);
    c.lineCap = c.lineJoin = "round";
    for (let i = 0; i < 12; i++) {
      pen.about(x0 + (i + 0.5) * w, 136, pop(months(i)), 1, () => {
        c.beginPath();
        c.moveTo(-13, 0);
        c.lineTo(13, 0);
        c.lineWidth = 7;
        c.strokeStyle = DEAD;
        c.stroke();
      });
    }
    // The load, up into the band and down again, as far as it has come.
    if (s > 0) {
      const pts = [[0, 122]];
      for (let i = 0; i < 12; i++) pts.push([i + 0.08, 122], [i + 0.2, 48], [i + 0.8, 48], [i + 0.92, 122]);
      pts.push([12, 122]);
      const path = new Path2D();
      path.moveTo(x0, 122);
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1], pts[i]];
        const q = clamp((s - a[0]) / (b[0] - a[0] || 1));
        if (q <= 0) break;
        path.lineTo(x0 + lerp(a[0], b[0], q) * w, lerp(a[1], b[1], q));
      }
      const under = new Path2D(path);
      under.lineTo(x0 + Math.min(12, s) * w, 122);
      c.fillStyle = `${PALE}30`;
      c.fill(under);
      c.lineWidth = 6;
      c.strokeStyle = PALE;
      c.stroke(path);
    }
    for (let i = 0; i < 12; i++) pen.about(x0 + (i + 0.5) * w, 48, pop(landed(i)), 1, () => {
      c.beginPath();
      c.arc(0, 0, 11, 0, 7);
      c.fillStyle = GREEN;
      c.fill();
    });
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
    const tNuc = c("idea1b", "Nuclear");
    const tSwitch = c("idea1b", "switch on");
    const tBro = c("idea1b", "trust me");
    const t2 = c("idea2b");
    const tWrite = c("idea2b", "write");
    const tCore = c("idea2b", "A reactor");
    const tShut = c("idea2b", "shut it down");
    const tPumps = c("idea2b", "pumps");
    const tClaim = c("idea2b", "The claim");
    const tOut = c("idea2b", "power goes out");
    const tKeep = c("idea2b", "keep running");
    const tEvid = c("idea3b", "evidence");
    const tTests = c("idea3b", "tests");
    const tMonth = c("idea3b", "Every month");
    const tStart = c("idea3b", "start");
    const tLoad = c("idea3b", "load");
    const tAnd = c("idea3b", "And the argument");
    const tWhy = c("idea3b", "argument");
    const tEnough = c("idea3b", "enough");
    const tTwo = c("idea3b", "There are two");
    const tEither = c("idea3b", "either one");
    const tRun = c("idea3b", "run the pumps");
    const tSelf = c("idea3b", "by itself");
    const tElse = c("idea4", "somebody");
    const tFormal = c("idea4", "formal");
    const tName = c("idea4", "safety case");
    const t5 = c("idea5");
    const tWork = c("idea5", "everyday");
    const tProp = c("idea5", "proposal");
    const E = [420, 560];
    const A = [960, 560];
    const C = [1490, 560];
    // Where the plant is seen from: close, over the three places, and close again for the two generators.
    const CLOSE = [960, 500, 1.38];
    const OVER = [960, 236, 0.84];
    const AGAIN = [960, 385, 1.3];
    // A year of tests goes by, the first month slowly.
    const year0 = tStart - 0.1;
    const span = tLoad + 0.05 - year0;
    const when = (m) => year0 + span * (m / 12) ** 0.62;
    return (t, under, over) => {
      const pen = over;
      const cx = pen.c;

      // -- a place where being wrong is not an option --
      const one = at(t, tSwitch - 0.35, 0.8);
      const gone = at(t, t2 - 0.15, 0.6);
      if (gone < 1) {
        cx.save();
        cx.globalAlpha = 1 - gone;
        const pn = at(t, Math.min(0.3, tNuc - 0.5), 0.6, clamp);
        tower(pen, lerp(960, 660, one), lerp(600, 640, one), pop(pn) * lerp(1.3, 1.75, one), 1, t, 1);
        // The switch goes over, and nobody is reassured.
        toggle(pen, 1130, 800, pop(at(t, tSwitch - 0.05, 0.5, clamp)), 1, at(t, tSwitch + 0.45, 0.25));
        bubble(pen, 1280, 430, at(t, tBro - 0.15, 0.45, clamp), clamp((t - tBro - 1.05) / 0.9));
        cx.restore();
      }

      // -- one claim, on its evidence, by an argument --
      const back = at(t, tFormal - 0.3, 1.1); // the camera pulls back
      if (t > t2 - 0.2 && back < 1) {
        const up = at(t, tClaim - 0.35, 0.8);
        const near = at(t, tEnough - 0.05, 0.7) * (1 - at(t, tSelf - 0.05, 0.65));
        const file = at(t, tAnd - 0.35, 0.55); // the year of tests folds up into one sheet
        cx.save();
        cx.globalAlpha = 1 - back;
        const pull = lerp(1, 0.4, back);
        cx.translate(960, 300);
        cx.scale(pull, pull);
        cx.translate(-960, -lerp(300, 560, back));
        // The plant, under the rest. It is faded as one picture, or its pipes would show through its pump.
        const cam = CLOSE.map((v, i) => lerp(lerp(v, OVER[i], up), AGAIN[i], near));
        const eye = [cam[0] + PUMP[0] * cam[2], cam[1] + PUMP[1] * cam[2]];
        const q = (t - tOut) / 0.5;
        const come = t - tCore + 0.2;
        if (come > 0) {
          cx.save();
          cx.globalAlpha = 1;
          for (const a of [tPumps, tKeep, tRun]) pen.ring(...eye, a, t, "#fff", 200 * cam[2], 0.9);
          plant(pen, cam, t, {
            come,
            on: 1 - at(t, tShut + 0.1, 0.45),
            grid: q <= 0 ? 1 : q < 0.2 ? 0.25 : q < 0.4 ? 0.85 : q < 0.6 ? 0.15 : q < 0.75 ? 0.55 : 0,
            pylons: 1 - at(t, tEnough + 0.1, 0.5),
            two: [at(t, tTwo - 0.1, 0.5, clamp), at(t, tTwo + 0.2, 0.5, clamp)],
            gens: [1, 1 - at(t, tEither, 0.3)],
          });
          toggle(pen, cam[0] + REACTOR[0] * cam[2], 868, 0.86 * pop(clamp(come / 0.5)), 1 - at(t, tPumps - 0.2, 0.4), 1 - at(t, tShut, 0.25));
          cx.globalCompositeOperation = "destination-out";
          cx.globalAlpha = 1 - (1 - 0.8 * during(t, tTests - 0.3, tAnd + 0.2, 0.5)) * (1 - back);
          cx.fillRect(-2000, -2000, 6000, 6000);
          cx.restore();
        }
        // Three places to fill. They step back while the plant is close.
        const open = [0, 1, 2].map((i) => at(t, tWrite - 0.25 + i * 0.35, 0.5, clamp));
        const aside = 1 - Math.max(during(t, tCore - 0.3, tClaim + 0.5, 0.5), during(t, tEnough - 0.1, tSelf + 0.7, 0.4));
        const chart = at(t, tTests - 0.15, 0.5) * (1 - file);
        const pw = at(t, tSelf + 0.35, 0.5, clamp);
        const pc = at(t, tKeep - 0.1, 0.5, clamp);
        [E, A, C].forEach((place, i) => {
          const full = [Math.max(chart, file), pw, pc][i];
          pen.outlines([0, 1, 2].map((k) => (k === i ? place : [-900, 0])), [2.1, 2.3, 1.55], (1 - clamp(full * 2)) * aside, undefined, open);
        });
        cx.save();
        cx.globalAlpha *= aside;
        pen.flow([E[0] + 130, E[1]], [C[0] - 330, C[1]], { color: PALE, p: at(t, tEnough - 0.5, 0.6), t, w: 8, sparks: 4 });
        pen.doc(...E, { who: "client", color: PALE, icon: "bars", p: file, size: 2.1 });
        pen.claim(...C, { who: "client", color: PALE, label: "pumps keep running", p: pc, size: 1.55, fs: 36, lit: 0.6 + 0.9 * during(t, tKeep, tKeep + 1.2) });
        cx.restore();
        pen.why(...A, { p: pw, size: 2.3 });
        [["claim", C[0], at(t, tClaim, 0.5, clamp), 1], ["evidence", E[0], at(t, tEvid - 0.05, 0.5, clamp), 1], ["argument", A[0], at(t, tWhy - 0.1, 0.5, clamp), 0]].forEach(([word, x, p, away]) => pen.text(word, x, 768, 58, { weight: 650, alpha: clamp(p) * (away ? lerp(1, 0.2, near) : 1) }));
        // Every month, and it passes; the plant waits behind it.
        year(pen, E[0], lerp(500, 560, file), lerp(0.45, 1.3, chart), chart, t, {
          months: (i) => at(t, tMonth - 0.05 + i * 0.05, 0.35, clamp),
          s: 12 * clamp((t - year0) / span) ** (1 / 0.62),
          running: at(t, year0, 0.2),
          landed: (i) => clamp((t - when(i + 0.5)) / 0.3),
        });
        // Somebody else walks back along it.
        const come4 = at(t, tElse - 0.15, 0.5, clamp);
        const walk = at(t, tElse + 0.35, Math.max(1, tFormal - tElse - 0.9));
        const ix = lerp(C[0], E[0], walk);
        if (come4 > 0) {
          pen.about(ix, 930, pop(come4), 1, () => {
            cx.beginPath();
            cx.arc(0, 0, 46, 0, 7);
            cx.fillStyle = "#fff";
            cx.fill();
            pen.icon("person", 0, 0, 54, INK, 2.1);
          });
          cx.lineWidth = 9;
          cx.strokeStyle = "#ffd27a";
          cx.beginPath();
          cx.arc(ix, 560, 118 * pop(come4), 0, 7);
          cx.moveTo(ix + 20, 678);
          cx.lineTo(ix + 14, 872);
          cx.stroke();
          for (const [x, y, u] of [[C[0] + 284, C[1] - 62, 0.12], [A[0] + 60, A[1] - 74, 0.5], [E[0] + 92, E[1] - 110, 0.92]]) {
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

      // -- and that is one of many in a case --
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
        // The trade it belongs to, over the top of it; then the page it is for here.
        const swap = at(t, tProp - 0.45, 0.6);
        tower(pen, 960, 180, 0.5 * pop(at(t, tFormal + 0.5, 0.6, clamp) * (1 - at(t, tProp - 0.5, 0.35))), 1, t, 0.8);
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
