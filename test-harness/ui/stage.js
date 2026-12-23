// The demo, played off one clock. A scene lasts as long as its lines take to
// say, its moves hang on the words, and every frame is a function of the
// time, so the room, the film and a paused screen all show the same picture.
//
//   Space        play or pause         Left, Right   one scene
//   V            the voice on or off   B             the music on or off
//   1 2          the speed (the voice speaks only at 1)
//   D            straight to the deck  F             full screen
//   ?play=1 starts by itself; ?scene=price starts there; ?film=1 waits for seek()

import { getJson } from "./common.js";
import { fit } from "./canvas.js";
import { Pen } from "./story-kit.js";
import { Page } from "./story-page.js";
import { SCENES } from "./story-scenes.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const canvas = $("canvas");
fit(canvas);

let run = params.get("run");
let model = null;
const runs = await getJson("/api/runs");
// With no run named, the newest that passed every check.
for (const r of run ? [{ name: run }] : [...runs.filter((x) => x.finished && x.passed), ...runs.filter((x) => x.finished)]) {
  model = await getJson(`/api/deck?run=${encodeURIComponent(r.name)}`).catch(() => null);
  if (model) {
    run = r.name;
    break;
  }
}
if (!model) {
  $("hint").textContent = "No finished run with a deck yet: pnpm mesh-harness run";
  throw new Error("no run with a deck");
}
const [story, brains] = await Promise.all([getJson("/api/story"), getJson(`/api/brains?run=${encodeURIComponent(run)}`)]);
await Promise.all(['400 40px "Inter Deck"', '750 40px "Inter Deck"', '700 40px "Garamond Deck"', '400 40px "Garamond Deck"'].map((f) => document.fonts.load(f, "€1")));
await document.fonts.ready;

// ── when everything happens ────────────────────────────────────────────────

const PACE = 2.9; // words a second, for a line nobody has voiced yet
const GAP = 0.42;
let T = 0;
const scenes = story.scenes.map((s) => {
  let t = s.lead ?? 0.5;
  const lines = s.lines.map((l) => {
    const v = story.voice[l.id];
    const n = l.say.length;
    const starts = v?.character_start_times_seconds;
    const dur = v ? v.character_end_times_seconds.at(-1) : l.say.split(/\s+/).length / PACE;
    t += l.before ?? 0;
    const line = { ...l, from: t, dur, to: t + dur, voiced: !!v, charAt: (i) => t0 + (starts ? starts[Math.min(i, starts.length - 1)] : (i / n) * dur) };
    const t0 = t;
    t += dur + (l.after ?? GAP);
    return line;
  });
  const dur = Math.max(s.min ?? 0, t - GAP + (s.tail ?? (s.page ? 1.35 : 0.8)));
  const scene = { ...s, lines, from: T, dur, to: T + dur };
  T += dur;
  return scene;
});

/** The moment a word is said in a scene: `cue(s, "p10b", "eighty")`; without a word, when the line starts. */
function cue(scene, id, word, nth = 0) {
  const l = scene.lines.find((x) => x.id === id);
  if (!l) throw new Error(`no line ${id} in ${scene.id}`);
  if (!word) return l.from;
  let i = -1;
  for (let k = 0; k <= nth; k++) i = l.say.toLowerCase().indexOf(word.toLowerCase(), i + 1);
  if (i < 0) throw new Error(`"${word}" is not in ${id}: ${l.say}`);
  return l.charAt(i);
}

// ── drawing ────────────────────────────────────────────────────────────────

const pens = ["under", "over"].map((id) => new Pen($(id).getContext("2d")));
const pages = new Map(model.slides.map((s) => [s.n, new Page(s, model, $("pages"))]));
const order = scenes.filter((s) => s.page).map((s) => s.page);
/** The pages finished before a scene: the cover, and every page built so far. */
const doneBefore = (s) => (s.page ? [1, ...order.slice(0, order.indexOf(s.page))] : [1, ...order]);
const { change } = model;
if (change?.redone.length) pages.get(change.redone[0])?.say(".take .v .fig", change.was);
const world = { doneBefore, model, brains, pages, story, cue, claim: (id) => model.claims.find((c) => c.id === id), record: (id) => model.records.find((r) => r.id === id) };
try {
  for (const s of scenes) s.draw = SCENES[s.id](s, world);
} catch (e) {
  // The story is written for the scripted run's claims; a run with models words and numbers its own.
  $("hint").textContent = "This run's claims are its own, and the story is about the scripted run's. Its deck is at /deck";
  throw e;
}

