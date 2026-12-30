import { describe, it, expect, afterEach } from "vitest";
import { rm, readFile } from "node:fs/promises";
import * as path from "node:path";
import { makeTree, concept } from "./helpers.js";
import { runAgent } from "../src/harness/run.js";
import { runDirectionCore, type DirectionMessage } from "../src/harness/direction-core.js";
import { FsInstanceStore } from "../src/instance/store-fs.js";
import { FakeProvider } from "../src/providers/fake.js";
import {
  parseReadRequests,
  stripReadRequests,
  serveReadRequests,
  readRequestCapabilityLines,
  MAX_DRIVE_READ_ROUNDS,
  TOTAL_READ_CHARS,
  shareChars,
  PER_FILE_CHARS,
} from "../src/harness/read-requests.js";
import { loadInstance } from "../src/instance/config.js";
import type { AgentConcept } from "../src/agents/concept.js";
import { createAnthropicApiProvider } from "../src/providers/anthropic-api.js";
import { ENGINE_VERSION } from "../src/version.js";

/**
 * Ask-driven retrieval (v0.17.0). The inline heuristics can't know what THIS
 * run is about — "read my 2015 agreement" loses every recency race. The model
 * ends its output with a `read-request` block; deterministic code validates,
 * serves, ledgers, and runs the agent ONCE more.
 *
 * What must hold: the loop is exactly one round; every refusal (undeclared
 * source, jailed path, cap overflow, missing file) is a visible line in the
 * served section; the final artifact carries no request blocks; the ledger
 * records the retrieval.
 */

const roots: string[] = [];
afterEach(async () => {
  while (roots.length) await rm(roots.pop()!, { recursive: true, force: true });
});

async function makeInstance(extraFiles: Record<string, string> = {}) {
  const root = await makeTree({
    "animamesh.config.json": JSON.stringify({ bundle: "bundle" }, null, 2),
    "bundle/index.md": concept("index", {}, "# Index\n"),
    "bundle/log.md": concept("log", {}, "# Log\n"),
    "bundle/constitution.md": concept("constitution", { immutable: true }, "# Constitution\n"),
    "bundle/agents/hub.md": concept(
      "agent",
      { name: "hub", title: "Hub", level: "L1", model: "test-model", harness: "fake" },
      "Coordinate the mesh.",
    ),
    "bundle/cabinet/legal.md": concept("document-set", {}, "# Legal file\n\nThe clause text: ALPHA-42.\n"),
    ...extraFiles,
  });
  roots.push(root);
  return root;
}

/** A provider that asks for reads on call 1 and reports on call 2. */
function askingProvider(block: string, finalText = "Final report: grounded in ALPHA-42.") {
  let call = 0;
  return new FakeProvider(() => {
    call++;
    return call === 1 ? { text: `I need a file first.\n\n${block}\n` } : { text: finalText };
  });
}

const REQUEST_BLOCK = "```read-request\nbundle: [cabinet/legal.md]\n```";

