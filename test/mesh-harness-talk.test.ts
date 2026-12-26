import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { loadBundle } from "../src/okf/bundle.js";
import { deckModel } from "../test-harness/src/deck.js";
import { Run } from "../test-harness/src/run.js";
import { RUNS_DIR, readEvents, talkScript, underOf, type Under } from "../test-harness/src/server.js";
import { TEAM } from "../test-harness/src/world.js";

/**
 * The talk (test-harness/data/talk.json, /talk): the demo for someone who
 * speaks over it. It has to stop where it says and nowhere else, and what
 * its terminals show has to be what was recorded and what the commands
 * print, never something written for the screen.
 */

const HERE = path.join(import.meta.dirname, "..", "test-harness");
const read = (f: string) => readFileSync(path.join(HERE, f), "utf8");
// The page's own modules: plain JavaScript, with no DOM in these two.
const page = (f: string): Promise<any> => import(path.join(HERE, "ui", f));

interface Turn {
  who: string;
  second: number;
  text: string;
}
const real = JSON.parse(read("data/real-run.json")) as { run: string; model: string; passed: number[]; turns: Record<string, Turn>; files: Record<string, { turn: number; source: string; A2: string; A6: string }> };
const film = JSON.parse(read("data/story.json")) as { scenes: Array<{ id: string; lines: Array<{ id: string; say: string }> }> };
const { scenes } = talkScript();
const lines = scenes.flatMap((s) => s.lines);
const own = ["whole", "prompt", "ask", "file", "review", "refuse", "trace", "flag"];

/** The scenes with their times, a line lasting as long as its words take. */
type Timed = { from: number; to: number };
type TimedScene = Omit<(typeof scenes)[number], "lines"> & Timed & { dur: number; lines: Array<(typeof lines)[number] & Timed> };
function timed(): TimedScene[] {
  let T = 0;
  return scenes.map((s) => {
    let t = 0.5;
    const timedLines = s.lines.map((l) => {
      const from = t;
      t += l.say.split(/\s+/).length / 2.9 + 0.42;
      return { ...l, from, to: t - 0.42 };
    });
    const dur = Math.max((s as { min?: number }).min ?? 0, t + 0.8);
    const out = { ...s, lines: timedLines, from: T, dur, to: T + dur };
    T += dur;
    return out;
  });
}

