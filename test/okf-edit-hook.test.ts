import { describe, it, expect, afterEach } from "vitest";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import * as path from "node:path";
import {
  EDIT_HOOK_MATCHER,
  EDIT_HOOK_TIMEOUT_S,
  editHookCommand,
  editHookCommands,
  findInstanceRoot,
  hookCommandLine,
  isEditHookCommand,
  runEditHook,
  withEditHook,
  withoutEditHook,
} from "../src/okf/edit-hook.js";
import { main } from "../src/cli.js";
import { makeTree, cleanup, concept, minimalAnimaMeshFiles } from "./helpers.js";

const ENGINE = path.resolve(__dirname, "..");
const posix = process.platform !== "win32";

const roots: string[] = [];
async function brain(extra: Record<string, string> = {}): Promise<string> {
  const files: Record<string, string> = { "animamesh.config.json": "{}\n", "README.md": "# A brain\n" };
  for (const [rel, content] of Object.entries(minimalAnimaMeshFiles())) files[`bundle/${rel}`] = content;
  files["bundle/facts/good.md"] = concept("fact", { title: "Good", description: "A clean concept." }, "# Good\n");
  for (const [rel, content] of Object.entries(extra)) files[rel] = content;
  const root = await makeTree(files);
  roots.push(root);
  return root;
}
afterEach(async () => {
  while (roots.length) await cleanup(roots.pop()!);
});

const event = (filePath: string, cwd?: string) =>
  JSON.stringify({ hook_event_name: "PostToolUse", tool_name: "Edit", ...(cwd ? { cwd } : {}), tool_input: { file_path: filePath } });

async function run(stdin: string) {
  const err: string[] = [];
  const code = await runEditHook(stdin, { error: (s) => err.push(s) }, { engineVersion: "9.9.9", docsPath: "/engine/docs/okf-v0.3.md" });
  return { code, err: err.join("\n") };
}

const UNTYPED = "---\ntitle: No type\n---\n\n# No type\n";

