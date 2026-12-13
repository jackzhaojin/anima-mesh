import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { ENGINE_VERSION } from "../src/version.js";

/** v3.2.1: the run prompt names the build that ran, so the constant must follow package.json. */
describe("ENGINE_VERSION", () => {
  it("is package.json's version (bump both together)", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
    expect(ENGINE_VERSION).toBe(pkg.version);
  });
});
