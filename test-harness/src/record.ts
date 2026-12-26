import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import * as path from "node:path";
import { RUNS_DIR, readEvents, startServer } from "./server.js";
import { ENGINE_ROOT } from "./world.js";

/**
 * Film a saved run as a video a talk can fall back on: the demo screen
 * (/stage, one 1920 x 1080 file), or the two working tabs on one replay
 * clock. And print the run's deck as a PDF. Uses Playwright (not an engine dependency: it is
 * found where it is installed, or the command says how to get it) and
 * ffmpeg for mp4 and a side-by-side cut, when ffmpeg is there.
 *
 * Out: <run>/video/stage.mp4 and <run>/deck.pdf; <run>/video/progress.mp4, proposal.mp4, side-by-side.mp4 (or .webm).
 */

export interface PwPage {
  goto(url: string): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  waitForSelector(selector: string, o: { state: "attached"; timeout: number }): Promise<unknown>;
  evaluate(js: string): Promise<unknown>;
  screenshot(o: { path: string; type: "jpeg"; quality: number } | { type: "png" }): Promise<unknown>;
  pdf(o: { path: string; width: string; height: string; printBackground: boolean }): Promise<unknown>;
  click(selector: string): Promise<void>;
  keyboard: { press(key: string): Promise<void> };
  video(): { path(): Promise<string> } | null;
  close(): Promise<void>;
  on(event: string, fn: (e: unknown) => void): void;
}

function loadPlaywright(): { chromium: { launch(o?: unknown): Promise<{ newContext(o: unknown): Promise<{ newPage(): Promise<PwPage>; close(): Promise<void> }>; close(): Promise<void> }> } } {
  const req = createRequire(import.meta.url);
  try {
    return req("playwright");
  } catch {
    throw new Error("recording needs Playwright: npm i -g playwright && npx playwright install chromium");
  }
}

export async function record(runName: string, opts: { minutes: number; width: number; height: number; from?: string; log?: (l: string) => void }): Promise<string[]> {
  const log = opts.log ?? (() => {});
  const runDir = path.join(RUNS_DIR, runName);
  if (!existsSync(path.join(runDir, "events.jsonl"))) throw new Error(`no run ${runName} in ${RUNS_DIR}`);
  const outDir = path.join(runDir, "video");
  mkdirSync(outDir, { recursive: true });
  const events = readEvents(runDir).length;
  const server = await startServer(0);
  const base = `http://127.0.0.1:${server.port}`;
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const size = { width: opts.width, height: opts.height };
  const errors: string[] = [];
  try {
    const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1, recordVideo: { dir: outDir, size } });
    const progress = await context.newPage();
    const proposal = await context.newPage();
    for (const p of [progress, proposal]) p.on("pageerror", (e) => errors.push(String(e)));
    const t0 = Date.now() + 2500;
    const q = `run=${encodeURIComponent(runName)}&replay=${t0}&minutes=${opts.minutes}${opts.from ? `&from=${opts.from}` : ""}`;
    await progress.goto(`${base}/?${q}`);
    await proposal.goto(`${base}/proposal?${q}`);
    log(`filming ${events} events over about ${opts.minutes} min`);
    const ms = opts.minutes * 60_000 + 2500;
    for (let t = 0; t < ms; t += 30_000) {
      await progress.waitForTimeout(Math.min(30_000, ms - t));
      log(`  ${Math.min(Math.round((t + 30_000) / 1000), Math.round(ms / 1000))}s`);
    }
    // The ending: open one claim's lineage on the proposal tab, hold the final screens.
    await proposal.click(".paper .marker").catch(() => {});
    await proposal.waitForTimeout(5000);
    await progress.waitForTimeout(1000);
    const videos: Array<[string, PwPage]> = [["progress", progress], ["proposal", proposal]];
    await context.close();
    const files: string[] = [];
    for (const [name, page] of videos) {
      const v = page.video();
      if (!v) continue;
      const dest = path.join(outDir, `${name}.webm`);
      renameSync(await v.path(), dest);
      files.push(dest);
    }
    for (const f of readdirSync(outDir)) if (f.endsWith(".webm") && !files.includes(path.join(outDir, f))) rmSync(path.join(outDir, f));
    if (errors.length) log(`page errors: ${errors.join("; ")}`);
    return convert(outDir, files, log);
  } finally {
    await browser.close();
    await server.close();
  }
}

export interface Film {
  duration: number;
  scenes: Array<{ id: string; from: number; to: number; lines: FilmLine[] }>;
}
/** A line of the script: when it starts in the film, and how long it takes to say. */
export interface FilmLine {
  id: string;
  say: string;
  at: number;
  dur: number;
}