let shown = null;
function seek(time) {
  now = Math.min(T, Math.max(0, time));
  const s = scenes.find((x) => now < x.to) ?? scenes.at(-1);
  if (shown !== s) for (const p of pages.values()) p.hide();
  if (shown !== s && change?.redone.length) pages.get(change.redone[0])?.say(".take .v .fig", scenes.indexOf(s) > scenes.findIndex((x) => x.id === "change") ? change.now : change.was);
  shown = s;
  const [under, over] = pens;
  for (const p of pens) p.c.clearRect(0, 0, 1920, 1080);
  s.draw(now - s.from, under, over);
  document.body.dataset.scene = s.id;
}

// ── playing ────────────────────────────────────────────────────────────────

let now = 0;
let playing = false;
let speed = 1;
let voice = params.get("voice") !== "0";
const clips = new Map();
for (const l of scenes.flatMap((s) => s.lines)) if (l.voiced && !params.get("film")) clips.set(l.id, Object.assign(new Audio(`/voice/${l.id}.mp3`), { preload: "auto" }));
// The film lifts the voice 6.3 dB and lowers the music 9 (record.ts). A clip cannot play louder than it is
// here, so the music goes down by both and the room hears the same balance; turn the speakers up.
const MUSIC = 10 ** (-(6.3 + 9) / 20);
const music = story.music && !params.get("film") ? Object.assign(new Audio("/voice/music.mp3"), { loop: true, volume: MUSIC }) : null;

function sound() {
  const s = shown;
  for (const x of scenes) for (const l of x.lines) {
    const a = clips.get(l.id);
    if (!a) continue;
    const t = now - x.from - l.from;
    const on = playing && voice && speed === 1 && x === s && t >= 0 && t < l.dur;
    if (on && a.paused) {
      a.currentTime = t;
      a.play().catch(() => {});
    } else if (!on && !a.paused) a.pause();
  }
  if (music) {
    if (playing && music.paused) {
      if (music.duration) music.currentTime = now % music.duration;
      music.play().catch(() => {});
    }
    if (!playing && !music.paused) music.pause();
  }
}
let last = 0;
function tick(t) {
  if (playing) {
    seek(now + Math.min(0.1, (t - last) / 1000) * speed);
    if (now >= T) playing = false;
  }
  last = t;
  sound();
  hint();
  requestAnimationFrame(tick);
}
function hint() {
  const text = playing || params.get("hint") === "0" || params.get("film") || now > 0 ? "" : "Space plays · arrows step · V voice · D the deck";
  if ($("hint").textContent !== text) $("hint").textContent = text;
}
const jump = (d) => {
  const i = scenes.indexOf(shown);
  // Back goes to the start of this scene first, then to the one before.
  const to = d < 0 && now - shown.from > 1.2 ? i : Math.min(scenes.length - 1, Math.max(0, i + d));
  seek(scenes[to].from + 0.001);
};
addEventListener("keydown", (ev) => {
  const k = ev.key.toLowerCase();
  if (k === " ") playing = !playing;
  else if (k === "arrowright" || k === "pagedown") jump(1);
  else if (k === "arrowleft" || k === "pageup") jump(-1);
  else if (k === "v") voice = !voice;
  else if (k === "b" && music) music.muted = !music.muted;
  else if (k === "1" || k === "2") speed = Number(k);
  else if (k === "d" && scenes.some((s) => s.id === "deck")) seek(scenes.find((s) => s.id === "deck").from);
  else if (k === "f") document.documentElement.requestFullscreen?.();
  else return;
  ev.preventDefault();
});

seek(scenes.find((s) => s.id === params.get("scene"))?.from ?? Number(params.get("t") ?? 0));
if (!params.get("film")) requestAnimationFrame(tick);
if (params.get("play")) playing = true;
globalThis.film = { duration: T, seek, scenes: scenes.map((s) => ({ id: s.id, part: s.part, from: s.from, to: s.to, lines: s.lines.map((l) => ({ id: l.id, say: l.say, at: s.from + l.from, dur: l.dur })) })) };
document.body.dataset.ready = "1";
