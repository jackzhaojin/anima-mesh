import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { promisify } from "node:util";
import { FPS, openTalk, type PwPage } from "./record.js";
import { RUNS_DIR } from "./server.js";
import { ENGINE_ROOT } from "./world.js";

/**
 * The talk as a folder a browser opens from a disk: a page, one silent MP4
 * for each press of the space bar, and a short one that goes round while the
 * picture waits. For a laptop with no engine on it, or a room where nobody
 * wants to start a server. The clips are cut out of a film of the talk
 * (`record --talk`); the holds are not in that film and are drawn here, and
 * so is where each number of the deck comes from. With `slices`, the same in
 * one piece for each part of the talk, which the space bar can stop.
 */

export interface TalkHold {
  at: number;
  go: number;
  scene: string;
  part: string;
}
export interface Cut {
  /** The first and the last frame of the film that belong to this press. */
  from: number;
  to: number;
  part: number;
  /** The page of the deck it stops on. */
  page?: number;
  /** The hold it stops at, counted from 0. */
  hold: number;
  /** A slice with the deck in it: when each page stands still, in seconds from its start. */
  stands?: Array<{ page: number; from: number; to: number }>;
}

/** Which frames of the film each press plays. */
export function cutsOf(holds: TalkHold[], frames: number): Cut[] {
  const parts = [...new Set(holds.map((h) => h.part))];
  let page = 0;
  return holds.map((h, i) => {
    const from = i ? Math.round(holds[i - 1]!.go * FPS) : 0;
    const to = Math.min(frames - 1, Math.round(h.at * FPS));
    return { from, to, hold: i, part: parts.indexOf(h.part), ...(h.scene === "deck" ? { page: ++page } : {}) };
  });
}

/** The same frames in one piece for each part of the talk: as many presses as it has parts. */
export function slicesOf(cuts: Cut[]): Cut[] {
  return [...new Set(cuts.map((c) => c.part))].map((part) => {
    const mine = cuts.filter((c) => c.part === part);
    const [first, last] = [mine[0]!, mine.at(-1)!];
    const seconds = (frame: number) => (frame - first.from) / FPS;
    const stands = mine.flatMap((c, i) => (c.page ? [{ page: c.page, from: seconds(c.to) - 0.1, to: seconds(mine[i + 1]?.from ?? c.to + 1) }] : []));
    return { from: first.from, to: last.to, part, hold: last.hold, ...(last.page ? { page: last.page } : {}), ...(stands.length ? { stands } : {}) };
  });
}

const run = promisify(execFile);
// The film's pictures went from JPEG to video with JPEG's own colours and nothing said so; a browser would guess
// the other kind for a picture this large and make the dark ones darker. This says it, in the video itself: as
// options to the encoder it is overruled by what the frames came with.
const COLOUR = ["-bsf:v", "h264_metadata=matrix_coefficients=6:colour_primaries=1:transfer_characteristics=13"];
const encode = (out: string) => ["-an", "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", ...COLOUR, "-movflags", "+faststart", out];

/** Work through a list, a few at a time. */
async function each<T>(list: T[], width: number, fn: (x: T, worker: number) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(width, list.length) }, async (_, w) => {
    while (next < list.length) await fn(list[next++]!, w);
  }));
}