describe("mesh harness: the talk", () => {
  let under: Under;
  let text: any;
  let held: string;
  beforeAll(async () => {
    const run = new Run({ mode: "scripted", label: "talk", runDir: mkdtempSync(path.join(tmpdir(), "mesh-talk-")), capUsd: 1, edges: true, maxRounds: 3, model: "claude-sonnet-5-5", effort: "medium", harness: "anthropic-api", env: {} });
    await run.play();
    const team = await loadBundle(path.join(run.world.dirOf(TEAM), "bundle"));
    held = JSON.stringify(deckModel(team)) + team.concepts.map((c) => c.body).join("\n");
    under = await underOf(run.opts.runDir);
    text = (await page("under-text.js")).underText(under);
  }, 90_000);

  it("takes the film's scenes as they are, and has a drawing for each of its own", () => {
    const drawn = read("ui/story-under.js");
    for (const s of scenes) {
      const from = film.scenes.find((x) => x.id === s.id);
      if (!from) {
        expect(own, s.id).toContain(s.id);
        expect(drawn, s.id).toMatch(new RegExp(`^  ${s.id}\\(s, w\\) \\{`, "m"));
      } else for (const [i, l] of s.lines.entries()) if (!l.as) expect(l).toEqual(from.lines[i]);
    }
    // The why comes first, then what it is, then the map, then what is under it, then pages, and the deck near the end.
    const order = scenes.map((s) => s.id);
    const at = (id: string) => order.indexOf(id);
    expect(order[0]).toBe("why");
    for (const [a, b] of [["why", "what"], ["what", "whole"], ["whole", "prompt"], ["trace", "race"], ["price", "change"], ["change", "deck"], ["deck", "close"]] as const) expect(at(a), `${a} before ${b}`).toBeLessThan(at(b));
  });

  it("gives no line of its own the id of a line of the film", () => {
    const old = new Set(film.scenes.flatMap((s) => s.lines.map((l) => l.id)));
    for (const s of scenes) for (const l of s.lines) if (own.includes(s.id) || l.as) expect(old.has(l.id), l.id).toBe(false);
    expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
  });

  it("hangs every move on a word that is said", () => {
    const src = read("ui/story-under.js");
    const cues = [...src.matchAll(/\bc\("([a-z]+\d*)", "([^"]+)"/g)].map((m) => [m[1]!, m[2]!] as const);
    expect(cues.length).toBeGreaterThan(50);
    for (const [id, word] of cues) expect(lines.find((l) => l.id === id)?.say.toLowerCase(), `${id}: ${word}`).toContain(word.toLowerCase());
    expect(lines.find((l) => l.as === "ran1")!.say).toContain("The prompts");
    // A line that takes over another's moves has the words they hang on, or the scene asks first.
    const ran = lines.find((l) => l.as === "ran1")!;
    const ending = read("ui/story-ending.js");
    for (const [, word] of ending.matchAll(/c\("ran1", "([^"]+)"/g)) if (!ending.includes(`w.said(s, "ran1", "${word}")`)) expect(ran.say.toLowerCase(), word).toContain(word!.toLowerCase());
  });

  it("stops after every clip, in order, and starts the next one from there", async () => {
    const { Clips } = await page("talk.js");
    const all = timed();
    const pages = 14;
    const c = new Clips(all, pages);
    const { holds } = c;
    expect(holds.length).toBe(scenes.reduce((n, s) => n + (s.hold?.length ?? 0) + (s.id === "deck" ? pages : 1), 0));
    for (const [i, h] of holds.entries()) {
      expect(h.go, h.scene).toBeGreaterThanOrEqual(h.at);
      if (i) expect(h.at, h.scene).toBeGreaterThan(holds[i - 1].go);
    }
    // A hold never cuts a line short.
    for (const s of all) for (const l of s.lines) for (const h of holds) expect(h.at > s.from + l.from + 0.01 && h.at < s.from + l.to - 0.11, `${h.scene} stops in the middle of ${l.id}`).toBe(false);
    // It waits, runs to its hold by itself, and stays there.
    c.tick(5);
    expect(c.now).toBe(0);
    for (const h of holds) {
      c.next();
      expect(c.playing).toBe(true);
      for (let k = 0; k < 4000 && c.playing; k++) c.tick(0.05);
      expect(c.now).toBe(h.at);
      c.tick(5);
      expect(c.now).toBe(h.at);
    }
    c.next();
    expect(c.playing, "after the last clip there is nothing to play").toBe(false);
    // Pressed too early, it goes to the end of the clip and no further.
    c.start(0);
    c.tick(0.5);
    c.next();
    expect([c.now, c.playing]).toEqual([holds[0].at, false]);
    // Pressed when a clip is all but over, it is the next clip that starts: no press is lost.
    c.start(0);
    while (holds[0].at - c.now > 0.3) c.tick(0.05);
    c.next();
    expect([c.n, c.now, c.playing]).toEqual([1, holds[0].go, true]);
    c.start(0);
    c.next();
    // Back is one clip, and a number is a part.
    c.next();
    c.back();
    expect([c.n, c.now]).toEqual([0, holds[0].at]);
    c.part(3);
    expect([c.now, c.playing]).toEqual([all.find((s) => s.id === "prompt")!.from, true]);
    c.part(40);
    expect(c.n, "no such part: nothing moves").toBe(holds.findIndex((h: { scene: string }) => h.scene === "prompt"));
  });

  it("shows in its terminals only what was recorded and what the commands print", () => {
    const flat = (s: string) => s.replace(/\s+/g, " ").trim();
    const sources = [...Object.values(real.turns).map((t) => t.text), ...Object.values(real.files).flatMap((f) => [f.A2, f.A6, f.source]), ...Object.values(under.shell).flatMap((c) => [c.cmd, c.out]), ...Object.values(under.files)].map(flat);
    const shown: Array<[string, string]> = [];
    for (const [scene, x] of Object.entries(text as Record<string, unknown>)) {
      if (typeof x !== "object") continue;
      for (const [k, v] of Object.entries(x as Record<string, unknown>)) for (const s of [v].flat()) if (typeof s === "string" && k !== "path" && k !== "record") shown.push([`${scene}.${k}`, s]);
    }
    expect(shown.length).toBeGreaterThan(22);
    for (const [name, s] of shown) for (const piece of s.split(/(?:^|\s)\.\.\.(?=\s|$)/)) if (piece.trim()) expect(sources.some((q) => q.includes(flat(piece))), `${name}: ${piece.trim().slice(0, 90)}`).toBe(true);
    // The two files named in a window's title are the ones the claims and the run have.
    expect(Object.keys(real.files)).toContain(text.file.path);
    expect(real.files["approach-claims.md"]!.source).toContain(text.file.record);
  });

  it("says what its terminals show", () => {
    const say = (id: string) => lines.find((l) => l.id === id)!.say;
    expect([text.ask.took > 45 && text.ask.took < 75, say("ask3")]).toEqual([true, expect.stringContaining("About a minute later")]);
    expect(text.review.draft).toContain("is not in the records");
    expect(text.review.record).toContain("planned for 16 weeks and took 22");
    expect(under.files.closeout).toContain("by: human:priya");
    expect(text.refuse.no).toMatch(/^REFUSED/);
    expect(text.refuse.yes).toMatch(/^accepted/);
    expect(text.refuse.tries).toHaveLength(4);
    for (const t of text.refuse.tries) expect(t).toContain(": refused: ");
    // The two runs priced it differently: nothing shown of the one with models disagrees with the pages.
    expect(JSON.stringify([text.ask, text.file, text.review, text.refuse])).not.toMatch(/six engineers|1,479|one in six|499/);
    expect(text.trace.out.split("\n").filter((l: string) => l.trim() !== "...")).toHaveLength(5);
    expect(text.flag.out).toContain("23 requests were open");
  });

  it("puts no figure on a label that the run does not hold, and writes no sentence of its own", () => {
    const src = read("ui/story-under.js");
    const labels = [...src.matchAll(/(?:label: |\btext\()"([^"]+)"/g)].map((m) => m[1]!);
    expect(labels.length).toBeGreaterThan(3);
    for (const l of labels) {
      expect(l.split(/\s+/).length, l).toBeLessThanOrEqual(2);
      for (const n of l.match(/\d[\d,.]*\d|\d/g) ?? []) if (l !== "A2") expect(held, l).toContain(n);
    }
    // A block's text is always something cut out of a source.
    for (const [, t] of src.matchAll(/\{ text: ([^,]+),/g)) expect(t).toMatch(/^x\.[a-zA-Z]+$/);
  });

  it("names no folder of the machine it runs on, and keeps keys away from the commands", () => {
    expect(JSON.stringify(under)).not.toMatch(/\/Users\/|\/home\/|\/var\/folders/);
    expect(read("src/server.ts")).toMatch(/const env = \{ PATH: process\.env\.PATH, HOME: process\.env\.HOME, TMPDIR: process\.env\.TMPDIR \};/);
  });

  // The run itself is not in git: where it is on the disk, the copy has to be word for word.
  const dir = path.join(RUNS_DIR, real.run);
  it.skipIf(!existsSync(dir))("has the recorded turns word for word", () => {
    const events = readEvents(dir) as Array<{ seq: number; wall: number; who: string; text: string; data?: { model?: string; content?: string } }>;
    expect(real.model).toBe(events[0]!.data!.model);
    for (const [seq, t] of Object.entries(real.turns)) {
      const e = events.find((x) => x.seq === Number(seq))!;
      expect({ who: t.who, text: t.text, second: t.second }).toEqual({ who: e.who, text: e.text, second: Math.round((e.wall - events[0]!.wall) / 1000) });
    }
    for (const f of Object.values(real.files)) for (const part of [f.A2, f.A6, f.source]) expect(events.find((e) => e.seq === f.turn)!.data!.content).toContain(part);
  });
});

describe("mesh harness: the talk as clips", () => {
  it("gives every press its own frames of the film, in order", async () => {
    const { cutsOf, slicesOf } = await import("../test-harness/src/clips.js");
    const { holdsOf } = await page("talk.js");
    const all = timed();
    const holds = holdsOf(all, 14);
    const frames = Math.round(all.at(-1)!.to * 30);
    const cuts = cutsOf(holds, frames);
    expect(cuts).toHaveLength(holds.length);
    expect(cuts[0]!.from).toBe(0);
    for (const [i, c] of cuts.entries()) {
      expect(c.to, `clip ${i + 1}`).toBeGreaterThan(c.from);
      expect(c.to).toBeLessThan(frames);
      if (i) expect(c.from, `clip ${i + 1} starts where the one before it says`).toBe(Math.round(holds[i - 1].go * 30));
    }
    expect(cuts.flatMap((c) => (c.page ? [c.page] : []))).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    expect([...new Set(cuts.map((c) => c.part))]).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    // In slices: one for each part, over the same frames, stopping where the part stops.
    const slices = slicesOf(cuts);
    expect(slices.map((c) => c.part)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    for (const [i, c] of slices.entries()) {
      const mine = cuts.filter((x) => x.part === i);
      expect([c.from, c.to, c.hold]).toEqual([mine[0]!.from, mine.at(-1)!.to, mine.at(-1)!.hold]);
    }
    // While the deck turns its own pages, it is known which one stands there and when, and never two at once.
    const stands = slices[6]!.stands!;
    expect(stands.map((x) => x.page)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    for (const [i, x] of stands.entries()) {
      expect(x.to).toBeGreaterThan(x.from);
      if (i) expect(x.from).toBeGreaterThanOrEqual(stands[i - 1]!.to);
    }
  });

  it("opens from a disk: one page that asks for nothing outside its folder", () => {
    const html = read("ui/clips.html");
    expect(html.split("/*TALK*/ null")).toHaveLength(2);
    expect(html).not.toMatch(/https?:|\bfetch\(|\bimport\b|XMLHttpRequest|<script[^>]+src|<link/);
    expect(html).not.toMatch(/\/Users\//);
  });
});
