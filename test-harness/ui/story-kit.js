// What the story is drawn with: easing, icons and the few shapes that mean
// something. A document is evidence, a diamond is the argument, a pill is a
// claim, and the colour says whose it is. Everything is a function of time,
// so a frame can be drawn on its own (the film), or sixty a second (the room).

export const WHO = { nora: "#f7b13c", tomas: "#45b8f7", priya: "#a48bff", client: "#b9c3d3", team: "#b9c3d3" };
export const FIRST = { nora: "Nora", tomas: "Tomas", priya: "Priya" };
export const RED = "#ff4d6d";
export const GREEN = "#35d69a";
export const INK = "#0c1117";
const SANS = '"Inter Deck", "Helvetica Neue", Arial, sans-serif';
const SERIF = '"Garamond Deck", Georgia, serif';

// ── time ───────────────────────────────────────────────────────────────────

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, p) => a + (b - a) * p;
export const io = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
export const out = (p) => 1 - (1 - p) ** 3;
/** Overshoots a little and settles: something arriving. */
export const pop = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2);
/** How far along a move is that starts at `a` and takes `d`. */
export const at = (t, a, d = 0.5, ease = io) => ease(clamp((t - a) / d));
/** In at `a`, out by `b`. */
export const during = (t, a, b, d = 0.4) => Math.min(at(t, a, d, out), 1 - at(t, b - d, d, io));

// ── shapes ─────────────────────────────────────────────────────────────────

const ICON = {
  clock: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M12 7v5l3.5 2",
  grid: "M4 4h6.5v6.5H4z M13.5 4H20v6.5h-6.5z M4 13.5h6.5V20H4z M13.5 13.5H20V20h-6.5z",
  euro: "M18 6.5A7 7 0 1 0 18 17.5 M4 10.5h9 M4 13.8h8",
  pencil: "M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3.5 3.5L8.5 19z M14.5 6l3.5 3.5",
  list: "M9 6h11 M9 12h11 M9 18h11 M4.5 6h.01 M4.5 12h.01 M4.5 18h.01",
  calendar: "M4 6h16v14H4z M4 10.5h16 M8 3.5v4 M16 3.5v4",
  mail: "M3 6h18v12H3z M3.5 7l8.5 6 8.5-6",
  pin: "M12 21c5-5.5 7-8.5 7-12a7 7 0 1 0-14 0c0 3.5 2 6.5 7 12z M12 11.5a2.5 2.5 0 1 0 0-5a2.5 2.5 0 0 0 0 5z",
  people: "M8.5 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7z M2.5 20c0-4 2.5-6 6-6s6 2 6 6 M16 11a3 3 0 1 0 0-6 M17 14c3 .3 4.5 2.3 4.5 6",
  check: "M5 12.5l4.5 4.5L19 7.5",
  bars: "M5 20v-8 M12 20V4 M19 20v-6",
  code: "M8.5 7l-5 5 5 5 M15.5 7l5 5-5 5",
  route: "M6 18h8a4 4 0 0 0 0-8h-4a3 3 0 0 1 0-6h8 M4 18h.01 M20 4h.01",
  flag: "M6 21V4 M6 5h12l-3 4 3 4H6",
  book: "M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1z M12 6v14",
  warn: "M12 4l9 16H3z M12 10v4.5 M12 17.2h.01",
  tag: "M4 4h8l8 8-8 8-8-8z M8 8h.01",
  ask: "M8.8 9a3.2 3.2 0 1 1 4.8 2.7c-1.1.7-1.6 1.3-1.6 2.5 M12 18h.01",
  lock: "M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  slides: "M3 5h18v11H3z M12 16v4 M8 20h8",
  bot: "M5.5 9h13v9.5h-13z M12 9V5.5 M12 5h.01 M9.5 13.2h.01 M14.5 13.2h.01 M2.5 12.5v3 M21.5 12.5v3",
  leaf: "M5 19c0-9 5-14 14-14 0 9-5 14-14 14z M5 19l8-8",
  script: "M6 4h12v16H6z M9 9h6 M9 13h6 M9 17h3",
  page: "M6 3h8l4 4v14H6z M14 3v4h4",
  person: "M12 11.5a4 4 0 1 0 0-8a4 4 0 0 0 0 8z M4.5 21c0-4.5 3-7 7.5-7s7.5 2.5 7.5 7",
};
const paths = new Map(Object.entries(ICON).map(([k, d]) => [k, new Path2D(d)]));

