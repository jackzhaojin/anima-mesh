import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { loadBundle } from "../src/okf/bundle.js";
import { deckModel, type DeckModel } from "../test-harness/src/deck.js";
import { Run } from "../test-harness/src/run.js";
import { TEAM } from "../test-harness/src/world.js";

/**
 * The demo's story (test-harness/data/story.json, drawn by
 * test-harness/ui/story-*.js): what is said and what is shown has to be
 * what the run holds, the picture has to hang on words that are said, and
 * the screen stays nearly free of words.
 */

const HERE = path.join(import.meta.dirname, "..", "test-harness");
const ui = (f: string) => readFileSync(path.join(HERE, "ui", f), "utf8");
const FILES = ["story-opening.js", "story-idea.js", "story-scenes.js", "story-ending.js"];
interface Line {
  id: string;
  say: string;
}
const story = JSON.parse(readFileSync(path.join(HERE, "data/story.json"), "utf8")) as { scenes: Array<{ id: string; part: string; page?: number; lines: Line[] }> };
const lines = story.scenes.flatMap((s) => s.lines);

/** Every number the script says in words, and the figure it stands for ("" for one that is not a figure of the run's). */
const SAID: Array<[RegExp, string]> = [
  [/eleven hundred and forty/g, "1,140"],
  [/two hundred and twelve/g, "212"],
  [/fourteen thousand/g, "14,000"],
  [/twenty thousand/g, "20,000"],
  [/thirty-nine hundred/g, "3,900"],
  [/nineteen hundred and twenty/g, "1,920"],
  [/one million,? four hundred and sixteen thousand/g, "1,416,000"],
  [/one million,? (and )?eighty thousand/g, "1,080,000"],
  [/twelve hundred/g, "1,200"],
  [/nine hundred/g, "900"],
  [/three hundred/g, "300"],
  [/six hundred and forty/g, "640"],
  [/two hundred thousand/g, "200,000"],
  [/eighty thousand/g, "80,000"],
  [/fifty-six thousand/g, "56,000"],
];

/** What a QR code of version 3, level M says (29 modules a side, one block of 44 bytes): the plain bytes, with nothing repaired. */
function readQr(rows: string[]): string {
  const N = 29;
  expect(rows.map((r) => r.length), "29 rows of 29").toEqual(Array(N).fill(N));
  const dark = (y: number, x: number) => rows[y]![x] === "1";
  // The format beside the top left corner: two bits of level, three of mask, under a fixed pattern.
  const format = [0, 1, 2, 3, 4].reduce((v, x) => v * 2 + Number(dark(8, x)), 0) ^ 0b10101;
  expect(format >> 3, "level M").toBe(0);
  const MASKS = [(y: number, x: number) => (y + x) % 2, (y: number) => y % 2, (_: number, x: number) => x % 3, (y: number, x: number) => (y + x) % 3, (y: number, x: number) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2, (y: number, x: number) => ((y * x) % 2) + ((y * x) % 3), (y: number, x: number) => (((y * x) % 2) + ((y * x) % 3)) % 2, (y: number, x: number) => (((y + x) % 2) + ((y * x) % 3)) % 2];
  const mask = MASKS[format & 7]!;
  const fixed = (y: number, x: number) => (y < 9 && x < 9) || (y < 9 && x > N - 9) || (y > N - 9 && x < 9) || y === 6 || x === 6 || (y > 19 && y < 25 && x > 19 && x < 25);
  let bits = "";
  for (let right = N - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let i = 0; i < N; i++) for (const x of [right, right - 1]) {
      const y = up ? N - 1 - i : i;
      if (!fixed(y, x)) bits += dark(y, x) !== (mask(y, x) === 0) ? "1" : "0";
    }
  }
  expect(bits.slice(0, 4), "plain bytes").toBe("0100");
  const count = Number.parseInt(bits.slice(4, 12), 2);
  return Array.from({ length: count }, (_, i) => String.fromCharCode(Number.parseInt(bits.slice(12 + i * 8, 20 + i * 8), 2))).join("");
}