export const FPS = 30;
/** One level each, from start to end: the music clearly there, the voice clearly over it. */
const VOICE_LUFS = -16;
const MUSIC_LUFS = -23.5;

/**
 * Film the demo screen (/stage), one 1920 x 1080 file. The page draws any
 * moment it is asked for, so each frame is drawn and kept on its own and
 * none is dropped; the voice clips and the music go under it when they have
 * been made (test-harness/voice/, not in git). With `sound`, the name of a
 * film already in the folder, its picture is kept and only its sound is made
 * again. With `talk`, it films the talk (/talk) as it runs with no holds: to
 * rehearse with, or to fall back on.
 */
export async function recordStage(runName: string, opts: { talk?: boolean; from?: number; to?: number; out?: string; sound?: string; log?: (l: string) => void } = {}): Promise<string[]> {
  const log = opts.log ?? (() => {});
  const runDir = path.join(RUNS_DIR, runName);
  if (!existsSync(path.join(runDir, "events.jsonl"))) throw new Error(`no run ${runName} in ${RUNS_DIR}`);
  const outDir = path.join(runDir, "video");
  const frames = mkdtempSync(path.join(tmpdir(), "mesh-film-"));
  mkdirSync(outDir, { recursive: true });
  const server = await startServer(0);
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const errors: string[] = [];
    const open = async (): Promise<PwPage> => {
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.goto(stageUrl(server.port, runName, opts.talk));
      await page.waitForSelector("body[data-ready]", { state: "attached", timeout: 20_000 });
      return page;
    };
    const first = await open();
    const film = JSON.parse(String(await first.evaluate("JSON.stringify({ duration: film.duration, scenes: film.scenes })"))) as Film;
    const from = opts.from ?? 0;
    const to = Math.min(opts.to ?? film.duration, film.duration);
    const total = Math.round((to - from) * FPS);
    log(opts.sound ? `new sound for ${opts.sound}` : `filming ${(to - from).toFixed(1)} s, ${total} frames`);
    let next = 0;
    const work = async (page: PwPage): Promise<void> => {
      while (next < total) {
        const i = next++;
        await page.evaluate(`film.seek(${from + i / FPS})`);
        await page.screenshot({ path: path.join(frames, `${String(i).padStart(6, "0")}.jpg`), type: "jpeg", quality: 94 });
        if (errors.length) throw new Error(`the stage failed: ${errors[0]}`);
        if (i % 900 === 0 && i) log(`  ${i} of ${total}`);
      }
    };
    if (!opts.sound) await Promise.all([work(first), ...Array.from({ length: 5 }, async () => work(await open()))]);
    const mp4 = path.join(outDir, opts.out ?? (opts.talk ? "talk.mp4" : "stage.mp4"));
    const voice = path.join(ENGINE_ROOT, "test-harness", "voice");
    const lines = film.scenes.flatMap((s) => s.lines).filter((l) => l.at >= from - 0.01 && l.at < to && existsSync(path.join(voice, `${l.id}.mp3`)));
    const args = ["-y", "-loglevel", "error", ...(opts.sound ? ["-i", path.join(outDir, path.basename(opts.sound))] : ["-framerate", String(FPS), "-i", path.join(frames, "%06d.jpg")])];
    if (lines.length) {
      const sound = path.join(frames, "sound.wav");
      mixSound(lines.map((l) => ({ file: path.join(voice, `${l.id}.mp3`), at: l.at - from })), path.join(voice, "music.mp3"), to - from, sound, log);
      args.push("-i", sound);
      if (opts.sound) args.push("-map", "0:v", "-map", "1:a");
      args.push("-c:a", "aac", "-b:a", "224k");
    }
    if (opts.sound) args.push("-c:v", "copy", "-movflags", "+faststart", mp4);
    else args.push("-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-shortest", mp4);
    execFileSync("ffmpeg", args, { stdio: ["ignore", "ignore", "inherit"] });
    return [mp4];
  } finally {
    await browser.close();
    await server.close();
    rmSync(frames, { recursive: true, force: true });
  }
}

const stageUrl = (port: number, runName: string, talk = false): string => `http://127.0.0.1:${port}/${talk ? "talk" : "stage"}?run=${encodeURIComponent(runName)}&film=1`;

