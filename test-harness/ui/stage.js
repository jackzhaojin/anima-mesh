// The demo, played off one clock. A scene lasts as long as its lines take to
// say, its moves hang on the words, and every frame is a function of the
// time, so the room, the film and a paused screen all show the same picture.
//
//   Space        play or pause         Left, Right   one scene
//   V            the voice on or off   B             the music on or off
//   1 2          the speed (the voice speaks only at 1)
//   D            straight to the deck  F             full screen
//   ?play=1 starts by itself; ?scene=price starts there; ?film=1 waits for seek()
//
// /talk is the same stage for someone who talks over it (data/talk.json):
// it stops after every clip and waits, with the voice and the music off.
//
//   Space, Right the next clip (pressed while one runs: to its end)
//   Left         back one clip          R   the same clip again
//   1 to 8       straight to a part     V   the rehearsal voice    B   the music
//   L, or a click on a figure in the deck: where it comes from. Esc closes it.

import { getJson } from "./common.js";
import { fit } from "./canvas.js";
import { Pen } from "./story-kit.js";
import { Page } from "./story-page.js";
import { SCENES } from "./story-scenes.js";
import { Clips, HELD_LOOP, NEARLY } from "./talk.js";
import { mainFigure, renderTrace } from "./trace.js";
import { underText } from "./under-text.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const canvas = $("canvas");
const talk = location.pathname === "/talk";
const film = !!params.get("film");
fit(canvas);

let run = params.get("run");
let model = null;
const runs = await getJson("/api/runs");
// With no run named, the newest scripted one that passed every check: the story is written for its claims.
const passed = runs.filter((x) => x.finished && x.passed);
for (const r of run ? [{ name: run }] : [...passed.filter((x) => x.mode === "scripted"), ...passed, ...runs.filter((x) => x.finished)]) {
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
const [story, brains, text] = await Promise.all([
  getJson(talk ? "/api/story?talk=1" : "/api/story"),
  getJson(`/api/brains?run=${encodeURIComponent(run)}`),
  talk ? getJson(`/api/under?run=${encodeURIComponent(run)}`).then(underText) : null,
]);
if (talk) document.title = story.title;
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
  const l = scene.lines.find((x) => x.id === id || x.as === id);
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
/** The pages finished before a scene: the cover, and every page built so far. The talk has shown them all by then. */
const doneBefore = (s) => (talk ? [...pages.keys()] : s.page ? [1, ...order.slice(0, order.indexOf(s.page))] : [1, ...order]);
const { change } = model;
if (change?.redone.length) pages.get(change.redone[0])?.say(".take .v .fig", change.was);
/** Is a word said in a line at all? A line that stands in for another may leave something out. */
const said = (scene, id, word) => !!scene.lines.find((x) => x.id === id || x.as === id)?.say.toLowerCase().includes(word.toLowerCase());
const world = { talk, doneBefore, model, brains, pages, story, text, cue, said, claim: (id) => model.claims.find((c) => c.id === id), record: (id) => model.records.find((r) => r.id === id) };
try {
  for (const s of scenes) s.draw = SCENES[s.id](s, world);
} catch (e) {
  // The story is written for the scripted run's claims; a run with models words and numbers its own.
  $("hint").textContent = "This run's claims are its own, and the story is about the scripted run's. Its deck is at /deck";
  throw e;
}

let shown = null;
function seek(time) {
  const before = now;
  now = Math.min(T, Math.max(0, time));
  const s = scenes.find((x) => now < x.to) ?? scenes.at(-1);
  // A scene brings in the pages it needs and never puts one away, so going back in it starts from none.
  if (shown !== s || now < before) for (const p of pages.values()) p.hide();
  if (shown !== s && change?.redone.length) pages.get(change.redone[0])?.say(".take .v .fig", scenes.indexOf(s) > scenes.findIndex((x) => x.id === "change") ? change.now : change.was);
  shown = s;
  const [under, over] = pens;
  for (const p of pens) p.c.clearRect(0, 0, 1920, 1080);
  s.draw(now - s.from, under, over);
  // Between two scenes of the talk that do not hand over a picture, the light goes down and up.
  if (talk) for (const id of ["under", "pages", "over"]) $(id).style.opacity = s === scenes[0] ? "1" : String(Math.min(1, (now - s.from) / 0.3));
  document.body.dataset.scene = s.id;
}

// ── playing ────────────────────────────────────────────────────────────────

let now = 0;
let playing = false;
let speed = 1;
let voice = talk ? params.get("voice") === "1" : params.get("voice") !== "0";
const clips = new Map();
for (const l of scenes.flatMap((s) => s.lines)) if (l.voiced && !film) clips.set(l.id, Object.assign(new Audio(`/voice/${l.id}.mp3`), { preload: "auto" }));
// The film lifts the voice 6.3 dB and lowers the music 9 (record.ts). A clip cannot play louder than it is
// here, so the music goes down by both and the room hears the same balance; turn the speakers up.
const MUSIC = 10 ** (-(6.3 + 9) / 20);
const music = story.music && !film ? Object.assign(new Audio("/voice/music.mp3"), { loop: true, volume: MUSIC, muted: talk && params.get("music") !== "1" }) : null;
const clip = talk ? new Clips(scenes, pages.size) : null;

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
  // In the talk the music, when it is on, plays through the holds.
  const bed = playing || (talk && !music?.muted && clip.n >= 0);
  if (music) {
    if (bed && music.paused) {
      if (music.duration) music.currentTime = now % music.duration;
      music.play().catch(() => {});
    }
    if (!bed && !music.paused) music.pause();
  }
}
let last = 0;
function tick(t) {
  // Asked for first: whatever goes wrong in one frame, there is a next one.
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, (t - last) / 1000);
  if (talk) {
    clip.tick(dt);
    playing = clip.playing;
    for (const p of pens) p.hold(playing ? 0 : dt);
    seek(clip.now);
    progress();
  } else if (playing) {
    seek(now + dt * speed);
    if (now >= T) playing = false;
  }
  last = t;
  sound();
  hint();
}
function hint() {
  const text = playing || params.get("hint") === "0" || film || now > 0 ? "" : talk ? "Space for the next clip · ← back · 1 to 8 a part · F full screen" : "Space plays · arrows step · V voice · D the deck";
  if ($("hint").textContent !== text) $("hint").textContent = text;
}
const jump = (d) => {
  const i = scenes.indexOf(shown);
  // Back goes to the start of this scene first, then to the one before.
  const to = d < 0 && now - shown.from > 1.2 ? i : Math.min(scenes.length - 1, Math.max(0, i + d));
  seek(scenes[to].from + 0.001);
};