describe("Google Drive search followed by visual inspection (issue #18)", () => {
  const googleEnv = { GOOGLE_READ_CLIENT_ID: "cid", GOOGLE_READ_CLIENT_SECRET: "secret", GOOGLE_READ_REFRESH_TOKEN: "refresh" };
  const imageData = "iVBORw0KGgo=";
  const block = (yaml: string) => `\`\`\`read-request\n${yaml}\n\`\`\``;
  const driveAgent = () => concept("agent", {
    name: "hub", title: "Hub", level: "L1", model: "test-model", harness: "fake", heartbeat: "daily", "context-sources": ["google-drive"],
  }, "Find the requested file, then inspect its image.");

  it.each(["beat", "direction"])("%s follows actual search and folder results before sending pixels, with no bytes in stored evidence", async (entrypoint) => {
    const root = await makeInstance({ "bundle/agents/hub.md": driveAgent() });
    const calls: { url: string; method: string }[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      calls.push({ url: url.href, method: init?.method ?? "GET" });
      if (url.hostname === "oauth2.googleapis.com") return Response.json({ access_token: "access-test" });
      if (url.pathname.endsWith("/files")) {
        const q = url.searchParams.get("q")!;
        if (q.includes("modifiedTime >")) return Response.json({ files: [] });
        if (q.includes("name contains 'Archive'")) return Response.json({ files: [{ id: "FolderArchive001", name: "Archive", mimeType: "application/vnd.google-apps.folder" }] });
        expect(q).toContain("'FolderArchive001' in parents");
        return Response.json({ files: [{ id: "OldPortrait00001", name: "headshot.png", mimeType: "image/png", modifiedTime: "2000-01-01T00:00:00Z" }] });
      }
      expect(url.pathname).toContain("OldPortrait00001");
      return url.searchParams.get("alt") === "media"
        ? new Response(Buffer.from(imageData, "base64"))
        : Response.json({ id: "OldPortrait00001", name: "headshot.png", mimeType: "image/png", size: "8" });
    };
    const outputs = [
      block("google-drive-search: [{name: Archive, mimeType: application/vnd.google-apps.folder}]"),
      block("google-drive-search: [{folder: FolderArchive001, name: headshot, mimeType: 'image/'}]"),
      block("google-drive-image: [OldPortrait00001]"),
      "The image has a warm background. Printed account 000123456789; SSN 123-45-6789.",
    ];
    let index = 0;
    const provider = new FakeProvider(() => ({ text: outputs[index++]! }), { fileReads: false, webSearch: false, vision: true });
    const providerCtx = { env: googleEnv, fetchImpl };
    const report = entrypoint === "beat"
      ? await runAgent({ instanceRoot: root, agentName: "hub", provider, providerCtx, timeZone: "UTC" })
      : await runDirectionCore({ store: new FsInstanceStore(root), agentName: "hub", provider, providerCtx, timeZone: "UTC",
          message: { channel: "test", sender: "operator", text: "Find the old portrait and describe the background.", receivedAt: new Date().toISOString() } });
    expect(report.ok).toBe(true);
    expect(provider.calls).toHaveLength(4);
    expect(provider.calls[1]!.prompt).toContain("FolderArchive001");
    expect(provider.calls[2]!.prompt).toContain("2000-01-01");
    expect(provider.calls[2]!.images).toBeUndefined();
    expect(provider.calls[3]!.images).toEqual([{ mediaType: "image/png", data: imageData, label: "google-drive: OldPortrait00001 (headshot.png)" }]);
    const artifact = await readFile(report.reportPath, "utf8");
    const ledger = await readFile(path.join(root, "ledger/actions.jsonl"), "utf8");
    expect(artifact).toContain("warm background");
    for (const text of [artifact, ledger]) {
      expect(text).not.toContain(imageData);
      expect(text).not.toContain("access-test");
      expect(text).not.toContain("000123456789");
      expect(text).not.toContain("123-45-6789");
    }
    const reads = ledger.trim().split("\n").map((line) => JSON.parse(line)).filter((e) => e.action === "reads-requested");
    expect(reads).toHaveLength(3);
    expect(reads[2].detail).toMatchObject({ images: 1, imageBytes: 8, round: 3 });
    expect(calls.filter((c) => c.url.includes("/drive/")).every((c) => c.method === "GET")).toBe(true);
  });

  it("refuses virtual Drive sources without the underlying source grant", async () => {
    const root = await makeInstance();
    let networkCalls = 0;
    const provider = askingProvider(block("google-drive-search: [{name: portrait}]\ngoogle-drive-image: [OldPortrait00001]"));
    await runAgent({ instanceRoot: root, agentName: "hub", provider,
      providerCtx: { env: googleEnv, fetchImpl: async () => { networkCalls++; return Response.json({}); } } });
    expect(networkCalls).toBe(0);
    expect(provider.calls[1]!.prompt).toContain("source 'google-drive-search' is not available");
    expect(provider.calls[1]!.prompt).toContain("source 'google-drive-image' is not available");
  });

  it("refuses pixel reads before any image fetch when the provider lacks vision", async () => {
    const root = await makeInstance({ "bundle/agents/hub.md": driveAgent() });
    let mediaCalls = 0;
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com")) return Response.json({ access_token: "test" });
      if (!url.includes("/files?q=")) mediaCalls++;
      return Response.json({ files: [] });
    };
    const provider = askingProvider(block("google-drive-image: [OldPortrait00001]"));
    await runAgent({ instanceRoot: root, agentName: "hub", provider, providerCtx: { env: googleEnv, fetchImpl } });
    expect(mediaCalls).toBe(0);
    expect(provider.calls[1]!.prompt).toContain("pixels were not fetched or inspected");
    expect(provider.calls[1]!.images).toBeUndefined();
  });

  it("caps persistent requests and shares the text budget across all rounds", async () => {
    const root = await makeInstance({ "bundle/agents/hub.md": driveAgent(), "bundle/ops/long.md": concept("fact", {}, "x".repeat(20_000)) });
    const provider = new FakeProvider(() => ({ text: block("bundle: [ops/long.md]") }));
    const report = await runAgent({ instanceRoot: root, agentName: "hub", provider, providerCtx: { env: {} } });
    expect(provider.calls).toHaveLength(MAX_DRIVE_READ_ROUNDS + 1);
    const store = new FsInstanceStore(root);
    const reads = (await store.readLedger()).filter((e) => e.action === "reads-requested");
    expect(reads.reduce((sum, e) => sum + Number((e.detail as { chars?: number })?.chars ?? 0), 0)).toBeLessThanOrEqual(TOTAL_READ_CHARS);
    expect(await readFile(report.reportPath, "utf8")).toContain("bounded read-request budget is exhausted");
  });

  it("shares the eight-request cap across rounds instead of resetting it per continuation", async () => {
    const root = await makeInstance({ "bundle/agents/hub.md": driveAgent() });
    const provider = new FakeProvider(() => ({ text: block("bundle: [cabinet/legal.md, cabinet/legal.md, cabinet/legal.md, cabinet/legal.md]") }));
    await runAgent({ instanceRoot: root, agentName: "hub", provider, providerCtx: { env: {} } });
    expect(provider.calls).toHaveLength(3);
    const reads = (await new FsInstanceStore(root).readLedger()).filter((e) => e.action === "reads-requested");
    expect(reads).toHaveLength(2);
    expect(reads.reduce((sum, e) => sum + Number((e.detail as { served?: number }).served ?? 0), 0)).toBe(8);
  });

  it("shares the two-image cap across continuations, refusing a third image before fetching it", async () => {
    const root = await makeInstance({ "bundle/agents/hub.md": driveAgent() });
    const ids = ["ImageCandidate1", "ImageCandidate2", "ImageCandidate3"];
    const fetched: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "oauth2.googleapis.com") return Response.json({ access_token: "test" });
      if (url.pathname.endsWith("/files")) return Response.json({ files: [] });
      fetched.push(url.pathname);
      return url.searchParams.get("alt") === "media" ? new Response(Buffer.from(imageData, "base64"))
        : Response.json({ mimeType: "image/png", size: "8" });
    };
    let turn = 0;
    const provider = new FakeProvider(() => ({ text: turn < 3 ? block(`google-drive-image: [${ids[turn++]}]`) : "Inspected two images; third unavailable." }),
      { fileReads: false, webSearch: false, vision: true });
    const report = await runAgent({ instanceRoot: root, agentName: "hub", provider, providerCtx: { env: googleEnv, fetchImpl } });
    expect(report.ok).toBe(true);
    expect(fetched.some((url) => url.includes(ids[2]!))).toBe(false);
    expect(provider.calls[3]!.images).toHaveLength(2);
    expect(provider.calls[3]!.prompt).toContain("2-image run budget is spent");
  });
});