describe("the OKF edit check (runEditHook)", () => {
  // 02, R3: a brain whose hook runs this working tree hears no v3.2 rule
  // until it opts in. Every package that lands a v3.2 rule adds a file here
  // that trips it; the unmarked brain must stay exactly as v3.1.0 left it.
  const V32_TRIPS: Record<string, string> = {
    "bundle/facts/undated.md": concept("fact", { title: "Undated" }, "# Undated\n"), // animamesh/undated-truth
    "bundle/facts/dated.md": concept("fact", { title: "Dated", date: "2026-10-01" }, "# Dated\n"),
    "bundle/facts/history.md": // animamesh/history
      "---\ntype: fact\ntitle: History\ndate: 2026-12-01\nx-animamesh-history:\n  - { as_of: 2026-12-05, was: later than the date }\n---\n\n# History\n",
    "bundle/work/edges.md": // animamesh/edge-date, animamesh/edge-as-of
      "---\ntype: proposal\ntitle: Edges\nsources:\n  - { id: d, resource: ../facts/dated.md, x-animamesh-role: evidence }\n  - { id: x, resource: https://example.org/x, x-animamesh-role: evidence, x-animamesh-read-at: last week }\n---\n\n# Edges\n",
    "bundle/notes/successors.md": // animamesh/successors (v3.2 WP2)
      "---\ntype: reference\ntitle: Successors\nmemory-layer: working\nx-animamesh-superseded-by: [a.md]\nx-animamesh-retired-reason: 7\n---\n\n# Successors\n",
    // v3.2 WP4: claims and multiplayer. The config declares outward types and members.
    "animamesh.config.json": JSON.stringify({ okf: { outwardTypes: ["proposal"] }, identity: { principal: { name: "Ada Moss" }, members: [{ id: "ada", name: "Ada Moss", role: "owner" }] } }),
    "bundle/claims/no-ids.md": "---\ntype: claims\ntitle: No ids\n---\n\n# No ids\n\nThe rate is 150.[^r]\n", // animamesh/footnote-no-sources
    // numeric ids only, and a footnote that matches none: v3.1.0's okf/footnote-source read string ids only, so it said nothing
    "bundle/claims/numeric.md": "---\ntype: claims\ntitle: Numeric\nsources: [{ id: 1, resource: https://example.org/a, x-animamesh-role: evidence }]\n---\n\n# Numeric\n\nThe rate is 150.[^2]\n",
    "bundle/claims/uncited.md": // animamesh/uncited-source
      "---\ntype: claims\ntitle: Uncited\nsources:\n  - { id: d, resource: ../facts/dated.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01 }\n  - { id: x, resource: https://example.org/x, x-animamesh-role: evidence }\n---\n\n# Uncited\n\nIt is dated.[^d]\n",
    "bundle/claims/split.md": // animamesh/split-candidate
      "---\ntype: claims\ntitle: Split\nsources:\n  - { id: d, resource: ../facts/dated.md, x-animamesh-role: evidence, x-animamesh-as-of: 2026-10-01 }\n  - { id: x, resource: https://example.org/x, x-animamesh-role: evidence }\n---\n\n# Split\n\nOne.[^d] Two.[^d] Three.[^x] Four.[^x]\n",
    "bundle/out/bare.md": concept("proposal", { title: "Bare" }, "# Bare\n\nWe start Monday.\n"), // animamesh/unsourced-output
    "bundle/claims/intent.md": // animamesh/intent-only-claim
      '---\ntype: claims\ntitle: Intent\nsources:\n  - { id: ask, resource: "the ask, 2026-12-01", x-animamesh-role: intent }\n---\n\n# Intent\n\nWe cut the price.[^ask]\n',
    "bundle/facts/stranger.md": // animamesh/actor-member
      '---\ntype: fact\ntitle: Stranger\ndate: 2026-10-01\ngenerated: { by: human:mallory, at: "2026-10-01T10:00:00Z" }\n---\n\n# Stranger\n',
  };
  const TRIPPED = [
    "bundle/facts/undated.md",
    "bundle/facts/history.md",
    "bundle/work/edges.md",
    "bundle/notes/successors.md",
    "bundle/claims/no-ids.md",
    "bundle/claims/uncited.md",
    "bundle/claims/split.md",
    "bundle/out/bare.md",
    "bundle/claims/intent.md",
    "bundle/facts/stranger.md",
    "bundle/claims/numeric.md",
  ];

  it("keeps an unmarked brain's hook output unchanged from v3.1.0, whatever v3.2 rules its files trip", async () => {
    const root = await brain(V32_TRIPS);
    for (const rel of TRIPPED) expect(await run(event(path.join(root, rel)))).toEqual({ code: 0, err: "" });
  });

  it("tells the file that cites an undated note as evidence, not only the note (marked brains)", async () => {
    const files = {
      "bundle/notes/transcript.md": concept("reference", { title: "Call transcript", "memory-layer": "working" }, "# Transcript\n"),
      "bundle/work/page.md": "---\ntype: reference\ntitle: Page\nmemory-layer: semantic\ndate: 2026-12-01\nsources:\n  - { id: t, resource: ../notes/transcript.md, x-animamesh-role: evidence }\n---\n\n# Page\n",
    };
    const unmarked = await brain(files);
    expect(await run(event(path.join(unmarked, "bundle/work/page.md")))).toEqual({ code: 0, err: "" });
    const marked = await brain({ ...files, "bundle/index.md": '---\nokf_version: "0.3"\nx-animamesh-okf-profile: "3.2"\n---\n\n# Index\n' });
    const { code, err } = await run(event(path.join(marked, "bundle/work/page.md")));
    expect(code).toBe(2);
    expect(err).toContain("[error] animamesh/undated-truth: notes/transcript.md, which this file cites as evidence, has no as-of");
  });

  it("reports the v3.2 rules once the brain carries the 3.2 marker", async () => {
    const root = await brain({
      ...V32_TRIPS,
      "bundle/index.md": '---\nokf_version: "0.3"\nx-animamesh-okf-profile: "3.2"\n---\n\n# Index\n',
    });
    const undated = await run(event(path.join(root, "bundle/facts/undated.md")));
    expect(undated.code).toBe(2);
    expect(undated.err).toContain("[error] animamesh/undated-truth");
    expect((await run(event(path.join(root, "bundle/facts/history.md")))).err).toContain("[warning] animamesh/history");
    const edges = (await run(event(path.join(root, "bundle/work/edges.md")))).err;
    expect(edges).toContain("[warning] animamesh/edge-as-of");
    expect(edges).toContain("[warning] animamesh/edge-date");
    expect((await run(event(path.join(root, "bundle/notes/successors.md")))).err).toContain("[warning] animamesh/successors");
    const trips: Array<[string, string]> = [
      ["bundle/claims/no-ids.md", "animamesh/footnote-no-sources"],
      ["bundle/claims/uncited.md", "animamesh/uncited-source"],
      ["bundle/claims/split.md", "animamesh/split-candidate"],
      ["bundle/out/bare.md", "animamesh/unsourced-output"],
      ["bundle/claims/intent.md", "animamesh/intent-only-claim"],
      ["bundle/facts/stranger.md", "animamesh/actor-member"],
    ];
    for (const [rel, rule] of trips) expect((await run(event(path.join(root, rel)))).err).toContain(`[warning] ${rule}`);
  });

  it("says nothing about a clean concept", async () => {
    const root = await brain();
    expect(await run(event(path.join(root, "bundle/facts/good.md")))).toEqual({ code: 0, err: "" });
  });

  it("reports the edited concept's problems, errors first, and exits 2", async () => {
    const root = await brain({ "bundle/facts/bad.md": UNTYPED });
    const { code, err } = await run(event(path.join(root, "bundle/facts/bad.md")));
    expect(code).toBe(2);
    expect(err).toContain("OKF check (anima-mesh v9.9.9): facts/bad.md has 1 error and 1 warning:");
    expect(err.indexOf("[error] animamesh/untyped-md")).toBeGreaterThan(0);
    expect(err.indexOf("[error]")).toBeLessThan(err.indexOf("[warning]"));
    expect(err).toContain("Fix facts/bad.md now");
    expect(err).toContain("/engine/docs/okf-v0.3.md");
  });

  it("reports only the edited file, never problems elsewhere in the bundle", async () => {
    const root = await brain({ "bundle/facts/bad.md": UNTYPED });
    expect(await run(event(path.join(root, "bundle/facts/good.md")))).toEqual({ code: 0, err: "" });
  });

  it("reads a relative file_path from the event's cwd", async () => {
    const root = await brain({ "bundle/facts/bad.md": UNTYPED });
    expect((await run(event("bundle/facts/bad.md", root))).code).toBe(2);
  });

  it("reports a broken link in the edited concept", async () => {
    const root = await brain({ "bundle/facts/linky.md": concept("fact", { title: "Linky" }, "See [gone](gone.md).") });
    const { code, err } = await run(event(path.join(root, "bundle/facts/linky.md")));
    expect(code).toBe(2);
    expect(err).toContain("okf/broken-link");
  });

  it("stays silent outside a bundle, on other file types, outside any brain, and on input it cannot read", async () => {
    const root = await brain({ "bundle/facts/notes.txt": "not markdown", "drafts/x.md": UNTYPED });
    for (const stdin of [
      event(path.join(root, "README.md")),
      event(path.join(root, "drafts/x.md")),
      event(path.join(root, "bundle/facts/notes.txt")),
      event(path.join(path.dirname(root), "nowhere", "x.md")),
      "not json",
      "",
      JSON.stringify({ tool_input: {} }),
      JSON.stringify({ tool_input: { file_path: 42 } }),
    ]) {
      expect(await run(stdin), stdin).toEqual({ code: 0, err: "" });
    }
  });

  it("exits 1, never 2, when the check itself cannot run", async () => {
    const root = await brain({ "bundle/facts/bad.md": UNTYPED });
    writeFileSync(path.join(root, "animamesh.config.json"), "{ not json");
    const { code, err } = await run(event(path.join(root, "bundle/facts/bad.md")));
    expect(code).toBe(1);
    expect(err).toContain("could not run");
  });

  it("finds the brain from the file, so one session can edit several brains", async () => {
    const root = await brain();
    expect(findInstanceRoot(path.join(root, "bundle/facts/deep/x.md"))).toBe(root);
    expect(findInstanceRoot(path.join(path.dirname(root), "x.md"))).toBeNull();
  });
});

