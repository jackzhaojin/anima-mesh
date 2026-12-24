import { describe, expect, it } from "vitest";
import { heardShare, levels } from "../test-harness/src/film-check.js";

/**
 * The film check (test-harness/src/film-check.ts) on made-up sound: it has
 * to pass a mix where both sounds hold, and fail one where either gives way.
 */

const RATE = 4_000;
const SECONDS = 60;
/** Noise that is the same every time. */
const noise = (seed: number): Float32Array => {
  let s = seed;
  return Float32Array.from({ length: RATE * SECONDS }, () => ((s = (s * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648) * 2 - 1);
};
/** Someone who speaks for six seconds and is quiet for four. */
const speaks = (i: number) => (i / RATE) % 10 < 6;
const voice = noise(7).map((v, i) => (speaks(i) ? v * 0.2 : 0));
const music = noise(11).map((v) => v * 0.2);
const mix = (v: (i: number) => number, m: (i: number) => number) => voice.map((x, i) => x * v(i) + music[i]! * m(i));
const failed = (x: Float32Array) => levels(x, voice, music, RATE).filter((c) => !c.ok).map((c) => c.id);

describe("mesh harness: the film check", () => {
  it("passes a mix where both sounds hold their level", () => {
    expect(failed(mix(() => 2, () => 0.8))).toEqual([]);
  });

  it("fails music that drops when someone speaks, and a voice that drops for a while", () => {
    expect(failed(mix(() => 2, (i) => (speaks(i) ? 0.6 : 0.8)))).toContain("music_holds");
    expect(failed(mix((i) => (i / RATE > 20 && i / RATE < 36 ? 1.3 : 2), () => 0.8))).toEqual(["voice_holds"]);
  });

  it("fails music nobody would notice, and music that covers the voice", () => {
    expect(failed(mix(() => 2, () => 0.2))).toEqual(["music_heard"]);
    expect(failed(mix(() => 2, () => 1.6))).toEqual(["music_heard"]);
  });

  it("fails a film with no voice or no music in it", () => {
    expect(levels(new Float32Array(voice.length), new Float32Array(voice.length), music, RATE)).toEqual([expect.objectContaining({ id: "voice_holds", ok: false })]);
    expect(levels(voice, voice, new Float32Array(voice.length), RATE).find((c) => c.id === "music_holds")).toMatchObject({ ok: false });
  });

  it("knows a line that was said from one that was cut short, however its numbers are written", () => {
    const say = "The client counted fourteen thousand pages. So it's really twenty thousand.";
    expect(heardShare(say, "The client counted 14,000 pages. So it's really 20,000.")).toBe(1);
    expect(heardShare(say, "The client counted")).toBeLessThan(0.6);
    expect(heardShare("Don't touch the price.", "don’t touch the price")).toBe(1);
  });
});
