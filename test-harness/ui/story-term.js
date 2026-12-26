// A terminal window on the stage. It is given blocks of text and when each
// comes in, and like everything else here it draws any moment it is asked
// for: a prompt being typed, output coming line by line, a passage lit.

import { WHO, at, clamp, out as ease } from "./story-kit.js";
import { HELD_LOOP } from "./talk.js";

const MONO = 'Menlo, "SF Mono", Consolas, "DejaVu Sans Mono", monospace';
const BLINK = 1.06;
const BAR = 54;
const PAD = 30;

export class Term {
  /**
   * blocks: { text, from, to, how, mark, tone, lit, gap }
   *   how    "type" a letter at a time, "lines" a line at a time ("on": and it runs on while the picture is held)
   *   mark   what stands before it: ">" for someone's words, "$" for a command
   *   lit    [{ words, at, until, color, strike }] passages that light up, and the rest steps back
   */
  constructor({ x, y, w, h, who = "client", title = "", size = 28, blocks }) {
    Object.assign(this, { x, y, w, h, who, title, size, blocks, lh: Math.round(size * 1.42) });
  }

  /** Break every block into rows that fit; done once, with the first pen that draws it. */
  lay(c) {
    if (this.rows) return;
    c.save();
    c.font = `400 ${this.size}px ${MONO}`;
    this.cw = c.measureText("M".repeat(100)).width / 100;
    c.restore();
    const cols = Math.floor((this.w - PAD * 2) / this.cw);
    this.rows = [];
    this.blocks.forEach((b, n) => {
      const lead = b.mark ? b.mark.length + 1 : 0;
      b.first = this.rows.length;
      let i = 0;
      for (const line of b.text.split("\n")) {
        const own = /^( *)(- |<- )?/.exec(line);
        const hang = Math.min(own[0].length, 14);
        let s = line;
        let k = i;
        let x = lead;
        while (s.length > cols - x) {
          let cutAt = s.lastIndexOf(" ", cols - x);
          if (cutAt <= hang) cutAt = Math.max(s.lastIndexOf("/", cols - x - 1) + 1, 0) || cols - x;
          this.rows.push({ n, x, i: k, s: s.slice(0, cutAt) });
          const skip = s[cutAt] === " " ? 1 : 0;
          k += cutAt + skip;
          s = s.slice(cutAt + skip);
          x = lead + hang;
        }
        this.rows.push({ n, x, i: k, s });
        i += line.length + 1;
      }
      b.count = this.rows.length - b.first;
      for (let g = 0; g < (b.gap ?? 1) && n < this.blocks.length - 1; g++) this.rows.push({ n, x: 0, i: 0, s: "", blank: true });
      for (const l of b.lit ?? []) {
        l.i = b.text.indexOf(l.words);
        if (l.i < 0) throw new Error(`"${l.words}" is not in the terminal's text: ${b.text.slice(0, 80)}`);
      }
    });
    this.fit = Math.floor((this.h - BAR - PAD * 1.4) / this.lh);
  }

  done(b, t) {
    return clamp((t - b.from) / Math.max(0.01, b.to - b.from));
  }

  /** How many rows have been scrolled off the top. */
  scroll(t) {
    let seen = 0;
    for (const b of this.blocks) if (t >= b.from) seen = Math.max(seen, b.first + Math.min(b.count, this.done(b, t) * b.count + 1));
    return Math.max(0, seen - this.fit);
  }

  /** Where some words stand on the stage: where they begin, and where they end. */
  spot(n, words, t) {
    const b = this.blocks[n];
    const i = b.text.indexOf(words);
    const find = (k) => this.rows.findIndex((r) => r.n === n && !r.blank && k >= r.i && k <= r.i + r.s.length);
    const where = (k) => {
      const q = find(k);
      const r = this.rows[q];
      return [this.x + PAD + (r.x + k - r.i) * this.cw, this.y + BAR + PAD * 0.7 + (q - this.scroll(t) + 0.5) * this.lh];
    };
    return { start: where(i), end: where(i + words.length) };
  }