describe("the hook's command line", () => {
  it("quotes absolute paths for sh, spaces and quotes included", () => {
    expect(hookCommandLine("/opt/node/bin/node", ["/My Drive/engine/x.mjs", "/it's/okf-hook.ts"], "darwin")).toBe(
      `'/opt/node/bin/node' '/My Drive/engine/x.mjs' '/it'\\''s/okf-hook.ts'`,
    );
  });

  it("on Windows runs a bare node with forward-slash, single-quoted paths (Git Bash and PowerShell read it alike)", () => {
    expect(hookCommandLine("C:\\Program Files\\nodejs\\node.exe", ["C:\\dev\\anima mesh\\okf-hook.ts"], "win32")).toBe(
      "node 'C:/dev/anima mesh/okf-hook.ts'",
    );
    expect(() => hookCommandLine("node", ["C:\\it's\\okf-hook.ts"], "win32")).toThrow(/single quote/);
  });

  it("runs this checkout's TypeScript entry through its own tsx", () => {
    const cmd = editHookCommand(ENGINE, "linux", "/usr/bin/node");
    expect(cmd.startsWith("'/usr/bin/node' ")).toBe(true);
    expect(cmd).toContain(`${path.join(ENGINE, "src", "okf-hook.ts")}'`);
    expect(isEditHookCommand(cmd)).toBe(true);
  });

  it("refuses an engine without the entry (an older checkout)", async () => {
    const old = await makeTree({ "package.json": "{}" });
    roots.push(old);
    expect(() => editHookCommand(old, "linux", "/usr/bin/node")).toThrow(/v3\.1\.0 or later/);
  });
});

