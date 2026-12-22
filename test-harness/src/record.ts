import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import { RUNS_DIR, readEvents, startServer } from "./server.js";

/**
 * Film a saved run as a video a talk can fall back on: the demo screen
 * (/stage, one 1920 x 1080 file), or the two working tabs on one replay
 * clock. And print the run's deck as a PDF. Uses Playwright (not an engine dependency: it is
 * found where it is installed, or the command says how to get it) and
 * ffmpeg for mp4 and a side-by-side cut, when ffmpeg is there.
 *
 * Out: <run>/video/stage.mp4 and <run>/deck.pdf; <run>/video/progress.mp4, proposal.mp4, side-by-side.mp4 (or .webm).
 */

interface PwPage {
  goto(url: string): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  waitForSelector(selector: string, o: { state: "attached"; timeout: number }): Promise<unknown>;
  evaluate(js: string): Promise<unknown>;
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

/**
 * Film the demo screen (/stage): one 1920 x 1080 file, the story and then
 * the deck, played by itself. It ends when the page says it is done.
 */
export async function recordStage(runName: string, opts: { speed: number; log?: (l: string) => void }): Promise<string[]> {
  const log = opts.log ?? (() => {});
  const runDir = path.join(RUNS_DIR, runName);
  if (!existsSync(path.join(runDir, "events.jsonl"))) throw new Error(`no run ${runName} in ${RUNS_DIR}`);
  const outDir = path.join(runDir, "video");
  mkdirSync(outDir, { recursive: true });
  const server = await startServer(0);
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const size = { width: 1920, height: 1080 };
  const errors: string[] = [];
  try {
    const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1, recordVideo: { dir: outDir, size } });
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(String(e)));
    const opened = Date.now();
    await page.goto(`http://127.0.0.1:${server.port}/stage?run=${encodeURIComponent(runName)}&speed=${opts.speed}&hint=0`);
    await page.waitForSelector("body[data-ready]", { state: "attached", timeout: 20_000 });
    await page.waitForTimeout(400);
    const lead = (Date.now() - opened) / 1000;
    await page.keyboard.press("Space");
    log(`filming the stage at ${opts.speed}x`);
    for (let step = ""; ; ) {
      await page.waitForTimeout(1000);
      const now = String(await page.evaluate("document.body.dataset.step + (document.body.dataset.done ? ' done' : '')"));
      if (now !== step) log(`  step ${now}`);
      step = now;
      if (now.endsWith("done")) break;
      if (errors.length) throw new Error(`the stage failed: ${errors[0]}`);
      if ((Date.now() - opened) / 1000 > 1200) throw new Error("the stage did not finish in 20 minutes");
    }
    const video = page.video();
    await context.close();
    if (!video) throw new Error("the browser recorded nothing");
    const webm = path.join(outDir, "stage.webm");
    renameSync(await video.path(), webm);
    return convert(outDir, [webm], log, lead);
  } finally {
    await browser.close();
    await server.close();
  }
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