describe("mesh harness: the demo's story", () => {
  let model: DeckModel;
  let held: string;
  beforeAll(async () => {
    const run = new Run({ mode: "scripted", label: "story", runDir: mkdtempSync(path.join(tmpdir(), "mesh-story-")), capUsd: 1, edges: true, maxRounds: 3, model: "claude-sonnet-5-5", effort: "medium", harness: "anthropic-api", env: {} });
    await run.play();
    const team = await loadBundle(path.join(run.world.dirOf(TEAM), "bundle"));
    model = deckModel(team)!;
    // The claims with their evidence, and every record the team's brain holds.
    held = JSON.stringify(model) + team.concepts.map((c) => c.body).join("\n");
  }, 60_000);

  it("builds every page of the deck once, and every scene has its drawing", () => {
    const pages = story.scenes.flatMap((s) => (s.page ? [s.page] : []));
    // The cover stands from the start; the rest are each built in a scene.
    expect([1, ...pages].sort((a, b) => a - b)).toEqual(model.slides.map((s) => s.n));
    const all = FILES.map(ui).join("\n");
    for (const s of story.scenes) expect(all, s.id).toMatch(new RegExp(`^  ${s.id}(\\(s, w\\) \\{|: (?:build|rows)\\()`, "m"));
  });

  it("hangs every move on a word that is said", () => {
    const cues = FILES.flatMap((f) => [...ui(f).matchAll(/\b(?:c|say)\("([a-z]+\d*[a-z]?)", "([^"]+)"/g)].map((m) => [m[1]!, m[2]!] as const));
    cues.push(...FILES.flatMap((f) => [...ui(f).matchAll(/w\.cue\(s, "([a-z]+\d*[a-z]?)", "([^"]+)"/g)].map((m) => [m[1]!, m[2]!] as const)));
    expect(cues.length).toBeGreaterThan(80);
    // A scene the talk also uses may ask whether a word is said at all; the film's own planted figure has to be.
    const asked = new Set(FILES.flatMap((f) => [...ui(f).matchAll(/w\.said\(s, "(\w+)", "([^"]+)"\)/g)].map((m) => `${m[1]} ${m[2]}`)));
    expect([...asked].sort()).toEqual(["ran1 The prompts", "ran1 planted"]);
    expect(lines.find((l) => l.id === "ran1")!.say).toContain("planted");
    for (const [id, word] of cues) {
      if (asked.has(`${id} ${word}`)) continue;
      const line = lines.find((l) => l.id === id);
      expect(line, `no line ${id}`).toBeTruthy();
      expect(line!.say.toLowerCase(), `${id}: ${word}`).toContain(word.toLowerCase());
    }
  });

  it("says and shows no figure that the run does not hold", () => {
    for (const l of lines) {
      let left = l.say.toLowerCase();
      for (const [words, figure] of SAID)
        left = left.replace(words, () => {
          expect(held, `${l.id} says ${figure}`).toContain(figure);
          return "#";
        });
      // No number is only part of what was said ("twelve hundred" of "twelve hundred and forty").
      const word = "(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\w+teen|\\w+ty|hundred|thousand|million)";
      expect(left, l.id).not.toMatch(new RegExp(`#(?: and|,)? ${word}\\b|\\b${word}(?: and|,)? #`));
      // What is left is small: under a hundred, and spelled out.
      expect(left, l.id).not.toMatch(/hundred|thousand|million|\d/);
    }
    const labels = FILES.flatMap((f) => [...ui(f).matchAll(/label: "([^"]*\d[^"]*)"/g)].map((m) => m[1]!));
    expect(labels.length).toBeGreaterThan(20);
    const records = held.replace(/&nbsp;/g, " ");
    for (const label of labels) for (const n of label.match(/\d[\d,.]*\d|\d/g)!) {
      // The one planted figure is shown being thrown out.
      if (label === "40%") expect(records).not.toMatch(/40 percent/);
      else expect(records, label).toContain(n);
    }
  });

  it("shows the five runs with models as they were recorded", () => {
    const table = readFileSync(path.join(HERE, "..", "ai-docs/2026-12-20-multiplayer-harness/04-real-model-results.md"), "utf8");
    const scores = [...table.matchAll(/^\| deck-ai\d \| (\d+) of 20 \|/gm)].map((m) => Number(m[1]));
    expect(ui("story-ending.js")).toContain(`const runs = [${scores.join(", ")}];`);
    const best = scores.filter((n) => n === Math.max(...scores)).length;
    expect({ runs: scores.length, best, max: Math.max(...scores) }).toEqual({ runs: 5, best: 1, max: 19 });
    expect(lines.find((l) => l.id === "ran3d")!.say).toMatch(/five times.*None of them has passed every check.*best one got nineteen out of twenty/);
  });

  it("ends on a code that opens the address written beside it", async () => {
    const { url, rows } = JSON.parse(/export const REPO = (\{[\s\S]*?\});/.exec(ui("story-ending.js"))![1]!.replace(/\b(url|rows): /g, '"$1": ').replace(/,(\s*[\]}])/g, "$1")) as { url: string; rows: string[] };
    expect(url).toMatch(/^https:\/\/github\.com\//);
    expect(ui("story-ending.js")).toContain(`"${url.replace("https://", "")}"`);
    expect(readQr(rows)).toBe(url);
  });

  it("puts almost no words on the screen beside the deck's own", () => {
    const shown = FILES.flatMap((f) => [...ui(f).matchAll(/(?:label: |\btext\()"([^"]+)"/g), ...ui(f).matchAll(/\[\["evidence".*?\]\]/gs)].map((m) => m[1] ?? "evidence argument claim"));
    const words = new Set(shown.flatMap((s) => s.match(/[A-Za-z][A-Za-z.\/-]{2,}/g) ?? []));
    expect([...words].sort().join(" ").split(" ").length, [...words].join(" ")).toBeLessThanOrEqual(24);
    for (const s of shown) expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(3);
  });

  it("keeps anyone's voice and the music out of git", () => {
    expect(readFileSync(path.join(HERE, "..", ".gitignore"), "utf8")).toMatch(/^test-harness\/voice\/$/m);
  });
});