describe("settings.local.json", () => {
  const CMD = "'/n/node' '/e/node_modules/tsx/dist/cli.mjs' '/e/src/okf-hook.ts'";

  it("installs one PostToolUse entry for Edit and Write with a timeout", () => {
    const parsed = JSON.parse(withEditHook(undefined, CMD));
    expect(parsed).toEqual({
      hooks: { PostToolUse: [{ matcher: EDIT_HOOK_MATCHER, hooks: [{ type: "command", command: CMD, timeout: EDIT_HOOK_TIMEOUT_S }] }] },
    });
  });

  it("keeps everything else and replaces an earlier install instead of adding a second", () => {
    const existing = JSON.stringify({
      permissions: { additionalDirectories: ["/somewhere"] },
      hooks: {
        PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "guard" }] }],
        PostToolUse: [
          { matcher: "Edit", hooks: [{ type: "command", command: "prettier" }, { type: "command", command: "'/old' '/old/src/okf-hook.ts'" }] },
        ],
      },
    });
    const once = withEditHook(existing, CMD);
    const twice = withEditHook(once, CMD);
    expect(twice).toBe(once);
    const parsed = JSON.parse(twice);
    expect(parsed.permissions).toEqual({ additionalDirectories: ["/somewhere"] });
    expect(parsed.hooks.PreToolUse).toEqual([{ matcher: "Bash", hooks: [{ type: "command", command: "guard" }] }]);
    expect(parsed.hooks.PostToolUse[0]).toEqual({ matcher: "Edit", hooks: [{ type: "command", command: "prettier" }] });
    expect(editHookCommands(twice)).toEqual([CMD]);
  });

  it("removes only its own entry", () => {
    const installed = withEditHook(JSON.stringify({ permissions: { allow: ["Read"] } }), CMD);
    const { text, removed } = withoutEditHook(installed);
    expect(removed).toBe(1);
    expect(JSON.parse(text)).toEqual({ permissions: { allow: ["Read"] } });
    expect(withoutEditHook(withEditHook(undefined, CMD)).text).toBe("{}\n");
  });

  it("refuses settings it cannot read rather than overwrite them", () => {
    expect(() => withEditHook("{ not json", CMD)).toThrow();
    expect(() => withEditHook("[]", CMD)).toThrow(/JSON object/);
    expect(() => withEditHook(JSON.stringify({ hooks: [] }), CMD)).toThrow(/hooks/);
  });
});

