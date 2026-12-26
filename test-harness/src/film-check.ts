import { execFile, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { promisify } from "node:util";
import { filmPlan, FPS, type FilmLine } from "./record.js";
import { RUNS_DIR } from "./server.js";
import { ENGINE_ROOT } from "./world.js";

/**
 * Does a film of the demo hold up? Measured on the finished file, since a
 * person cannot be asked to watch six minutes after every change: neither
 * sound pulls the other down, the music can be heard, every line is in the
 * film as it was written, nothing stands still, and no frame is missing.
 * It cannot say whether the film is any good.
 */

export interface FilmCheck {
  id: string;
  ok: boolean;
  /** Not run, and why: said out loud, never counted as a pass. */
  skipped?: boolean;
  detail: string;
}

const RATE = 16_000;
/** Limits: how far a level may move, how far the music sits under the voice, how long a picture may stand still. */
const LIMIT = { voice: 2, music: 0.5, under: [5, 14] as const, still: 4, peak: -0.5 };

const db = (gain: number) => 20 * Math.log10(Math.max(1e-6, Math.abs(gain)));
const at = (list: number[], q: number) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(q * list.length))]!;

/** How much of the voice and of the music, each by itself, a stretch of the finished sound is made of. */
export function shares(mix: Float32Array, voice: Float32Array, music: Float32Array, from: number, to: number): { voice: number | null; music: number | null } {
  let [vv, mm, vm, yv, ym] = [0, 0, 0, 0, 0];
  for (let i = from; i < to; i++) {
    const [y, v, m] = [mix[i] ?? 0, voice[i] ?? 0, music[i] ?? 0];
    vv += v * v;
    mm += m * m;
    vm += v * m;
    yv += y * v;
    ym += y * m;
  }
  const n = Math.max(1, to - from);
  const [spoken, played] = [vv / n > 1e-4, mm / n > 1e-6];
  if (spoken && played) {
    const det = vv * mm - vm * vm;
    return { voice: (yv * mm - ym * vm) / det, music: (ym * vv - yv * vm) / det };
  }
  return { voice: spoken ? yv / vv : null, music: played ? ym / mm : null };
}

/** The level of each sound through the film: does either move when the other plays? */
export function levels(mix: Float32Array, voice: Float32Array, music: Float32Array, rate = RATE): FilmCheck[] {
  const step = 2 * rate;
  const heard: number[] = [];
  const under: number[] = [];
  const alone: number[] = [];
  // Not the fades at either end.
  for (let a = step; a + step <= mix.length - 2 * step; a += step) {
    const s = shares(mix, voice, music, a, a + step);
    if (s.voice !== null) heard.push(db(s.voice));
    if (s.music !== null) (s.voice !== null ? under : alone).push(db(s.music));
  }
  const spread = (l: number[]) => at(l, 0.95) - at(l, 0.05);
  const out: FilmCheck[] = [];
  if (!heard.length) return [{ id: "voice_holds", ok: false, detail: "no voice was found in the film" }];
  out.push({ id: "voice_holds", ok: spread(heard) <= LIMIT.voice, detail: `the voice moves ${spread(heard).toFixed(1)} dB over the film (at most ${LIMIT.voice})` });
  const bed = [...under, ...alone];
  if (!bed.length) return [...out, { id: "music_holds", ok: false, detail: "no music was found in the film" }];
  const dip = alone.length && under.length ? at(alone, 0.5) - at(under, 0.5) : 0;
  out.push({ id: "music_holds", ok: spread(bed) <= LIMIT.music && Math.abs(dip) <= LIMIT.music, detail: `the music moves ${spread(bed).toFixed(1)} dB over the film and ${Math.abs(dip).toFixed(1)} dB when someone speaks (at most ${LIMIT.music})` });
  const power = (x: Float32Array, gain: number) => {
    let sum = 0;
    let n = 0;
    for (let i = 0; i < x.length; i++) if (Math.abs(voice[i] ?? 0) > 0.003) [sum, n] = [sum + x[i]! * x[i]!, n + 1];
    return db(Math.sqrt(sum / Math.max(1, n))) + gain;
  };
  const gap = power(voice, at(heard, 0.5)) - power(music, at(bed, 0.5));
  out.push({ id: "music_heard", ok: gap >= LIMIT.under[0] && gap <= LIMIT.under[1], detail: `under the words the music sits ${gap.toFixed(1)} dB below the voice (${LIMIT.under[0]} to ${LIMIT.under[1]})` });
  return out;
}

const NUMBER = /^(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|(twen|thir|for|fif|six|seven|eigh|nine)ty(-\w+)?|hundred|thousand|million|and|a|euros?|\d[\d,.]*)$/;
/** How much of a line came through, by its words. Numbers are left out: a transcript writes them as digits. */
export function heardShare(say: string, heard: string): number {
  const words = (s: string) => s.toLowerCase().replace(/[’']/g, "").split(/[^a-z0-9,.-]+/).map((w) => w.replace(/^[,.-]+|[,.-]+$/g, "")).filter((w) => w && !NUMBER.test(w));
  const said = words(say);
  if (!said.length) return 1;
  const got = words(heard);
  const found = said.filter((w) => {
    const i = got.indexOf(w);
    if (i >= 0) got.splice(i, 1);
    return i >= 0;
  });
  return found.length / said.length;
}

function sound(file: string, before: string[] = []): Float32Array {
  const r = spawnSync("ffmpeg", ["-v", "error", ...before, "-i", file, "-vn", "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"], { maxBuffer: 1 << 29 });
  if (r.status !== 0) throw new Error(`ffmpeg could not read ${file}: ${r.stderr}`);
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + (r.stdout.byteLength & ~3)));
}