describe("parse + strip", () => {
  it("parses multi-source blocks into source/path pairs", () => {
    const text = 'x\n```read-request\nonedrive: [Legal/a.pdf, "Finance/b.csv"]\nbundle: [cabinet/c.md]\n```\ny';
    expect(parseReadRequests(text)).toEqual([
      { source: "onedrive", path: "Legal/a.pdf" },
      { source: "onedrive", path: "Finance/b.csv" },
      { source: "bundle", path: "cabinet/c.md" },
    ]);
  });

  it("marks an unparseable block instead of dropping it", () => {
    const requests = parseReadRequests("```read-request\n: [broken\n```");
    expect(requests).toHaveLength(1);
    expect(requests[0]!.source).toBe("(malformed)");
  });

  // Issue #22: the block is YAML and a file name is not. Nothing an agent
  // wrote as a path may be split for good, converted, or dropped in silence.
  it("keeps the pieces of an unquoted name with a comma, and the name they spell together", () => {
    const requests = parseReadRequests(
      "```read-request\nonedrive: [Acme, Inc. - Incorporation - Certificate (123v1).pdf, Other/file.pdf]\n```",
    );
    expect(requests.map((r) => r.path)).toEqual(["Acme", "Inc. - Incorporation - Certificate (123v1).pdf", "Other/file.pdf"]);
    expect(requests[0]!.joins).toEqual([
      { path: "Acme, Inc. - Incorporation - Certificate (123v1).pdf", skip: 1 },
      { path: "Acme, Inc. - Incorporation - Certificate (123v1).pdf, Other/file.pdf", skip: 2 },
    ]);
    expect(requests[2]!.joins).toBeUndefined();
  });

  it("a quoted name is one request, in a list or on a line of its own", () => {
    for (const block of [
      '```read-request\nonedrive: ["Acme, Inc. - Certificate.pdf"]\n```',
      "```read-request\nonedrive:\n  - Acme, Inc. - Certificate.pdf\n```",
      "```read-request\nonedrive: Acme, Inc. - Certificate.pdf\n```",
    ]) {
      expect(parseReadRequests(block)).toEqual([{ source: "onedrive", path: "Acme, Inc. - Certificate.pdf" }]);
    }
  });

  it("an all-digit id stays the text that was written, not a number that is dropped", () => {
    const requests = parseReadRequests("```read-request\ngmail: [1934567890123456, 0012345678, 19b7c2d3e4f5a6b7]\n```");
    expect(requests.map((r) => r.path)).toEqual(["1934567890123456", "0012345678", "19b7c2d3e4f5a6b7"]);
  });

  it("a name with a colon in it is one path; a nested structure is refused by name, never skipped", () => {
    expect(parseReadRequests("```read-request\nbundle:\n  - Legal/Smith: 2015 contract.md\n```")).toEqual([
      { source: "bundle", path: "Legal/Smith: 2015 contract.md" },
    ]);
    expect(parseReadRequests("```read-request\nbundle: [Legal/Smith: 2015 contract.md]\n```").map((r) => r.path)).toEqual([
      "Legal/Smith: 2015 contract.md",
    ]);
    const nested = parseReadRequests("```read-request\nbundle:\n  - {path: a.md, mode: full}\n  - cabinet/legal.md\n```");
    expect(nested[0]).toMatchObject({ source: "(malformed)" });
    expect(nested[0]!.path).toContain("under 'bundle': each item is one path");
    expect(nested[1]).toEqual({ source: "bundle", path: "cabinet/legal.md" });
  });

  it("a path that starts with * is a path, and no block makes the parser throw", () => {
    // YAML reads a leading * as an alias; resolving one that names nothing throws.
    expect(parseReadRequests("```read-request\nbundle: [*.md]\n```")).toEqual([{ source: "bundle", path: "*.md" }]);
    expect(parseReadRequests("```read-request\nonedrive: [*Agreement*.pdf, Legal/a.pdf]\n```").map((r) => r.path)).toEqual(["*Agreement*.pdf", "Legal/a.pdf"]);
    expect(parseReadRequests("```read-request\nbundle: *x\n```")).toEqual([{ source: "bundle", path: "*x" }]);
    const search = parseReadRequests("```read-request\ngoogle-drive-search: [*x]\nbundle: [cabinet/legal.md]\n```");
    expect(search[0]).toMatchObject({ source: "(malformed)" });
    expect(search[0]!.path).toMatch(/under 'google-drive-search': .*alias/i);
    expect(search[1]).toEqual({ source: "bundle", path: "cabinet/legal.md" });
    for (const block of ["&a [*a]", "bundle: &a [*a, *a]", "? *x\n: [a.md]", "bundle: !!binary x", "%YAML 9.9\n---\nbundle: [a.md]", "\u0000"]) {
      expect(() => parseReadRequests("```read-request\n" + block + "\n```"), block).not.toThrow();
    }
  });

  it("a name that starts with ! or & is the name that was written, not a YAML mark on the next word", () => {
    const paths = (y: string) => parseReadRequests("```read-request\n" + y + "\n```").map((r) => `${r.source}: ${r.path}`);
    expect(paths("bundle: [!important.md]")).toEqual(["bundle: !important.md"]);
    expect(paths("bundle: [!Final report.md, a.md]")).toEqual(["bundle: !Final report.md", "bundle: a.md"]);
    expect(paths("bundle: [&Co report.md]")).toEqual(["bundle: &Co report.md"]);
  });

  it("a name that starts with * and has a comma in it is still put back together", () => {
    const requests = parseReadRequests("```read-request\nonedrive: [*Notes, 2026.md]\n```");
    expect(requests.map((r) => r.path)).toEqual(["*Notes", "2026.md"]);
    expect(requests[0]!.joins).toEqual([{ path: "*Notes, 2026.md", skip: 1 }]);
  });

  it("one source that cannot be read keeps what the others asked for", () => {
    const requests = parseReadRequests("```read-request\nbundle: [cabinet/legal.md]\ngoogle-drive-search: &a [*a]\nreports: [x.md]\n```");
    expect(requests.map((r) => r.source)).toEqual(["bundle", "(malformed)", "reports"]);
  });

  it("blank lines after the opener are part of the block, and an opener with no closer is read once", () => {
    expect(parseReadRequests("```read-request  \n\n\nbundle: [cabinet/legal.md]\n```")).toEqual([{ source: "bundle", path: "cabinet/legal.md" }]);
    expect(parseReadRequests("```read-request\r\nbundle: [cabinet/legal.md]\r\n```")).toEqual([{ source: "bundle", path: "cabinet/legal.md" }]);
    const open = "```read-request" + "\n".repeat(200_000) + "x".repeat(200_000);
    const started = performance.now();
    expect(parseReadRequests(open)).toEqual([]);
    expect(stripReadRequests(open).length).toBeGreaterThan(0);
    expect(performance.now() - started).toBeLessThan(1_000);
  });

  it("the prompt shows quoted paths and says why", () => {
    const lines = readRequestCapabilityLines({ sources: ["onedrive"] } as unknown as AgentConcept).join("\n");
    expect(lines).toContain('onedrive: ["Folder/File.pdf"]');
    expect(lines).toMatch(/double quotes[\s\S]*a comma, a colon or a # in a name\n\s+breaks an unquoted list/);
  });

  it("strips request blocks and collapses the gap", () => {
    const stripped = stripReadRequests(`before\n\n${REQUEST_BLOCK}\n\nafter`);
    expect(stripped).not.toContain("read-request");
    expect(stripped).toBe("before\n\nafter");
  });
});

describe("the read budget is shared, not served first come, first served (issue #28)", () => {
  it("gives short texts all they need and divides the rest evenly among the long", () => {
    expect(shareChars([12_000, 12_000, 6_000, 9_000], 32_000)).toEqual([8_667, 8_667, 6_000, 8_666]);
    expect(shareChars([12_000, 100, 200], 32_000)).toEqual([12_000, 100, 200]);
    expect(shareChars([32_000, 32_000], 32_000)).toEqual([16_000, 16_000]);
    expect(shareChars([5, 5, 5], 7).reduce((a, b) => a + b)).toBeLessThanOrEqual(7);
    expect(shareChars([], 10)).toEqual([]);
    expect(shareChars([3], 0)).toEqual([0]);
  });

  it("long files ahead of it neither cut a short one nor have the last one refused, and one alone still gets its whole cap", async () => {
    const files = Object.fromEntries(["one", "two", "three"].map((n) => [`bundle/ops/${n}.md`, concept("fact", {}, `${n} `.repeat(5_000))]));
    const root = await makeInstance({ ...files, "bundle/ops/short.md": concept("fact", {}, "The gate code moved to the south desk.") });
    const ask = async (paths: string) => {
      const provider = askingProvider(`\`\`\`read-request
bundle: [${paths}]
\`\`\``);
      await runAgent({ instanceRoot: root, agentName: "hub", provider });
      return provider.calls[1]!.prompt.split("## Requested reads (served at your request)")[1]!;
    };
    const all = await ask("ops/one.md, ops/two.md, ops/three.md, ops/short.md");
    expect(all).not.toMatch(/refused|read failed/);
    expect(all).toContain("The gate code moved to the south desk.");
    const long = all.split("\n#### ").slice(1, 4);
    expect(long.every((s) => s.includes("truncated to its share of the 32000-char read budget"))).toBe(true);
    const sizes = long.map((s) => s.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThan(50);
    expect(sizes.reduce((a, b) => a + b)).toBeGreaterThan(31_000); // what the short one leaves is used
    // The ledger holds what was served, all of the budget and no more.
    const entry = (await new FsInstanceStore(root).readLedger()).filter((e) => e.action === "reads-requested")[0]!;
    expect(entry.detail).toMatchObject({ requested: 4, served: 4, refused: 0 });
    const chars = (entry.detail as { chars: number }).chars;
    expect(chars).toBeGreaterThan(31_990);
    expect(chars).toBeLessThanOrEqual(TOTAL_READ_CHARS);
    const alone = await ask("ops/one.md");
    expect(alone).toContain("…(truncated)");
    expect(alone).not.toContain("share of the");
    expect(alone.length).toBeGreaterThan(PER_FILE_CHARS);
  });
});

describe("the end of the read budget", () => {
  const serve = async (remainingChars: number, paths: string[]) => {
    const root = await makeInstance(Object.fromEntries(["a", "b", "c"].map((n) => [`bundle/ops/${n}.md`, concept("fact", {}, `Rate ${n}: 1,400 a day. `.repeat(200))])));
    const { config } = await loadInstance(root);
    return serveReadRequests({
      requests: paths.map((p) => ({ source: "bundle", path: p })),
      agent: { name: "hub", sources: [] } as unknown as AgentConcept,
      store: new FsInstanceStore(root),
      config,
      sourceCtx: { env: {} },
      remainingChars,
      remainingRounds: 2,
    });
  };

  it("a cut that would leave next to nothing is a refusal, by name, and the others divide what it had", async () => {
    // 1,000 characters for three: 333 each says nothing, so the last one goes and two get 500.
    const r = await serve(1_000, ["ops/a.md", "ops/b.md", "ops/c.md"]);
    expect(r).toMatchObject({ served: 2, refused: 1, requested: 3 });
    expect(r.chars).toBeLessThanOrEqual(1_000);
    expect(r.section).toContain("#### bundle: ops/c.md\n\n_(refused: the 32000-char read budget is spent)_");
    expect(r.section.match(/truncated to its share/g)).toHaveLength(2);
    expect(r.section.indexOf("ops/a.md")).toBeLessThan(r.section.indexOf("ops/b.md"));
    // With too little for one, nothing is served, and nothing is passed off as read.
    expect(await serve(120, ["ops/a.md", "ops/b.md"])).toMatchObject({ served: 0, refused: 2, chars: 0 });
    // A short text that fits is served whole, however little is left.
    const small = await serve(450, ["cabinet/legal.md", "ops/a.md"]);
    expect(small).toMatchObject({ served: 1, refused: 1 });
    expect(small.section).toContain("ALPHA-42");
  });
});

describe("the retrieval loop — beat runs", () => {
  it("does not write a successful report or apply requests from an unfinished long job", async () => {
    const root = await makeInstance();
    const provider = createAnthropicApiProvider({
      env: { CLAUDE_CODE_OAUTH_TOKEN: "test-oauth-not-real" },
      fetchImpl: async () => Response.json({ content: [{ type: "text", text: "Incomplete report\n```draft-request\npath: unfinished.md\n---\npartial\n```" }], stop_reason: "max_tokens" }),
    });
    await expect(runAgent({ instanceRoot: root, agentName: "hub", provider })).rejects.toThrow("output still incomplete");
    const store = new FsInstanceStore(root);
    expect(await store.listReports()).toEqual([]);
    expect(await store.readOptional("drafts/unfinished.md")).toBeNull();
    expect((await store.readLedger()).some((entry) => entry.action === "run-completed")).toBe(false);
  });

  it("retrieves the full report beyond the ambient preview and ordinary per-file read cap", async () => {
    const full = "# Long report\n" + "context ".repeat(2500) + "\nCRITICAL-TAIL-EVIDENCE";
    const name = "2026-08-03-spoke-long.md";
    const root = await makeInstance({ [`reports/${name}`]: full });
    const provider = askingProvider(`\`\`\`read-request\nreports: [${name}]\n\`\`\``);
    await runAgent({ instanceRoot: root, agentName: "hub", provider });
    expect(provider.calls[0]!.prompt).toContain("preview truncated");
    expect(provider.calls[0]!.prompt).not.toContain("CRITICAL-TAIL-EVIDENCE");
    expect(provider.calls[1]!.prompt).toContain(full);
    expect(provider.calls).toHaveLength(2);
  });

  it("report requests cannot escape the jail or read arbitrary instance files", async () => {
    const root = await makeInstance({ "local-only/private.md": "PRIVATE-CONTENT" });
    const provider = askingProvider("```read-request\nreports: [../local-only/private.md, local-only/private.md, missing.md]\n```");
    await runAgent({ instanceRoot: root, agentName: "hub", provider });
    const served = provider.calls[1]!.prompt;
    expect(served).not.toContain("PRIVATE-CONTENT");
    expect(served).toContain("path escapes the jail");
    expect(served).toContain("not found in the report listing");
  });

  it("serves a requested bundle file and runs exactly one continuation", async () => {
    const root = await makeInstance();
    const provider = askingProvider(REQUEST_BLOCK);
    const report = await runAgent({ instanceRoot: root, agentName: "hub", provider, runId: "run-reads-1" });

    expect(provider.calls).toHaveLength(2);
    // Call 1 was told about the capability; call 2 got the served file.
    expect(provider.calls[0]!.prompt).toContain("On-demand reads (one round)");
    expect(provider.calls[0]!.prompt).toContain("omitted role reads remain requestable");
    expect(provider.calls[0]!.prompt).toContain("Configured engine pin:");
    // v3.2.1: the build that ran sits beside the pin, so an agent can tell them apart
    expect(provider.calls[0]!.prompt).toContain(`Running engine: anima-mesh v${ENGINE_VERSION}. Configured engine pin:`);
    expect(provider.calls[1]!.prompt).toContain("## Requested reads (served at your request)");
    expect(provider.calls[1]!.prompt).toContain("ALPHA-42");
    expect(provider.calls[1]!.prompt).toContain("produce your complete final output now");

    // The artifact is the continuation's report, block-free.
    const artifact = await readFile(report.reportPath, "utf8");
    expect(artifact).toContain("Final report: grounded in ALPHA-42.");
    expect(artifact).not.toContain("read-request");

    // The retrieval is ledgered.
    const lines = (await readFile(path.join(root, "ledger/actions.jsonl"), "utf8")).trim().split("\n");
    const entry = lines.map((l) => JSON.parse(l)).find((e) => e.action === "reads-requested");
    expect(entry?.detail).toMatchObject({ requested: 1, served: 1, refused: 0 });
    expect(report.ok).toBe(true);
  });

  it("refuses out loud: undeclared source, jailed paths, missing files; extras dropped by name", async () => {
    const root = await makeInstance();
    const block = [
      "```read-request",
      "onedrive: [Finance/x.csv]",
      "bundle: [../secrets.md, /etc/passwd, cabinet/missing.md, cabinet/fifth.md]",
      "```",
    ].join("\n");
    const provider = askingProvider(block, "Final report: nothing served.");
    await runAgent({ instanceRoot: root, agentName: "hub", provider, runId: "run-reads-2" });

    expect(provider.calls).toHaveLength(2);
    const served = provider.calls[1]!.prompt;
    expect(served).toContain("source 'onedrive' is not available to this agent");
    expect(served).toContain("path escapes the jail");
    expect(served).toContain("not found in the bundle");
    // 5 requests, cap 4: the fifth is dropped BY NAME, never silently.
    expect(served).toContain("1 more request(s) dropped");
    expect(served).toContain("cabinet/fifth.md");

    const lines = (await readFile(path.join(root, "ledger/actions.jsonl"), "utf8")).trim().split("\n");
    const entry = lines.map((l) => JSON.parse(l)).find((e) => e.action === "reads-requested");
    expect(entry?.detail).toMatchObject({ requested: 5, served: 0, refused: 4 });
  });

  // Issue #22: the pieces of a split name name nothing, the read was
  // refused, and with one round the check that needed the file never ran.
  it("serves a name that an unquoted list split at its comma, as one request", async () => {
    const root = await makeInstance({
      "bundle/cabinet/Acme, Inc. - Certificate.md": "# Certificate\n\nSeal number: BETA-7.\n",
      "bundle/cabinet/b.md": "# B\n",
      "bundle/cabinet/c.md": "# C\n",
    });
    // Five list items, four files: the split name must not cost a second slot.
    const block = "```read-request\nbundle: [cabinet/Acme, Inc. - Certificate.md, cabinet/legal.md, cabinet/b.md, cabinet/c.md]\n```";
    const provider = askingProvider(block, "Final report: BETA-7 and ALPHA-42.");
    await runAgent({ instanceRoot: root, agentName: "hub", provider, runId: "run-reads-comma" });

    const served = provider.calls[1]!.prompt;
    expect(served).toContain("#### bundle: cabinet/Acme, Inc. - Certificate.md");
    expect(served).toContain("Seal number: BETA-7.");
    expect(served).toContain("its name has a comma in it, which splits an unquoted list. Put such a path in double quotes.");
    expect(served).toContain("ALPHA-42");
    expect(served).toContain("#### bundle: cabinet/c.md");
    expect(served).not.toContain("more request(s) dropped");
    expect(served).not.toContain("read failed");

    const lines = (await readFile(path.join(root, "ledger/actions.jsonl"), "utf8")).trim().split("\n");
    const entry = lines.map((l) => JSON.parse(l)).find((e) => e.action === "reads-requested");
    expect(entry?.detail).toMatchObject({ requested: 4, served: 4, refused: 0 });
  });

  it("a run whose request starts with * finishes, with the refusal in what it is served", async () => {
    const root = await makeInstance();
    const provider = askingProvider("```read-request\nbundle: [*.md, cabinet/legal.md]\n```", "Final report: grounded in ALPHA-42.");
    const report = await runAgent({ instanceRoot: root, agentName: "hub", provider, runId: "run-reads-star" });
    expect(report.ok).toBe(true);
    const served = provider.calls[1]!.prompt;
    expect(served).toMatch(/#### bundle: \*\.md\n\n_\(read failed: not found in the bundle\)_/);
    expect(served).toContain("ALPHA-42");
  });

  it("pieces that spell no file together are refused each by name, with how to write a comma", async () => {
    const root = await makeInstance();
    const provider = askingProvider("```read-request\nbundle: [cabinet/nope, still nope.md, ../up.md]\n```", "Final report: nothing served.");
    await runAgent({ instanceRoot: root, agentName: "hub", provider, runId: "run-reads-comma-2" });
    const served = provider.calls[1]!.prompt;
    expect(served).toMatch(/#### bundle: cabinet\/nope\n\n_\(read failed: not found in the bundle\)_ If this is part of one name with a comma in it, put the whole path in double quotes\./);
    expect(served).toContain("#### bundle: still nope.md");
    // a longer reading never carries a piece past the jail
    expect(served).toMatch(/#### bundle: \.\.\/up\.md\n\n_\(refused: path escapes the jail/);
  });

  it("one round only: a request in the continuation is stripped, never served", async () => {
    const root = await makeInstance();
    // Greedy agent: asks for a read on EVERY call.
    const provider = new FakeProvider(() => ({ text: `Still curious.\n\n${REQUEST_BLOCK}\n` }));
    const report = await runAgent({ instanceRoot: root, agentName: "hub", provider, runId: "run-reads-3" });

    expect(provider.calls).toHaveLength(2); // never a third call
    const artifact = await readFile(report.reportPath, "utf8");
    expect(artifact).not.toContain("read-request");
    expect(artifact).toContain("Still curious.");
  });

  it("no request, no continuation — the loop costs nothing when unused", async () => {
    const root = await makeInstance();
    const provider = new FakeProvider(() => ({ text: "Plain report." }));
    await runAgent({ instanceRoot: root, agentName: "hub", provider, runId: "run-reads-4" });
    expect(provider.calls).toHaveLength(1);
  });
});

describe("the retrieval loop — direction runs", () => {
  const MESSAGE: DirectionMessage = {
    channel: "discord",
    sender: "principal-1",
    text: "what does our legal file actually say?",
    receivedAt: "2026-08-03T16:00:00.000Z",
    messageId: "m-1",
  };

  it("serves reads mid-direction and replies from the continuation, block-free", async () => {
    const root = await makeInstance({
      "bundle/agents/hub.md": concept(
        "agent",
        { name: "hub", title: "Hub", level: "L1", model: "test-model", harness: "fake", heartbeat: "daily" },
        "Coordinate the mesh; answer the principal.",
      ),
    });
    const provider = askingProvider(REQUEST_BLOCK, "It says ALPHA-42 — read this run at your ask.");
    const report = await runDirectionCore({
      store: new FsInstanceStore(root),
      message: MESSAGE,
      agentName: "hub",
      provider,
      now: new Date("2026-08-03T16:00:00Z"),
    });

    expect(provider.calls).toHaveLength(2);
    expect(provider.calls[1]!.prompt).toContain("ALPHA-42");
    expect(report.reply).toBe("It says ALPHA-42 — read this run at your ask.");
    expect(report.reply).not.toContain("read-request");
    expect(report.ok).toBe(true);
  });
});

describe("cabinet reads (issue #22)", () => {
  const ENV = { MSGRAPH_CLIENT_ID: "client-1", MSGRAPH_REFRESH_TOKEN: "rt-1", MSGRAPH_CABINET_PATH: "Cabinet" };
  const NAME = "Acme, Inc. - Incorporation - Certificate (123v1).txt";

  function graph() {
    const calls: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("login.microsoftonline.com")) return Response.json({ access_token: "at-1" });
      if (url.includes("/me/drive/root:/Cabinet?")) return Response.json({ id: "root-1", name: "Cabinet", folder: {}, parentReference: { driveId: "d-me" } });
      if (url.includes("/items/root-1/children")) {
        return Response.json({ value: [{ id: "f-legal", name: "Legal", folder: { childCount: 2 } }] });
      }
      if (url.includes("/items/f-legal/children")) {
        return Response.json({
          value: [
            { id: "cert-1", name: NAME, file: {}, size: 64 },
            { id: "memo-1", name: "memo.txt", file: {}, size: 32 },
          ],
        });
      }
      if (url.includes("/items/cert-1/content")) return new Response("Certificate text: GAMMA-9.");
      if (url.includes("/items/memo-1/content")) return new Response("Memo text: DELTA-3.");
      return new Response("not found", { status: 404 });
    };
    return { fetchImpl, calls };
  }

  it("reads a file whose name has a comma, written unquoted, and lists the cabinet once for the round", async () => {
    const root = await makeInstance();
    const store = new FsInstanceStore(root);
    const config = loadInstance(root).config;
    const mock = graph();
    const agent = { name: "hub", sources: ["onedrive"] } as unknown as AgentConcept;
    const requests = parseReadRequests(`\`\`\`read-request\nonedrive: [Legal/${NAME}, Legal/memo.txt]\n\`\`\``);
    const out = await serveReadRequests({ requests, agent, store, config, sourceCtx: { env: ENV, fetchImpl: mock.fetchImpl } });

    expect(out.section).toContain(`#### onedrive: Legal/${NAME}`);
    expect(out.section).toContain("Certificate text: GAMMA-9.");
    expect(out.section).toContain("Memo text: DELTA-3.");
    expect(out).toMatchObject({ requested: 2, served: 2, refused: 0, taken: 2 });
    // one walk of the cabinet, however many paths and longer readings were tried
    expect(mock.calls.filter((u) => u.includes("/items/root-1/children"))).toHaveLength(1);
  });

  it("a listing that fails once does not refuse the reads after it", async () => {
    const root = await makeInstance();
    const mock = graph();
    let failed = false;
    const flaky: typeof fetch = async (input, init) => {
      if (!failed && String(input).includes("/items/root-1/children")) {
        failed = true;
        return new Response("busy", { status: 503 });
      }
      return mock.fetchImpl(input, init);
    };
    const agent = { name: "hub", sources: ["onedrive"] } as unknown as AgentConcept;
    const requests = parseReadRequests('```read-request\nonedrive: ["Legal/memo.txt", "Legal/memo.txt"]\n```');
    const out = await serveReadRequests({ requests, agent, store: new FsInstanceStore(root), config: loadInstance(root).config, sourceCtx: { env: ENV, fetchImpl: flaky } });
    expect(out).toMatchObject({ served: 1, refused: 1 });
    expect(out.section).toContain("Memo text: DELTA-3.");
  });

  it("says another round remains when a name put back together left a request unused", async () => {
    const root = await makeInstance();
    const mock = graph();
    const agent = { name: "hub", sources: ["onedrive"] } as unknown as AgentConcept;
    const requests = parseReadRequests(`\`\`\`read-request\nonedrive: [Legal/${NAME}]\n\`\`\``);
    expect(requests).toHaveLength(2);
    const base = { requests, agent, store: new FsInstanceStore(root), config: loadInstance(root).config, sourceCtx: { env: ENV, fetchImpl: mock.fetchImpl } };
    const left = await serveReadRequests({ ...base, remainingRequests: 2, remainingRounds: 2 });
    expect(left.taken).toBe(1);
    expect(left.section).toContain("at most 2 retrieval round(s) remain");
    const spent = await serveReadRequests({ ...base, remainingRequests: 1, remainingRounds: 2 });
    expect(spent.section).toContain("No further read-requests will be served this run");
    // and none is promised when the text budget is what ran out
    const noRoom = await serveReadRequests({ ...base, remainingRequests: 8, remainingRounds: 3, remainingChars: 0 });
    expect(noRoom).toMatchObject({ served: 0, refused: 2 });
    expect(noRoom.section).toContain("read budget is spent");
    expect(noRoom.section).toContain("No further read-requests will be served this run");
  });
});