/** Which picture stands for a record, by its file. */
const RECORD_ICON = [
  [/request-log/, "list"], [/open-requests/, "mail"], [/pages-opened/, "pencil"], [/regional/, "pin"], [/web-team|delivery-team/, "people"], [/decides/, "check"],
  [/year/, "calendar"], [/catalogue/, "book"], [/contract/, "flag"], [/build-log/, "clock"], [/content-log/, "grid"], [/scripts/, "code"], [/launch-procedure/, "route"],
  [/launch-day/, "flag"], [/museums/, "book"], [/wrong/, "warn"], [/rebuilds/, "bars"], [/closeout/, "check"], [/reference/, "mail"], [/bid-register/, "list"], [/award/, "tag"],
  [/rate-card/, "euro"], [/decks/, "slides"], [/inventory/, "grid"], [/addendum/, "pin"], [/rfp/, "ask"], [/^words:/, "person"], [/review/, "check"],
];
export const iconOf = (record) => RECORD_ICON.find(([re]) => re.test(record))?.[1] ?? "list";

export class Pen {
  constructor(ctx) {
    this.c = ctx;
    // Seconds the picture has been held: the story stands still, and what runs along its lines goes on.
    this.idle = 0;
    // The same, since this hold began.
    this.held = 0;
  }

  /** The picture as it is after this many seconds of a hold. */
  wait(seconds) {
    this.idle = this.held = seconds;
  }

  /** The picture is held for `dt` more seconds, or runs again. */
  hold(dt) {
    this.idle += dt;
    this.held = dt ? this.held + dt : 0;
  }

  icon(name, x, y, size, color, width = 2, alpha = 1) {
    if (alpha <= 0.002) return;
    const { c } = this;
    c.save();
    c.globalAlpha *= alpha;
    c.translate(x - size / 2, y - size / 2);
    c.scale(size / 24, size / 24);
    c.lineWidth = width;
    c.lineCap = c.lineJoin = "round";
    c.strokeStyle = color;
    c.stroke(paths.get(name) ?? paths.get("list"));
    c.restore();
  }

  text(s, x, y, size, { color = "#fff", weight = 700, align = "center", serif = false, alpha = 1 } = {}) {
    const { c } = this;
    c.save();
    c.globalAlpha *= alpha;
    c.font = `${weight} ${size}px ${serif ? SERIF : SANS}`;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillText(s, x, y);
    c.restore();
  }

  /** Do something scaled and faded about a point. */
  about(x, y, k, alpha, fn) {
    if (alpha <= 0.002 || k <= 0.002) return;
    const { c } = this;
    c.save();
    c.globalAlpha *= clamp(alpha);
    c.translate(x, y);
    c.scale(k, k);
    fn();
    c.restore();
  }