/** Where `x` sits in the finished sound: an encoder or a limiter hands it on a few samples late. */
function lined(x: Float32Array, mix: Float32Array): Float32Array {
  const [from, to, near] = [10 * RATE, Math.min(mix.length, 40 * RATE), 120];
  let best = 0;
  let most = -Infinity;
  for (let lag = -near; lag <= near; lag++) {
    let sum = 0;
    for (let i = from; i < to; i++) sum += mix[i]! * (x[i - lag] ?? 0);
    if (sum > most) [best, most] = [lag, sum];
  }
  const out = new Float32Array(mix.length);
  for (let i = 0; i < out.length; i++) out[i] = x[i - best] ?? 0;
  return out;
}

const run = promisify(execFile);

async function lineByLine(film: string, lines: FilmLine[], model: string): Promise<FilmCheck> {
  const dir = mkdtempSync(path.join(tmpdir(), "mesh-heard-"));
  const poor: string[] = [];
  try {
    let next = 0;
    const work = async (): Promise<void> => {
      while (next < lines.length) {
        const l = lines[next++]!;
        const wav = path.join(dir, `${l.id}.wav`);
        await run("ffmpeg", ["-v", "error", "-ss", String(Math.max(0, l.at - 0.25)), "-t", String(l.dur + 0.5), "-i", film, "-vn", "-ac", "1", "-ar", String(RATE), wav]);
        const { stdout } = await run("whisper-cli", ["-m", model, "-f", wav, "-nt", "-np", "-t", "2"]);
        const share = heardShare(l.say, stdout);
        if (share < 0.8) poor.push(`${l.id} (${Math.round(share * 100)}%): "${stdout.trim()}"`);
      }
    };
    await Promise.all(Array.from({ length: 4 }, work));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return { id: "every_line_heard", ok: !poor.length, detail: poor.length ? `not heard as written: ${poor.join("; ")}` : `${lines.length} lines, each heard over the music as it is written` };
}

/** Check a film of a run, or of its talk (in its video folder). */
export async function checkFilm(runName: string, name: string, talk = false, env: Record<string, string | undefined> = process.env): Promise<FilmCheck[]> {
  const film = path.join(RUNS_DIR, path.basename(runName), "video", path.basename(name));
  if (!existsSync(film)) throw new Error(`no film ${name} in the run's video folder`);
  const plan = await filmPlan(runName, talk);
  const lines = plan.scenes.flatMap((s) => s.lines);
  const out: FilmCheck[] = [];

  const probe = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v", "-show_entries", "stream=nb_frames", "-of", "default=nw=1:nk=1", film], { encoding: "utf8" });
  const [frames, want] = [Number.parseInt(probe.stdout, 10), Math.round(plan.duration * FPS)];
  out.push({ id: "every_frame", ok: Math.abs(frames - want) <= 1, detail: `${frames} frames, and the story as it is now takes ${want}` });

  const still = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", film, "-an", "-vf", `scale=480:-1,freezedetect=n=0.0006:d=${LIMIT.still}`, "-f", "null", "-"], { encoding: "utf8" });
  const stops = [...still.stderr.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => `${Math.floor(Number(m[1]) / 60)}:${String(Math.floor(Number(m[1]) % 60)).padStart(2, "0")}`);
  out.push({ id: "nothing_stands_still", ok: !stops.length, detail: stops.length ? `the picture stands still for over ${LIMIT.still} s at ${stops.join(", ")}` : `no picture stands still for over ${LIMIT.still} s` });

  const voiceDir = path.join(ENGINE_ROOT, "test-harness", "voice");
  const silent = lines.filter((l) => !existsSync(path.join(voiceDir, `${l.id}.mp3`))).map((l) => l.id);
  if (silent.length) return [...out, { id: "sound", ok: silent.length === lines.length, skipped: silent.length === lines.length, detail: silent.length === lines.length ? "no voice clips here, so the sound was not checked" : `no clip for ${silent.join(", ")}` }];
  const mix = sound(film);
  const voice = new Float32Array(mix.length);
  for (const l of lines) {
    // To the millisecond, as the film places it: half of one is enough to put two copies of a voice out of step.
    const start = Math.round((Math.round(l.at * 1000) * RATE) / 1000);
    sound(path.join(voiceDir, `${l.id}.mp3`)).forEach((v, i) => (voice[start + i] = v));
  }
  const music = path.join(voiceDir, "music.mp3");
  out.push(...levels(mix, lined(voice, mix), existsSync(music) ? lined(sound(music, ["-stream_loop", String(Math.ceil(plan.duration / 60))]).subarray(0, mix.length), mix) : new Float32Array(mix.length)));
  const loud = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", film, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" });
  const peak = Number([...loud.stderr.matchAll(/Peak:\s+(-?[\d.]+) dBFS/g)].at(-1)?.[1] ?? 0);
  out.push({ id: "no_clipping", ok: peak <= LIMIT.peak, detail: `the loudest peak is ${peak} dBFS (at most ${LIMIT.peak})` });

  const model = env.WHISPER_MODEL;
  if (model && existsSync(model)) out.push(await lineByLine(film, lines, model));
  else out.push({ id: "every_line_heard", ok: true, skipped: true, detail: "not checked: set WHISPER_MODEL to a whisper.cpp model file" });
  return out;
}