/** The talk, open on so many pages at once, each drawing whatever moment it is asked for. */
export async function openTalk(runName: string, count: number): Promise<{ pages: PwPage[]; errors: string[]; close: () => Promise<void> }> {
  const server = await startServer(0);
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const errors: string[] = [];
  const close = async () => {
    await browser.close();
    await server.close();
  };
  try {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const pages = await Promise.all(Array.from({ length: count }, async () => {
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.goto(stageUrl(server.port, runName, true));
      await page.waitForSelector("body[data-ready]", { state: "attached", timeout: 20_000 });
      return page;
    }));
    return { pages, errors, close };
  } catch (e) {
    await close();
    throw e;
  }
}

/** The film, or the talk, as the page has it now: its scenes, and when each line is said. */
export async function filmPlan(runName: string, talk = false): Promise<Film> {
  const server = await startServer(0);
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    await page.goto(stageUrl(server.port, runName, talk));
    await page.waitForSelector("body[data-ready]", { state: "attached", timeout: 20_000 });
    return JSON.parse(String(await page.evaluate("JSON.stringify({ duration: film.duration, scenes: film.scenes })"))) as Film;
  } finally {
    await browser.close();
    await server.close();
  }
}

/** How loud a file is over all of it (LUFS). */
function loudness(file: string): number {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" });
  const m = [...r.stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1);
  if (!m) throw new Error(`no loudness for ${file}`);
  return Number(m[1]);
}

/**
 * The voice and the music, each at one gain from start to end. Nothing here
 * listens to anything else: no ducking, no loudness riding, so the music
 * stays where it is while someone talks, and the voice where it is over it.
 * The last limiter only catches the rare peak where the two meet.
 */
function mixSound(lines: Array<{ file: string; at: number }>, music: string, seconds: number, out: string, log: (l: string) => void): void {
  const dry = `${out}.voice.wav`;
  const ff = (args: string[]) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: ["ignore", "ignore", "inherit"] });
  const to = "aformat=sample_rates=48000:channel_layouts=stereo";
  ff([...lines.flatMap((l) => ["-i", l.file]), "-filter_complex", `${lines.map((l, i) => `[${i}:a]${to},adelay=${Math.round(l.at * 1000)}:all=1[v${i}]`).join(";")};${lines.map((_, i) => `[v${i}]`).join("")}amix=inputs=${lines.length}:normalize=0:duration=longest,apad,atrim=0:${seconds.toFixed(3)}[a]`, "-map", "[a]", dry]);
  const up = VOICE_LUFS - loudness(dry);
  const spoken = `volume=${up.toFixed(2)}dB,alimiter=limit=0.74:level=0:attack=2:release=40`;
  if (!existsSync(music)) return void ff(["-i", dry, "-af", spoken, out]);
  const bed = MUSIC_LUFS - loudness(music);
  log(`voice ${up.toFixed(1)} dB, music ${bed.toFixed(1)} dB, both held`);
  ff(["-i", dry, "-stream_loop", "-1", "-i", music, "-filter_complex", `[0:a]${spoken}[v];[1:a]${to},volume=${bed.toFixed(2)}dB,atrim=0:${seconds.toFixed(3)},afade=t=in:d=0.8,afade=t=out:st=${Math.max(0, seconds - 2.5).toFixed(3)}:d=2.5[m];[v][m]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.89:level=0:attack=1:release=20[a]`, "-map", "[a]", out]);
}

/** The deck as a PDF, one page a slide, as the screen draws it. */
export async function deckPdf(runName: string): Promise<string> {
  const runDir = path.join(RUNS_DIR, runName);
  const server = await startServer(0);
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    await page.goto(`http://127.0.0.1:${server.port}/deck?run=${encodeURIComponent(runName)}&print=1`);
    await page.waitForSelector("body[data-ready]", { state: "attached", timeout: 20_000 });
    const file = path.join(runDir, "deck.pdf");
    await page.pdf({ path: file, width: "1920px", height: "1080px", printBackground: true });
    return file;
  } finally {
    await browser.close();
    await server.close();
  }
}

function convert(outDir: string, webms: string[], log: (l: string) => void, lead = 0): string[] {
  let ffmpeg = true;
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
  } catch {
    ffmpeg = false;
  }
  if (!ffmpeg) {
    log("ffmpeg not found: the videos stay .webm");
    return webms;
  }
  const out: string[] = [];
  for (const w of webms) {
    const mp4 = w.replace(/\.webm$/, ".mp4");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...(lead ? ["-ss", lead.toFixed(2)] : []), "-i", w, "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4]);
    rmSync(w);
    out.push(mp4);
  }
  if (out.length === 2) {
    const both = path.join(outDir, "side-by-side.mp4");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", out[0]!, "-i", out[1]!, "-filter_complex", "hstack=inputs=2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p", both]);
    out.push(both);
  }
  return out;
}