  /** Evidence: a sheet with a turned corner, what it is as a picture, and its number beside it. */
  doc(x, y, { who = "client", icon = "list", label = "", p = 1, size = 1, side = "right", lit = 1, color }) {
    const { c } = this;
    const col = color ?? WHO[who];
    this.about(x, y, pop(p) * size, clamp(p * 2), () => {
      const w = 84, h = 104, f = 24;
      c.beginPath();
      c.moveTo(-w / 2 + 10, -h / 2);
      c.lineTo(w / 2 - f, -h / 2);
      c.lineTo(w / 2, -h / 2 + f);
      c.lineTo(w / 2, h / 2 - 10);
      c.quadraticCurveTo(w / 2, h / 2, w / 2 - 10, h / 2);
      c.lineTo(-w / 2 + 10, h / 2);
      c.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - 10);
      c.lineTo(-w / 2, -h / 2 + 10);
      c.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + 10, -h / 2);
      c.closePath();
      c.shadowColor = col;
      c.shadowBlur = 26 * lit;
      c.fillStyle = "#18212e";
      c.fill();
      c.shadowBlur = 0;
      c.fillStyle = col;
      c.globalAlpha *= 0.2;
      c.fill();
      c.globalAlpha /= 0.2;
      c.lineWidth = 3.5;
      c.strokeStyle = col;
      c.stroke();
      c.beginPath();
      c.moveTo(w / 2 - f, -h / 2);
      c.lineTo(w / 2 - f, -h / 2 + f);
      c.lineTo(w / 2, -h / 2 + f);
      c.stroke();
      this.icon(icon, 0, 9, 50, "#fff", 1.9);
      if (label) {
        const lines = [].concat(label);
        const dx = side === "right" ? w / 2 + 20 : side === "left" ? -w / 2 - 20 : 0;
        lines.forEach((s, i) => this.text(s, dx, side === "below" ? h / 2 + 34 + i * 40 : (i - (lines.length - 1) / 2) * 44, i ? 30 : 42, { align: side === "right" ? "left" : side === "left" ? "right" : "center", color: i ? "#aeb9ca" : "#fff" }));
      }
    });
  }

  /** The three shapes with nothing in them yet: evidence, argument, claim, at the places they will stand. */
  outlines(places, sizes, alpha, color = "#8fa0b8", p = [1, 1, 1]) {
    const { c } = this;
    places.forEach(([x, y], i) => this.about(x, y, pop(p[i]) * sizes[i], alpha * clamp(p[i] * 2), () => {
      c.setLineDash([9, 8]);
      c.lineWidth = 6 / sizes[i];
      c.lineCap = "round";
      c.strokeStyle = color;
      if (i === 1) c.rotate(Math.PI / 4);
      c.beginPath();
      if (i === 0) c.roundRect(-42, -52, 84, 104, 10);
      else if (i === 1) c.roundRect(-23, -23, 46, 46, 8);
      else c.roundRect(-92, -41, 184, 82, 41);
      c.stroke();
      c.setLineDash([]);
    }));
  }

  /** Where a sheet's label ends, so a line can start after it. */
  endOf(x, label, size = 1) {
    this.c.font = `700 ${42}px ${SANS}`;
    return x + (62 + this.c.measureText(label).width + 18) * size;
  }

  /** The argument: why this evidence lets you say that. */
  why(x, y, { sign = "", p = 1, size = 1 } = {}) {
    const { c } = this;
    this.about(x, y, pop(p) * size, clamp(p * 2), () => {
      c.save();
      c.rotate(Math.PI / 4);
      c.beginPath();
      c.roundRect(-23, -23, 46, 46, 8);
      c.fillStyle = "#fff";
      c.shadowColor = "#fff";
      c.shadowBlur = 14;
      c.fill();
      c.restore();
      if (sign) this.text(sign, 0, 1, 38, { color: INK, weight: 750 });
    });
  }

  /** A claim: one thing its owner is willing to say. More than one colour when others' evidence is under it. */
  claim(x, y, { who = "tomas", also = [], label = "", p = 1, size = 1, lit = 1, signed = 0, fs = 42, color }) {
    const { c } = this;
    const col = color ?? WHO[who];
    this.about(x, y, pop(p) * size, clamp(p * 2), () => {
      c.font = `750 ${fs}px ${SANS}`;
      const w = Math.max(116, c.measureText(label).width + 62);
      const h = 82;
      c.beginPath();
      c.roundRect(-w / 2, -h / 2, w, h, h / 2);
      const g = c.createLinearGradient(-w / 2, 0, w / 2, 0);
      const cols = [...also.map((o) => WHO[o]), col];
      cols.forEach((k, i) => g.addColorStop(cols.length === 1 ? 0 : i / (cols.length - 1), k));
      c.fillStyle = g;
      c.shadowColor = col;
      c.shadowBlur = 34 * lit;
      c.fill();
      c.shadowBlur = 0;
      this.text(label, 0, 2, fs, { color: INK, weight: 750 });
      if (signed > 0) {
        this.about(w / 2 - 6, -h / 2 + 6, pop(signed), 1, () => {
          c.beginPath();
          c.arc(0, 0, 21, 0, 7);
          c.fillStyle = GREEN;
          c.fill();
          this.icon("check", 0, 0, 30, INK, 3.4);
        });
      }
    });
  }

  face(x, y, { who, p = 1, size = 1, name = true, lit = 1, role = "" }) {
    const { c } = this;
    this.about(x, y, pop(p) * size, clamp(p * 2), () => {
      c.beginPath();
      c.arc(0, 0, 50, 0, 7);
      c.fillStyle = WHO[who];
      c.shadowColor = WHO[who];
      c.shadowBlur = 40 * lit;
      c.fill();
      c.shadowBlur = 0;
      this.icon("person", 0, 0, 58, INK, 2.1);
      if (name) this.text(FIRST[who], 0, 82, 34, { weight: 700 });
      if (role) this.text(role, 0, 120, 26, { weight: 500, color: "#aeb9ca" });
    });
  }

  /** A soft line from one point to another, drawn as far as `p`, with sparks running along it. */
  flow(a, b, { color = "#fff", p = 1, w = 5, t = 0, alpha = 0.75, sparks = 2, bend = "h", dash = false }) {
    if (p <= 0) return;
    const { c } = this;
    const q = bezier(a, b, bend);
    c.save();
    c.globalAlpha *= alpha;
    c.lineWidth = w;
    c.lineCap = "round";
    c.strokeStyle = color;
    if (dash) c.setLineDash([3, 15]);
    c.beginPath();
    const n = 34;
    for (let i = 0; i <= n * p; i++) {
      const [x, y] = q(i / n);
      if (i) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    const [ex, ey] = q(p);
    c.lineTo(ex, ey);
    c.stroke();
    c.setLineDash([]);
    const base = c.globalAlpha / alpha;
    c.globalAlpha = base;
    for (let k = 0; k < sparks; k++) {
      const u = ((t + this.idle) * 0.55 + k / sparks) % 1;
      if (u > p) continue;
      const [x, y] = q(u);
      c.globalAlpha = base * clamp(Math.sin(u * Math.PI) * 1.5);
      c.beginPath();
      c.arc(x, y, w * 1.15, 0, 7);
      c.fillStyle = "#fff";
      c.shadowColor = color;
      c.shadowBlur = 18;
      c.fill();
    }
    c.restore();
  }

  /** Something arriving: a ring that opens and is gone. */
  ring(x, y, t0, t, color = "#fff", r = 90, d = 0.7) {
    const p = (t - t0) / d;
    if (p <= 0 || p >= 1) return;
    const { c } = this;
    c.save();
    c.globalAlpha *= 1 - p;
    c.lineWidth = 9 * (1 - p) + 1;
    c.strokeStyle = color;
    c.beginPath();
    c.arc(x, y, r * out(p), 0, 7);
    c.stroke();
    c.restore();
  }
}

/** The curve a flow follows: leaving sideways ("h") or up and down ("v"). */
export function bezier(a, b, bend = "h") {
  const [x1, y1] = a;
  const [x2, y2] = b;
  const m = bend === "h" ? (x2 - x1) * 0.5 : (y2 - y1) * 0.5;
  const c1 = bend === "h" ? [x1 + m, y1] : [x1, y1 + m];
  const c2 = bend === "h" ? [x2 - m, y2] : [x2, y2 - m];
  return (u) => {
    const v = 1 - u;
    return [0, 1].map((i) => v * v * v * a[i] + 3 * v * v * u * c1[i] + 3 * v * u * u * c2[i] + u * u * u * b[i]);
  };
}

/** Where something is on its way from a to b, along the same curve its line has. */
export const along = (a, b, p, bend = "h") => bezier(a, b, bend)(clamp(p));
/** The same scatter every time: a number from 0 to 1 for each i. */
export const rnd = (i, k = 0) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const thousands = (n) => Math.round(n).toLocaleString("en-US");