export async function makeClips(runName: string, filmName: string, opts: { slices?: boolean; out?: string; log?: (l: string) => void } = {}): Promise<string> {
  const log = opts.log ?? (() => {});
  const video = path.join(RUNS_DIR, path.basename(runName), "video");
  const film = path.join(video, path.basename(filmName));
  if (!existsSync(film)) throw new Error(`no film ${filmName} in the run's video folder: pnpm mesh-harness record ${runName} --talk`);
  const name = path.basename(film, ".mp4");
  const work = mkdtempSync(path.join(tmpdir(), "mesh-clips-"));
  const talk = await openTalk(runName, 6);
  try {
    const { holds, loop, nearly, duration } = JSON.parse(String(await talk.pages[0]!.evaluate("JSON.stringify({ holds: film.clips.holds, loop: film.loop, nearly: film.nearly, duration: film.duration })"))) as { holds: TalkHold[]; loop: number; nearly: number; duration: number };
    const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "v", "-show_entries", "stream=nb_frames", "-of", "default=nw=1:nk=1", film]);
    const frames = Number.parseInt(stdout, 10);
    if (Math.abs(frames - Math.round(duration * FPS)) > 1) throw new Error(`${filmName} is not a film of the talk as it is now (${frames} frames, the talk takes ${Math.round(duration * FPS)}): record it again`);
    const every = cutsOf(holds, frames);
    const cuts = opts.slices ? slicesOf(every) : every;
    const dir = path.join(video, path.basename(opts.out ?? `${name}-${opts.slices ? `${cuts.length}-slices` : "clips"}`));
    for (const d of ["clips", "numbers"]) mkdirSync(path.join(dir, d), { recursive: true });
    const id = (i: number) => String(i + 1).padStart(2, "0");

    log(`cutting ${cuts.length} clips`);
    await each(cuts, 3, async (c) => {
      const i = cuts.indexOf(c);
      // A quarter of a frame early, so the first one kept is this one.
      await run("ffmpeg", ["-y", "-v", "error", "-ss", String(Math.max(0, (c.from - 0.25) / FPS)), "-i", film, "-frames:v", String(c.to - c.from + 1), ...encode(path.join(dir, "clips", `${id(i)}.mp4`))]);
    });

    // What still moves while it waits: nothing, the lights on the lines (half the loop), or more than those.
    const held = new Map<number, number>();
    const shot = (p: PwPage, i: number, idle: number) => p.evaluate(`film.seek(${holds[cuts[i]!.hold]!.at}, ${idle})`).then(() => p.screenshot({ type: "png" }) as Promise<Buffer>);
    await each(cuts.map((_, i) => i), 6, async (i, w) => {
      const p = talk.pages[w]!;
      const first = await shot(p, i, 0);
      const moves = [];
      for (const k of [0.07, 0.19, 0.31]) moves.push(!first.equals(await shot(p, i, loop * k)));
      if (moves.some(Boolean)) held.set(i, first.equals(await shot(p, i, loop / 2)) ? loop / 2 : loop);
    });
    const jobs = [...held].flatMap(([i, seconds]) => {
      const count = Math.round(seconds * FPS);
      mkdirSync(path.join(work, id(i)));
      return Array.from({ length: count }, (_, k) => ({ i, k, idle: (k / count) * seconds }));
    });
    log(`drawing ${held.size} holds, ${jobs.length} frames`);
    await each(jobs, 6, async (j, w) => {
      const p = talk.pages[w]!;
      await p.evaluate(`film.seek(${holds[cuts[j.i]!.hold]!.at}, ${j.idle})`);
      await p.screenshot({ path: path.join(work, id(j.i), `${String(j.k).padStart(4, "0")}.jpg`), type: "jpeg", quality: 94 });
    });
    await each([...held.keys()], 3, async (i) => void (await run("ffmpeg", ["-y", "-v", "error", "-framerate", String(FPS), "-i", path.join(work, id(i), "%04d.jpg"), ...encode(path.join(dir, "clips", `${id(i)}-hold.mp4`))])));

    // Every number in the deck, and where it comes from.
    const p = talk.pages[0]!;
    await p.evaluate(`document.head.insertAdjacentHTML("beforeend", "<style>.trace { animation: none !important; opacity: 1 !important } .trace path { animation: none !important; stroke-dashoffset: 0 !important }</style>")`);
    const pages: Record<number, { main: string | null; figures: Array<{ box: number[]; image: string }> }> = {};
    let images = 0;
    for (const [i, c] of every.entries()) {
      if (!c.page) continue;
      await p.evaluate(`film.seek(${holds[i]!.at})`);
      const found = JSON.parse(String(await p.evaluate(`JSON.stringify(film.figures(${c.page}))`))) as { main: string | null; figures: Array<{ text: string; box: number[] }> };
      const image = new Map<string, string>();
      for (const text of new Set([...found.figures.map((f) => f.text), ...(found.main ? [found.main] : [])])) {
        const file = `numbers/page-${String(c.page).padStart(2, "0")}-${image.size + 1}.jpg`;
        await p.evaluate(`film.trace(${c.page}, ${JSON.stringify(text)})`);
        await p.screenshot({ path: path.join(dir, file), type: "jpeg", quality: 90 });
        image.set(text, file);
        images++;
      }
      await p.evaluate("film.trace()");
      pages[c.page] = { main: found.main ? image.get(found.main)! : null, figures: found.figures.map((f) => ({ box: f.box, image: image.get(f.text)! })) };
    }
    if (talk.errors.length) throw new Error(`the talk failed: ${talk.errors[0]}`);
    log(`${images} numbers`);

    const data = {
      fps: FPS,
      nearly,
      // A long clip is stopped by the space bar and goes on from there; a short one is finished by it.
      pauses: !!opts.slices,
      parts: [...new Set(holds.map((h) => h.part))],
      clips: cuts.map((c, i) => ({ play: `clips/${id(i)}.mp4`, ...(held.has(i) ? { hold: `clips/${id(i)}-hold.mp4` } : {}), seconds: (c.to - c.from + 1) / FPS, part: c.part, ...(c.page ? { page: c.page } : {}), ...(c.stands ? { stands: c.stands } : {}) })),
      pages,
    };
    const page = readFileSync(path.join(ENGINE_ROOT, "test-harness/ui/clips.html"), "utf8");
    const html = path.join(dir, `${path.basename(dir)}.html`);
    writeFileSync(html, page.replace("/*TALK*/ null", () => JSON.stringify(data).replace(/</g, "\\u003c")), "utf8");
    return html;
  } finally {
    await talk.close();
    rmSync(work, { recursive: true, force: true });
  }
}