  draw(pen, time, p = 1) {
    const { c } = pen;
    // Laid out even when it does not show yet: a line may already ask where a word of it stands.
    this.lay(c);
    if (p <= 0) return;
    const t = this.blocks.some((b) => b.on) ? time + pen.held : time;
    const { x, y, w, h } = this;
    const col = WHO[this.who];
    c.save();
    c.globalAlpha *= clamp(p * 1.5);
    c.translate(0, (1 - ease(clamp(p))) * 46);
    c.beginPath();
    c.roundRect(x, y, w, h, 18);
    c.fillStyle = "#070b11f5";
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = col;
    c.shadowColor = col;
    c.shadowBlur = 30;
    c.stroke();
    c.shadowBlur = 0;
    c.save();
    c.beginPath();
    c.roundRect(x, y, w, h, 18);
    c.clip();
    c.fillStyle = `${col}26`;
    c.fillRect(x, y, w, BAR);
    ["#ff5f57", "#febc2e", "#28c840"].forEach((k, i) => {
      c.beginPath();
      c.arc(x + 32 + i * 26, y + BAR / 2, 8, 0, 7);
      c.fillStyle = k;
      c.fill();
    });
    c.font = `600 25px ${MONO}`;
    c.textBaseline = "middle";
    c.fillStyle = "#e6ecf5";
    c.fillText(this.title, x + 124, y + BAR / 2 + 1);
    c.beginPath();
    c.rect(x, y + BAR + 2, w, h - BAR - 6);
    c.clip();
    c.font = `400 ${this.size}px ${MONO}`;
    const off = this.scroll(t);
    const top = y + BAR + PAD * 0.7;
    const first = Math.max(0, Math.floor(off) - 1);
    let caret = null;
    const focus = this.blocks.map((b) => Math.max(0, ...(b.lit ?? []).map((l) => this.lit(l, t))));
    const any = Math.max(...focus);
    for (let q = first; q < Math.min(this.rows.length, first + this.fit + 3); q++) {
      const r = this.rows[q];
      const b = this.blocks[r.n];
      if (r.blank || t < b.from) continue;
      const f = this.done(b, t);
      const chars = b.how === "type" ? Math.floor(f * b.text.length + 1e-6) - r.i : f * b.count >= q - b.first ? r.s.length : 0;
      if (chars < 0 || (chars === 0 && b.how !== "type")) continue;
      const ry = top + (q - off + 0.5) * this.lh;
      const tx = x + PAD + r.x * this.cw;
      if (b.mark && q === b.first) {
        c.globalAlpha = clamp(p * 1.5);
        c.fillStyle = col;
        c.font = `700 ${this.size}px ${MONO}`;
        c.fillText(b.mark, x + PAD, ry);
        c.font = `400 ${this.size}px ${MONO}`;
      }
      this.row(c, r, b, r.s.slice(0, chars), tx, ry, t, any);
      if (b.how === "type" && chars <= r.s.length + 1) caret = [tx + Math.min(chars, r.s.length) * this.cw, ry, f];
    }
    // Nothing in it yet: it waits.
    if (!caret && this.blocks.every((b) => t < b.from)) caret = [x + PAD, top + this.lh / 2, 1];
    if (caret && (caret[2] < 1 || (t + (pen.idle / HELD_LOOP) * 8 * BLINK) % BLINK < 0.6)) {
      c.globalAlpha = clamp(p * 1.5) * 0.85;
      c.fillStyle = "#fff";
      c.fillRect(caret[0] + 3, caret[1] - this.size * 0.56, this.cw * 0.86, this.size * 1.12);
    }
    c.restore();
    c.restore();
  }

  lit(l, t) {
    return at(t, l.at, 0.35) * (1 - at(t, l.until ?? 1e9, 0.35));
  }

  /** One row: what is lit in its colour, and the rest a step back while anything is. */
  row(c, r, b, s, x, y, t, any) {
    const base = c.globalAlpha;
    const marks = (b.lit ?? []).map((l) => ({ l, p: this.lit(l, t), a: Math.max(0, l.i - r.i), z: Math.min(s.length, l.i + l.words.length - r.i) })).filter((m) => m.p > 0 && m.z > m.a);
    for (const { l, p, a, z } of marks) {
      c.globalAlpha = base * 0.34 * p;
      c.fillStyle = l.color ?? WHO[this.who];
      c.beginPath();
      c.roundRect(x + a * this.cw - 6, y - this.lh / 2 + 2, (z - a) * this.cw + 12, this.lh - 4, 6);
      c.fill();
    }
    const cuts = [...new Set([0, s.length, ...marks.flatMap((m) => [m.a, m.z])])].sort((a, z) => a - z);
    for (let k = 0; k + 1 < cuts.length; k++) {
      const [a, z] = [cuts[k], cuts[k + 1]];
      const on = Math.max(0, ...marks.filter((m) => m.a <= a && m.z >= z).map((m) => m.p));
      const dots = s.trim() === "...";
      c.globalAlpha = base * Math.max(on, (1 - 0.42 * any) * (dots ? 0.55 : 1));
      c.fillStyle = on > 0.4 ? "#fff" : (b.tone ?? "#d5deea");
      c.fillText(s.slice(a, z), x + a * this.cw, y);
    }
    for (const { l, p, a, z } of marks) if (l.strike !== undefined) {
      const go = at(t, l.strike, 0.4);
      if (go <= 0) continue;
      c.globalAlpha = base * p;
      c.fillStyle = l.color;
      c.fillRect(x + a * this.cw, y - 2, (z - a) * this.cw * go, 5);
    }
    c.globalAlpha = base;
  }
}