describe("anima-mesh okf hook install / remove", () => {
  function capture() {
    const out: string[] = [];
    const err: string[] = [];
    return { io: { log: (s: string) => out.push(s), error: (s: string) => err.push(s) }, out: () => out.join("\n"), err: () => err.join("\n") };
  }
  const settingsOf = (root: string) => path.join(root, ".claude", "settings.local.json");

  it.skipIf(!posix)("installs into the brain's settings.local.json, keeps what was there, and proves it with a smoke test", async () => {
    const root = await brain({ ".claude/settings.local.json": JSON.stringify({ permissions: { additionalDirectories: ["/x"] } }) });
    const c = capture();
    expect(await main(["okf", "hook", "install", "--instance", root], c.io)).toBe(0);
    expect(c.out()).toContain("installed the OKF edit check");
    expect(c.out()).toMatch(/smoke test: OK \(an edit of bundle\/index\.md checked in \d+ ms\)/);
    const settings = JSON.parse(readFileSync(settingsOf(root), "utf8"));
    expect(settings.permissions).toEqual({ additionalDirectories: ["/x"] });
    expect(editHookCommands(readFileSync(settingsOf(root), "utf8"))).toHaveLength(1);

    const again = capture();
    expect(await main(["okf", "hook", "install", "--instance", root], again.io)).toBe(0);
    expect(editHookCommands(readFileSync(settingsOf(root), "utf8"))).toHaveLength(1);

    const rm = capture();
    expect(await main(["okf", "hook", "remove", "--instance", root], rm.io)).toBe(0);
    expect(JSON.parse(readFileSync(settingsOf(root), "utf8"))).toEqual({ permissions: { additionalDirectories: ["/x"] } });
  }, 60_000);

  it("--dry-run writes nothing", async () => {
    const root = await brain();
    const c = capture();
    expect(await main(["okf", "hook", "install", "--instance", root, "--dry-run"], c.io)).toBe(0);
    expect(c.out()).toContain("would write");
    expect(existsSync(settingsOf(root))).toBe(false);
  });

  it("leaves unreadable settings alone and says so", async () => {
    const root = await brain({ ".claude/settings.local.json": "{ broken" });
    const c = capture();
    expect(await main(["okf", "hook", "install", "--instance", root], c.io)).toBe(1);
    expect(c.err()).toContain("nothing changed");
    expect(readFileSync(settingsOf(root), "utf8")).toBe("{ broken");
  });

  it("needs a brain and an action", async () => {
    const notBrain = await makeTree({ "x.md": "x" });
    roots.push(notBrain);
    const c = capture();
    expect(await main(["okf", "hook", "install", "--instance", notBrain], c.io)).toBe(2);
    expect(c.err()).toContain("animamesh.config.json");
    expect(await main(["okf", "hook", "--instance", notBrain], capture().io)).toBe(2);
  });

  it.skipIf(!posix)("the installed command, run as Claude Code runs it with a bare PATH, reports a broken concept", async () => {
    const root = await brain({ "bundle/facts/bad.md": UNTYPED });
    expect(await main(["okf", "hook", "install", "--instance", root], capture().io)).toBe(0);
    const [command] = editHookCommands(readFileSync(settingsOf(root), "utf8"));
    const r = spawnSync("/bin/sh", ["-c", command!], {
      input: event(path.join(root, "bundle/facts/bad.md"), root),
      encoding: "utf8",
      env: { PATH: "/usr/bin:/bin", HOME: process.env.HOME ?? "/tmp" },
    });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("facts/bad.md has 1 error");
    const clean = spawnSync("/bin/sh", ["-c", command!], {
      input: event(path.join(root, "bundle/facts/good.md"), root),
      encoding: "utf8",
      env: { PATH: "/usr/bin:/bin", HOME: process.env.HOME ?? "/tmp" },
    });
    expect([clean.status, clean.stderr]).toEqual([0, ""]);
  }, 60_000);
});