// ── the talk ───────────────────────────────────────────────────────────────

const trace = $("trace");
/** A line along the bottom, one stretch for each part, and a light at its end while it waits. */
function progress() {
  const done = clip.done();
  const box = $("progress");
  if (!box.children.length) box.innerHTML = done.map(() => "<i><b></b></i>").join("");
  done.forEach((p, i) => (box.children[i].firstChild.style.width = `${p * 100}%`));
  box.classList.toggle("waiting", !clip.playing && clip.n >= 0);
}
/** The page of the deck that is up, once it stands still. */
const facing = () => (talk && shown?.id === "deck" && !clip.playing ? model.slides[clip.holds.slice(0, clip.n + 1).filter((h) => h.scene === "deck").length - 1] : null);
function open(slide, fig) {
  if (!slide || !fig) return;
  renderTrace(trace, canvas, model, slide, fig);
  // Esc also leaves full screen, so in a room it is the space bar that closes this.
  trace.querySelector(".hint").textContent = "Space closes";
}
if (talk) canvas.addEventListener("click", (ev) => {
  if (trace.innerHTML) return void (trace.innerHTML = "");
  const f = ev.target.closest?.(".fig");
  const slide = facing();
  if (f && slide) open(slide, slide.figures.find((x) => x.text === f.dataset.fig));
});
function talkKey(k) {
  const closing = !!trace.innerHTML;
  trace.innerHTML = "";
  if (k === " " || k === "arrowright" || k === "pagedown" || k === "enter") closing || clip.next();
  else if (k === "arrowleft" || k === "pageup") closing || clip.back();
  else if (k === "r") clip.again();
  else if (k === "home") clip.start(0);
  else if (/^[1-9]$/.test(k)) clip.part(Number(k) - 1);
  else if (k === "l") closing || (facing() && open(facing(), mainFigure(facing())));
  else if (k === "v") voice = !voice;
  else if (k === "b" && music) music.muted = !music.muted;
  else if (k === "f") document.documentElement.requestFullscreen?.();
  else return k === "escape" && closing;
  return true;
}

addEventListener("keydown", (ev) => {
  const k = ev.key.toLowerCase();
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
  if (talk) return void (!ev.repeat && talkKey(k) && ev.preventDefault());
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

const start = scenes.find((s) => s.id === params.get("scene"))?.from ?? Number(params.get("t") ?? 0);
seek(start);
if (talk && start) clip.start(start);
if (!film) requestAnimationFrame(tick);
if (params.get("play")) playing = true;
globalThis.film = {
  clips: clip,
  duration: T,
  loop: HELD_LOOP,
  nearly: NEARLY,
  /** The picture at a time, and after so many seconds of a hold. */
  seek(time, idle = 0) {
    for (const p of pens) p.wait(idle);
    seek(time);
  },
  /** The figures of a page of the deck that stands on the screen: where each is, and which one L opens. */
  figures(n) {
    const slide = model.slides[n - 1];
    const seen = [...pages.get(n).el.querySelectorAll(".fig")].map((e) => [e.dataset.fig, e.getBoundingClientRect()]);
    return { main: mainFigure(slide)?.text ?? null, figures: seen.filter(([t]) => slide.figures.some((f) => f.text === t)).map(([text, r]) => ({ text, box: [r.left, r.top, r.width, r.height].map(Math.round) })) };
  },
  /** Open where a figure comes from; with nothing, close it. */
  trace(n, text) {
    trace.innerHTML = "";
    if (n) open(model.slides[n - 1], model.slides[n - 1].figures.find((f) => f.text === text));
  },
  scenes: scenes.map((s) => ({ id: s.id, part: s.part, from: s.from, to: s.to, lines: s.lines.map((l) => ({ id: l.id, say: l.say, at: s.from + l.from, dur: l.dur })) })),
};
document.body.dataset.ready = "1";
