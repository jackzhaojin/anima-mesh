// Where the talk stops, and what the keys do there. A clip runs to its hold
// and the picture waits, still moving a little, until whoever is talking
// asks for the next one. No drawing and no DOM here: test/mesh-harness-talk.

/** Where the deck turns its pages: how long before the first, and how long each stands. */
export const DECK_LEAD = 0.9;
export const DECK_END = 1.2;

/**
 * What still moves in a held picture comes back to where it was: the lights
 * on a line in a quarter of this, and all of it, an agent's way round its
 * brain too, in this many seconds. So a hold can be filmed once and go round.
 */
export const HELD_LOOP = 4 / 0.55;

/**
 * The holds, in order: { at, go, scene, part }. The picture stops at `at`,
 * and the next clip starts from `go`: the same moment, or further on where
 * nothing would be seen to happen in between.
 */
export function holdsOf(scenes, pages) {
  const out = [];
  const add = (s, at, go = at) => out.push({ at, go, scene: s.id, part: s.part });
  scenes.forEach((s, i) => {
    for (const h of s.hold ?? []) {
      const [id, after] = Array.isArray(h) ? h : [h, 0.3];
      const l = s.lines.find((x) => x.id === id);
      if (!l) throw new Error(`${s.id}: no line ${id} to hold after`);
      add(s, s.from + l.to + after);
    }
    if (s.id === "deck") {
      const each = (s.dur - DECK_LEAD - DECK_END) / pages;
      const said = s.from + Math.max(0, ...s.lines.map((l) => l.to)) + 0.2;
      for (let n = 0; n < pages; n++) {
        const start = s.from + DECK_LEAD + n * each;
        add(s, n ? start + 0.5 : Math.max(start + 0.5, Math.min(said, start + each - 0.05)), n < pages - 1 ? start + each : s.to - 0.95);
      }
    } else if (s.leave) add(s, s.to - s.leave);
    else add(s, s.to - 0.5, i < scenes.length - 1 ? s.to : s.to - 0.5);
  });
  return out;
}

/** The parts of the talk, each with where it starts. */
export function partsOf(scenes) {
  const out = [];
  for (const s of scenes) if (out.at(-1)?.name !== s.part) out.push({ name: s.part, from: s.from });
  return out;
}

/** Pressed this close to the end of a clip, the space bar means the next one: the clip was over for whoever pressed it. */
export const NEARLY = 0.6;

/** What is playing: `now`, whether it runs, and which hold it runs to. */
export class Clips {
  constructor(scenes, pages) {
    this.holds = holdsOf(scenes, pages);
    this.parts = partsOf(scenes);
    this.now = 0;
    this.playing = false;
    /** The hold it stands at or runs to; -1 before the first clip. */
    this.n = -1;
  }

  /** The next clip; pressed while one runs, straight to its end, or on to the next when it is all but there. */
  next() {
    if (this.playing) {
      const { at } = this.holds[this.n];
      const over = at - this.now <= NEARLY;
      this.now = at;
      this.playing = false;
      if (over) this.next();
    } else if (this.n < this.holds.length - 1) {
      if (this.n >= 0) this.now = this.holds[this.n].go;
      this.n++;
      this.playing = true;
    }
  }

  /** Back to where the clip before this one ended. */
  back() {
    this.n = Math.max(-1, this.n - 1);
    this.now = this.n < 0 ? 0 : this.holds[this.n].at;
    this.playing = false;
  }

  /** The same clip once more, from its start. */
  again() {
    if (this.n < 0) return;
    this.now = this.n ? this.holds[this.n - 1].go : 0;
    this.playing = true;
  }

  /** Straight to a part, and its first clip starts. */
  part(i) {
    const p = this.parts[i];
    if (!p) return;
    this.start(p.from);
  }

  /** The clip that is on at a moment, from that moment. */
  start(time) {
    this.now = time;
    this.n = this.holds.findIndex((h) => h.at > time);
    this.playing = this.n >= 0;
    if (this.n < 0) this.n = this.holds.length - 1;
  }

  tick(dt) {
    if (!this.playing) return;
    this.now += dt;
    const h = this.holds[this.n];
    if (this.now >= h.at) {
      this.now = h.at;
      this.playing = false;
    }
  }

  /** How far through the parts it is, for the line along the bottom: one number from 0 to 1 for each. */
  done() {
    return this.parts.map((p) => {
      const mine = this.holds.filter((h) => h.part === p.name);
      return mine.filter((h) => this.now >= h.at - 0.001).length / mine.length;
    });
  }
}
