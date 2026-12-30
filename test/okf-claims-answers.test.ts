import { afterEach, describe, expect, it } from "vitest";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { main } from "../src/cli.js";
import { loadBundle } from "../src/okf/bundle.js";
import { getConcept } from "../src/okf/bundle-core.js";
import { claimsAnswers, openPoints } from "../src/okf/claims-answers.js";
import { readRequest } from "../src/okf/request.js";
import { claimsPlan } from "../src/okf/claims-check.js";
import { cleanup, makeTree } from "./helpers.js";
import { LAYOUTS, LOSING, ORDINARY } from "./requests.js";

/**
 * v3.3, the request read from its own side (`okf claims answers`,
 * docs/lineage.md): every numbered point of what was asked is answered by a
 * claim an output took, or left out by a named person with a reason, or it
 * is open and the command fails.
 */

const roots: string[] = [];
afterEach(async () => {
  while (roots.length) await cleanup(roots.pop()!);
});
const fm = (lines: string[], body: string) => `---\n${lines.join("\n")}\n---\n\n${body}\n`;
async function bundleOf(files: Record<string, string>) {
  const root = await makeTree({ "index.md": '---\nokf_version: "0.3"\n---\n\n# Root\n', ...files });
  roots.push(root);
  return loadBundle(root);
}
async function cli(...args: string[]) {
  const out: string[] = [];
  const code = await main(args, { log: (s: string) => out.push(s), error: (s: string) => out.push(s) });
  return { code, out: out.join("\n") };
}

/** A job posting: four things it asks for. */
const POSTING = fm(
  ["type: reference", "date: 2026-05-01", 'title: "The posting"'],
  "# The posting\n\n- **Q1** Five years of running a kitchen.\n- **Q2** A food safety\n  certificate.\n- **Q3** Two references we may call.\n- **Q4** Your notice period.",
);
const FACTS = {
  "facts/kitchen.md": fm(["type: fact", "date: 2026-04-01"], "Head chef from 2019 to 2026."),
  "facts/certificate.md": fm(["type: fact", "date: 2026-04-01"], "Certificate, valid to 2028."),
};
const claim = (id: string, serves: string, evidence = "the record.[^kitchen]") => `## ${id}. Something we say (${id})\n\n- Evidence: ${evidence}\n- Argument: the record is the thing itself.\n- Serves: ${serves}\n`;
const claimsFile = (body: string, extra = "") =>
  fm(
    [
      "type: claims",
      "date: 2026-05-02",
      "sources:",
      '  - { id: ask, resource: "Ada, 2026-05-02: what may I say", author: human:ada, x-animamesh-role: intent }',
      `  - { id: posting, resource: posting.md, x-animamesh-role: guidance${extra} }`,
      "  - { id: kitchen, resource: ../facts/kitchen.md, x-animamesh-role: evidence }",
      "  - { id: certificate, resource: ../facts/certificate.md, x-animamesh-role: evidence }",
    ],
    `# Claims\n\n${body}\n[^ask]: The ask\n[^posting]: The posting\n[^kitchen]: Kitchen\n[^certificate]: Certificate\n`,
  );
const letter = (ids: string, extra = "") =>
  fm(
    ["type: note", "date: 2026-05-03", "sources:", `  - { id: claims, resource: claims.md, x-animamesh-role: evidence${ids ? `, x-animamesh-claims: [${ids}]` : ""} }`, `  - { id: posting, resource: posting.md, x-animamesh-role: guidance${extra} }`],
    "Dear kitchen.[^claims]",
  );
const THREE = [claim("C1", "Q1 of the posting.[^posting]"), claim("C2", "Q2.[^posting]", "the certificate.[^certificate]"), claim("C3", "Q3, and the ask.[^posting][^ask]", "nobody has said yes yet.")].join("\n");
const job = (over: Record<string, string> = {}) => bundleOf({ ...FACTS, "work/posting.md": POSTING, "work/claims.md": claimsFile(THREE), "work/letter.md": letter("C1"), ...over });
const states = (b: Awaited<ReturnType<typeof bundleOf>>, ...outputs: string[]) => Object.fromEntries(claimsAnswers(b, "work/posting.md", outputs)!.points.map((p) => [p.id, p.state]));

describe("the points of a request", () => {
  const points = async (body: string) => {
    const b = await bundleOf({ "r.md": fm(["type: reference", "date: 2026-05-01"], body) });
    return readRequest(getConcept(b, "r.md")!);
  };
  const ids = async (body: string) => (await points(body)).points.map((p) => p.id);

  it("reads the ways requests are numbered: a missed point is the one nobody can see", async () => {
    // Each of these lost a point without a word before (an independent review, 2026-12-26).
    expect(await ids("- **4.1** One `<!--` in code.\n- **4.2** Two.\n\n<!-- a real comment -->\n- **4.3** Three.")).toEqual(["4.1", "4.2", "4.3"]);
    expect(await ids("> - **4.1** One.\n> - **4.2** Two.\n>\n> **4.3** Three.")).toEqual(["4.1", "4.2", "4.3"]);
    expect(await ids("| Id | Ask |\n|---|---|\n| R1 | One |\n\n| Id | Ask |\n|---|---|\n| R2 | Two |")).toEqual(["R1", "R2"]);
    expect((await points("### 4.1\n\nEvery address works.\n\n### 4.2\nA fixed price.")).points).toEqual([{ id: "4.1", text: "Every address works." }, { id: "4.2", text: "A fixed price." }]);
    for (const head of ["Number", "Req", "Ref.", "Requirement no.", "Clause", "", "#", "Question", "ID"]) expect(await ids(`| ${head} | Ask |\n|---|---|\n| 4.1 | One |`), head).toEqual(["4.1"]);
    expect(await ids("| No | Id | Ask |\n|---|---|---|\n| 1 | R1 | One |\n| 2 | R2 | Two |")).toEqual(["R1", "R2"]);
    expect(await ids("- **A.1** a\n- **4.1(b)** b\n- **FR-SEC-01** c\n- **4.1A** d\n- **REQ-10001** e\n- [ ] **4.20** f\n- [x] 4.21: g\n- **Requirement 4.22:** h\n- **Question Q9** i\n- \u00a7 4.23 The end")).toEqual(["A.1", "4.1(b)", "FR-SEC-01", "4.1A", "REQ-10001", "4.20", "4.21", "4.22", "Q9", "4.23"]);
    // Pasted text: the number opens a paragraph, or one line after the other.
    expect(await ids("4.1 The site is rebuilt and all of its\ncontent is moved.\n\n4.2 Every address works.\n4.3 A fixed price.")).toEqual(["4.1", "4.2", "4.3"]);
    expect(await ids("- 4.1 The site is rebuilt.\n- 4.2 million pages were moved.")).toEqual(["4.1"]);
    // A point with parts of its own under it is still a point; only a heading groups.
    expect(await ids("- **4.1** Live within 30 weeks.\n  - **4.1.1** Pages first.")).toEqual(["4.1", "4.1.1"]);
  });

  it("hands back a line whose number no claim could name, and leaves layout and quantities alone", async () => {
    const bare = (await points("- **7** Why you?\n- **8.** Why now?\n- **Question 9** Why us?")).uncounted;
    expect(bare).toEqual(["7 Why you?", "8. Why now?", "Question 9 Why us?"].map((x) => `"${x}" opens with a number, and is not counted`));
    expect((await points("| No | Ask |\n|---|---|\n| 1 | A named lead |")).uncounted.join()).toContain('"1 A named lead" in a table has a number alone');
    expect((await points("## 7. Annexes\n\n- **30 weeks** from the start.\n- **2026-10-05** is the day it came.")).uncounted).toEqual([]);
  });

  it("a number that opens anything is a point, or it is reported: never dropped in silence", async () => {
    // Requests are numbered in more ways than any list of shapes holds. This does not ask that each be read, only that
    // none be lost: two rounds of review each found shapes that vanished under a PASS (2026-12-26 and 2026-12-27).
    const shapes = [
      "**4.8** Named leads.", "4.8 Named leads.", "4.8 named leads.", "4.8. Named leads", "4.8) named leads", "4.8: named leads", "[4.8] Named leads.", "(4.8) Named leads.", "**(4.8)** Named leads.", "**[4.8]** Named",
      "`4.8` Named leads.", "*4.8* Named leads.", "_4.8_ named", "~~**4.8** Named~~", "[4.8](#x) Named", "[**4.8**](#x) Named", "4.8 \u2013 named leads", "4.8 - named leads", "\"4.8\" Named", "\u00a7 4.8 named", "Requirement 4.8 named", "**Requirement 4.8** named",
      "**4.7 and 4.8** Both.", "**4.7, 4.8** Both.", "4.7/4.8 Both.", "4.8/4.9 Both.", "<b>4.8</b> Named", "**4.8 Leads:** named", "4.8\tNamed leads", "**4.8**", "4.8(a) Named leads",
    ];
    const places: Array<[string, (x: string) => string]> = [
      ["an item", (x) => `- **4.1** One.\n- ${x}\n- **4.2** Two.`],
      ["a checked item", (x) => `- [ ] ${x}`],
      ["an item of a numbered list", (x) => `1. ${x}`],
      ["an inner item", (x) => `- **4.1** One.\n  - ${x}`],
      ["a paragraph", (x) => `Words.\n\n${x}\n\nMore words.`],
      ["the line under a heading", (x) => `### Content\n${x}`],
      ["a heading", (x) => `### ${x}`],
      ["a quote", (x) => `> - ${x}`],
      ["after a fence that shows a fence", (x) => `\`\`\`\`md\n\`\`\`\n\`\`\`\`\n\n- ${x}`],
      ["after inline code that looks like a fence", (x) => `\`\`\`x\`\`\` is code.\n\n- ${x}`],
    ];
    const lost: string[] = [];
    for (const shape of shapes) {
      for (const [place, put] of places) {
        const r = await points(put(shape));
        const said = [...r.points.map((p) => p.id), ...r.groups, ...r.uncounted].join("\n");
        if (!said.includes("4.8")) lost.push(`${place}: ${shape}`);
      }
    }
    expect(lost).toEqual([]);
    // The line after an intro, where a number only counts in bold or before a capital.
    for (const x of ["**4.8** named leads.", "4.8 Named leads."]) {
      const r = await points(`The site must do this:\n${x}`);
      expect([...r.points.map((p) => p.id), ...r.uncounted].join(), x).toContain("4.8");
    }
    // Tables, whatever heads them and wherever the number stands.
    for (const [head, row] of [["RFP ref | Ask", "4.8 | Leads"], ["S/N | Ask", "4.8 | Leads"], ["Code | Ask", "4.8 | Leads"], ["Requirement / Ref | Ask", "4.8 | Leads"], ["Requirement | Points", "4.8 Leads are named | 10"], ["Ask | Points", "4.8 Leads are named | 10"], ["Weight | Id | Ask", "10 | 4.8 | Leads"], ["Ask | Whose", "[4.8] | ours"], ["Ref | Ask", "4.7, 4.8 | Both"], ["Ref | Ask", "4.7-4.8 | Both"]]) {
      const cells = head!.split("|").length;
      for (const outer of [true, false]) {
        const line = (x: string) => (outer ? `| ${x} |` : x);
        const r = await points([line(head!), line(Array(cells).fill("---").join(" | ")), line(row!)].join("\n"));
        expect([...r.points.map((p) => p.id), ...r.uncounted].join(), `${head} / ${row}`).toContain("4.8");
      }
    }
    for (const [name, body] of [["a fence", "- **4.1** One.\n\n```\n- **4.8** Leads"], ["a comment", "- **4.1** One.\n\n<!-- note\n- **4.8** Leads"]] as const) expect((await points(body)).uncounted.join(), name).toContain("never closed");
  });

  it("numbers no claim can name are handed back too: a list 1, 2, 3, a letter alone, a number in two parts", async () => {
    expect((await points("- **4.1** One.\n\n1. Why you?\n2. Two references.")).uncounted).toEqual([expect.stringContaining('a list numbered 1 to 2 ("Why you?")')]);
    expect((await points("- 7. Why you?\n- (8) Why now?\n- Question 3: Notice?\n\n### Question 4: Why us?")).uncounted).toHaveLength(4);
    expect((await points("- (a) First\n- **b)** Second")).uncounted).toHaveLength(2);
    expect((await points("- **Q 1** First")).uncounted.join()).toContain("Q 1 First");
    // What spells out a point is the point's own, and quantities, dates, sizes and quarters are words.
    const quiet = await points(
      ["- **4.1** The site must:", "  1. load fast", "  2. be plain", "  - (a) in French", "", "**4.2** We ask you to:", "1. send a price", "2. name a date", "", "- 4.1 million pages were moved.", "- 30 pages at most.", "- 2.5 hours a week.", "- A4 paper, one side.", "- 2026: the year it starts.", "- **Phase 1** ends in May.", "", "### 2026-10-05 The kickoff", "", "| Quarter | Pages |", "|---|---|", "| Q1 | 400 |", "", "See", "4.1 for more, and 0.5 points each."].join("\n"),
    );
    expect(quiet.uncounted).toEqual([]);
    expect(quiet.points.map((p) => p.id)).toEqual(["4.1", "4.2"]);
  });

  it("a heading over other points that has words of its own is asked about, and one that only groups is said to", async () => {
    // It may be a demand or an introduction, and nobody but a person can tell.
    const own = await points("### 4.1 Move all 20,000 pages\n\nEvery page is moved.\n\n### 4.2 Assets\n\n- **4.1.1** Pages in French too.");
    expect(own.points.map((p) => p.id)).toEqual(["4.2", "4.1.1"]);
    expect(own.uncounted).toEqual(["4.1 has words of its own and points under it (4.1.1), and is not counted"]);
    const group = await points("## 3 Scope\n\n### 4.1 Content\n\n- **4.1.1** Pages.\n- **4.1.2** Assets.\n\n## 4 Rules\n\n## 7. Annexes");
    expect(group.points.map((p) => p.id)).toEqual(["4.1.1", "4.1.2"]);
    expect(group.uncounted).toEqual([]);
    expect(group.notes).toEqual(["headings 3 and 7 have a number and no numbered point below, and are not counted", "4.1 is a heading over 4.1.1 and 4.1.2, and not a point of its own"]);
  });

  it("reads headings, list items and numbered tables, whole text and no footnotes", async () => {
    const r = await points(
      [
        "### 2.1 Hosting stays with us",
        "",
        "Words about 2.2 and Q9.",
        "",
        "- **4.1** The site is rebuilt, and all of its",
        "  content is moved.[^rfp]",
        "- **4.2.** Every address still works.",
        "- **4.3 Speed.** Pages open in a second.",
        "- 4.4: A fixed price.",
        "1. **Q5** Why you?",
        "",
        "| Id | Requirement | Weight |",
        "|---|---|---|",
        "| R-1 | A named lead | 10 |",
        "| **R-2** | A reference | 20 |",
        "",
        "[^rfp]: 9.9 is not a point",
      ].join("\n"),
    );
    expect(r.points).toEqual([
      { id: "2.1", text: "Hosting stays with us" },
      { id: "4.1", text: "The site is rebuilt, and all of its content is moved." },
      { id: "4.2", text: "Every address still works." },
      { id: "4.3", text: "Speed. Pages open in a second." },
      { id: "4.4", text: "A fixed price." },
      { id: "Q5", text: "Why you?" },
      { id: "R-1", text: "A named lead" },
      { id: "R-2", text: "A reference" },
    ]);
    expect(r.uncounted).toEqual([]);
  });

  it("never takes a number in a sentence, a bare ordinal, a comment, code or another table for a point", async () => {
    const r = await points(
      ["## 2026 in short", "", "- 4.1 million pages were moved.", "- 3. a bare number", "1. first", "2. second", "", "<!--", "- **4.9** taken out", "-->", "", "```", "- **4.8** an example", "```", "", "| Year | Pages |", "|---|---|", "| Q1 | 400 |"].join("\n"),
    );
    expect(r.points).toEqual([]);
  });

  it("a number that only groups others is not itself a point, and a repeated one is counted once and said", async () => {
    const r = await points("### 4.1 Content\n\n- **4.1.1** Pages.\n- **4.1.2** Assets.\n- **4.10** Training.\n- **4.10** Support.");
    expect(r.points.map((p) => p.id)).toEqual(["4.1.1", "4.1.2", "4.10"]);
    expect(r.uncounted.join()).toContain("more than one point 4.10");
  });

  it("no request a reviewer built loses an ask: 12 whole documents and 80 ways to number a line (2026-12-27)", async () => {
    // Each exited 0 with an ask lost, on code that two earlier reviews had already been through.
    const base = "- **4.1** The site is rebuilt.\n- **4.2** Every address works.\n\n";
    const lost: string[] = [];
    for (const [name, body] of Object.entries(LAYOUTS)) {
      const r = await points(base + body);
      // A heading's own demand may not vanish into the point below it, so a third point is no excuse there.
      if (!r.uncounted.length && (r.points.length === 2 || name.startsWith("a heading's own demand"))) lost.push(name);
    }
    // "Q3 how much", which only the points beside it show to be one.
    expect((await points("- **Q1** Why?\n- **Q2** When?\n- Q3 how much do you want?")).uncounted).toHaveLength(1);
    expect((await points("- **4.1** One.\n- A4 paper, one side.")).uncounted).toEqual([]);
    // Two lots that number their points alike ask two things.
    expect((await points("## Lot 1\n\n- **5.1** Describe your experience\n\n## Lot 2\n\n- **5.1** Describe your experience of hosting")).uncounted.join()).toContain("more than one point 5.1");
    for (const [name, { body, serve }] of Object.entries(LOSING)) {
      const r = await points(body);
      if (!r.uncounted.length && r.points.every((p) => serve.includes(p.id))) lost.push(name);
    }
    expect(lost).toEqual([]);
  });

  it("a tenth sub-point is not a date, and a clause in lower case is not the one above it", async () => {
    const eleven = Array.from({ length: 11 }, (_, i) => `- **4.1.${i + 1}** Item ${i + 1} of the list.`).join("\n");
    expect(await ids(eleven)).toEqual(Array.from({ length: 11 }, (_, i) => `4.1.${i + 1}`));
    const cut = await bundleOf({ "r.md": fm(["type: reference", "date: 2026-05-01", 'x-animamesh-points: ["4.1.1", "4.1.2", "4.1.3", "4.1.4", "4.1.5", "4.1.6", "4.1.7", "4.1.8", "4.1.9"]'], eleven) });
    expect(readRequest(getConcept(cut, "r.md")!).uncounted.join()).toMatch(/4\.1\.10.*4\.1\.11/);
    expect((await points("- 30.10.2026 the day it is due.\n- 5 October: questions close.\n- 08:00 doors open.\n- **4.1** One.")).uncounted).toEqual([]);
    const clauses = await points("4.1 The Supplier shall:\n4.1.1 migrate all content before launch;\n4.1.2 train up to 40 editors; and\n4.1.3 hand over the source.\n\n4.2 The price is fixed.");
    expect(clauses.uncounted).toHaveLength(3);
    // A list that names the clause and forgets its parts does not settle it.
    const parts = await bundleOf({ "r.md": fm(["type: reference", "date: 2026-05-01", 'x-animamesh-points: ["4.1", "4.2"]'], "4.1 The Supplier shall:\n4.1.1 migrate all content before launch;\n4.1.2 train up to 40 editors.\n\n4.2 The price is fixed, to ISO 9001.\n\n- **ISO 9001** certificate") });
    expect(readRequest(getConcept(parts, "r.md")!).uncounted.map((x) => x.slice(0, 18))).toEqual(["the text has 4.1.1", "the text has 4.1.2"]);
  });

  it("a number that a wrapped sentence puts first is text, and one after a finished line is not", async () => {
    for (const body of ["- **4.1** The desk answers in days, and the limit is\n  20. That is all.\n", "- **4.1** Weights add up to\n  100.", "- **5.1** Experience with such sites:\n  20.[^rfp]", "- **4.1** One.\n\nWe expect no more than\n20. That is all."]) expect((await points(body)).uncounted, body).toEqual([]);
    for (const body of ["Please answer:\n7. Why you?", "Answer in full sentences.\n7) Why you?", "Three more, in your own words\n1. Why you?\n2. Why now?"]) expect((await points(`- **4.1** One.\n\n${body}`)).uncounted, body).toHaveLength(1);
  });

  it("an ordinary request is read whole, and its own list of points settles what a number may mean", async () => {
    for (const [name, { body, serve, alarm }] of Object.entries(ORDINARY)) {
      const r = await points(body);
      expect(r.points.map((p) => p.id).filter((id) => serve.includes(id)), name).toEqual(serve);
      expect(r.uncounted.length > 0, `${name}: ${r.uncounted.join(" | ")}`).toBe(alarm);
      const b = await bundleOf({ "r.md": fm(["type: reference", "date: 2026-05-01", `x-animamesh-points: ${JSON.stringify(serve)}`], body) });
      const held = readRequest(getConcept(b, "r.md")!);
      expect(held.uncounted, name).toEqual([]);
      expect(held.points.map((p) => p.id), name).toEqual(serve);
      expect(held.points.every((p) => p.text), name).toBe(true);
    }
  });

  it("the list is held to the text, and says so when the two disagree", async () => {
    const body = "- **4.1** Content.\n- **4.10** Training.\n- **4.2** Leads.\n\n1. Send it by post.";
    const listed = async (list: string, text = body) => {
      const b = await bundleOf({ "r.md": fm(["type: reference", "date: 2026-05-01", `x-animamesh-points: ${list}`], text) });
      return readRequest(getConcept(b, "r.md")!);
    };
    const whole = await listed('["4.1", "4.10", "4.2"]');
    // A scoring table that names the points again numbers nothing new.
    const scored = `${body}\n\n| No | Criterion | Weight |\n|---|---|---|\n| 4.1 | Quality of the content | 60 |\n| 4.2 | Quality of the leads | 40 |`;
    expect((await listed('["4.1", "4.10", "4.2"]', scored)).uncounted).toEqual([]);
    // Nor does a contents list. Two lots that number their asks alike are two asks, in tables too.
    const contents = await listed('["4.1", "4.2"]', "- 4.1 Content\n- 4.2 Leads\n\n**4.1 Content.** The site is rebuilt.\n\n**4.2 Leads.** Named.");
    expect(contents).toMatchObject({ uncounted: [], notes: [expect.stringContaining("numbers 4.1 and 4.2 more than once")] });
    const lot = (a: string, b: string) => `| No | Requirement |\n|---|---|\n| 5.1 | ${a} |\n| 5.2 | ${b} |`;
    expect((await listed('["5.1", "5.2"]', `## Lot 1\n\n${lot("Describe your method", "Name your team")}\n\n## Lot 2\n\n${lot("Say where data is stored", "State your uptime")}`)).uncounted).toHaveLength(2);
    expect((await listed('["4.1", "4.10", "4.2"]', `${body}\n- **4.2** Another one.`)).uncounted.join()).toContain("more than one point 4.2");
    expect(whole).toMatchObject({ listed: true, uncounted: [], notes: [expect.stringContaining("a list numbered 1")] });
    // A point of the text that the list forgets keeps it from passing; one the text does not open with is said and stays open.
    expect((await listed('["4.1", "4.10"]')).uncounted.join()).toContain("the text has a point 4.2");
    const more = await listed('["4.1", "4.10", "4.2", "4.3"]');
    expect(more.points.map((p) => p.id)).toContain("4.3");
    expect(more.notes.join()).toContain("names 4.3, and no line of the text opens with it");
    // Unquoted, YAML makes 4.10 the number 4.1.
    expect((await listed("[4.1, 4.10, 4.2]")).uncounted.join()).toContain("put the ids in quotes");
    for (const [bad, said] of [["[]", "is a list of the request's ids"], ['["4.1", "4.10", "4.2", "7"]', "no claim can name 7"], ['["4.1", "4.10", "4.2", { id: x }]', "is a list of the request's ids"]] as const) expect((await listed(bad)).uncounted.join(), bad).toContain(said);
    // And a fence or a comment that swallows the rest is no less of a gap for being on a list.
    expect((await listed('["4.1"]', "- **4.1** One.\n\n```\n- **4.2** Two.")).uncounted.join()).toContain("never closed");
  });
});

describe("okf claims answers", () => {
  it("answered, claimed and not taken, claimed on nothing, and never answered are told apart", async () => {
    const b = await job();
    // What the claims could answer, with no output named: C3 has nothing under it.
    expect(states(b)).toEqual({ Q1: "answered", Q2: "answered", Q3: "unsupported", Q4: "open" });
    // What the letter does answer: it took C1 and nothing else.
    expect(states(b, "work/letter.md")).toEqual({ Q1: "answered", Q2: "not-taken", Q3: "unsupported", Q4: "open" });
    expect(claimsAnswers(b, "work/none.md")).toBeNull();
  });

  it("an output that takes a claim with nothing under it has not answered the point", async () => {
    const b = await job({ "work/letter.md": letter("C1, C2, C3") });
    expect(states(b, "work/letter.md")).toEqual({ Q1: "answered", Q2: "answered", Q3: "unsupported", Q4: "open" });
  });

  it("an open point the output speaks of, from a claim that does not name it, is said to be that: often the answer is there, and is a no", async () => {
    const said = (body: string, took = "C1, C2") => job({ "work/letter.md": letter(took).replace("Dear kitchen.[^claims]", `Dear kitchen.[^claims]\n\n${body}`) });
    const q4 = async (b: Awaited<ReturnType<typeof job>>) => claimsAnswers(b, "work/posting.md", ["work/letter.md"])!.points.find((p) => p.id === "Q4")!;
    const no = await said("| Q4 Notice period | Not what you ask: three months (C2).[^claims] |");
    expect(await q4(no)).toMatchObject({ state: "open", claims: [], spokenOf: [{ id: "C2", file: "work/claims.md", in: "work/letter.md" }] });
    // It stays open and the command still fails: a line can say that a point is not answered yet.
    const r = await cli("okf", "claims", "answers", "work/posting.md", "work/letter.md", "--instance", no.root);
    expect(r.code).toBe(1);
    expect(r.out).toContain("no claim says it answers it; letter.md speaks of it from C2");
    expect(r.out).toContain("Q4: if a claim named there is your answer, also when the answer is a no, its Serves line names the point");
    // One item over two lines is one passage.
    expect((await q4(await said("- Q4, my notice period:\n  three months (C2).\n- Q9, no such point (C1)."))).spokenOf).toEqual([{ id: "C2", file: "work/claims.md", in: "work/letter.md" }]);
    // A passage on the point that cites no claim, a claim the letter did not take, another passage's claim, and a word that only looks like one.
    for (const body of ["Q4: three months.", "Q4: three months (C3).", "Q4: three months.\n\nSee C2.", "- Q4: three months.\n- See C2.", "Q4: three months, form AC2."]) expect((await q4(await said(body))).spokenOf, body).toBeUndefined();
    // Two points in one paragraph: each claim is about the point before it. A line break the page shows parts them too.
    const both = await said("Q4 is not settled. Q1 is ten years (C1).\n\n**Q1** Ten years (C1).  \n**Q4** Not settled yet.  \n**Q3** Two names (C2).\n\n<!-- Q4: C1 -->\n\n```\nQ4 C2\n```");
    expect((await q4(both)).spokenOf).toBeUndefined();
    // A claim the file does not have, or has retired, is nobody's answer.
    expect((await q4(await said("Q4: three months (C9).", "C1, C2, C9"))).spokenOf).toBeUndefined();
    const retired = await job({ "work/claims.md": claimsFile(THREE.replace("- Serves: Q2.[^posting]\n", "- Serves: Q2.[^posting]\n- Retired: 2026-05-03, not mine to say\n")), "work/letter.md": letter("C1, C2").replace("Dear kitchen.[^claims]", "Q4: three months (C2).") });
    expect((await q4(retired)).spokenOf).toBeUndefined();
    // With no output there is nothing that speaks, and a point that is answered or left out needs no lead.
    expect(claimsAnswers(no, "work/posting.md")!.points.some((p) => p.spokenOf)).toBe(false);
    expect(claimsAnswers(await said("Q1: ten years (C2)."), "work/posting.md", ["work/letter.md"])!.points[0]).not.toHaveProperty("spokenOf");
  });

  it("and it names the right claim, or none: a point's own number, and one id in two claims files", async () => {
    const more = claimsFile(claim("Q4", "the ask.[^ask]") + claim("C1", "the ask.[^ask]"));
    const text = (body: string) =>
      job({
        "work/more.md": more,
        "work/letter.md": fm(
          ["type: note", "date: 2026-05-03", "sources:", "  - { id: claims, resource: claims.md, x-animamesh-role: evidence, x-animamesh-claims: [C1] }", "  - { id: more, resource: more.md, x-animamesh-role: evidence, x-animamesh-claims: [Q4, C1] }", "  - { id: posting, resource: posting.md, x-animamesh-role: guidance }"],
          body,
        ),
      });
    const q4 = async (body: string) => claimsAnswers(await text(body), "work/posting.md", ["work/letter.md"])!.points.find((p) => p.id === "Q4")!.spokenOf;
    expect(await q4("Q4, the notice period: not settled.")).toBeUndefined();
    expect(await q4("Q4: three months (C1).")).toBeUndefined();
    expect(await q4("Q4: three months (C1).[^claims][^more]")).toBeUndefined();
    expect(await q4("Q4: three months (C1).[^more]")).toEqual([{ id: "C1", file: "work/more.md", in: "work/letter.md" }]);
  });

  it("a point is left out only by a person, by name and with a reason", async () => {
    const out = (item: string) => job({ "work/letter.md": letter("C1, C2", `, x-animamesh-left-out: [${item}]`) });
    const ok = claimsAnswers(await out('{ point: Q4, by: human:ada, at: 2026-05-03, why: "I will say it when they call" }'), "work/posting.md", ["work/letter.md"])!;
    expect(ok.points.find((p) => p.id === "Q4")).toMatchObject({ state: "left-out", leftOut: { by: "human:ada", at: "2026-05-03", why: "I will say it when they call", in: "work/letter.md" } });
    expect(openPoints(ok).map((p) => p.id)).toEqual(["Q3"]);
    for (const [item, note] of [
      ['{ point: Q4, by: claude-code/some-model, why: "not needed" }', "names no person who decided it"],
      ['{ point: Q4, why: "not needed" }', "names no person who decided it"],
      ["{ point: Q4, by: human:ada }", "gives no reason"],
      ["Q4", "names no person who decided it"],
      ['{ point: Q7, by: human:ada, why: "typo" }', "the request has no such point"],
    ] as const) {
      const r = claimsAnswers(await out(item), "work/posting.md", ["work/letter.md"])!;
      expect(r.points.find((p) => p.id === "Q4")!.state, item).toBe("open");
      expect(r.notes.join("\n"), item).toContain(note);
    }
  });

  it("a claim answers a point even when somebody also left it out, and another output's leaving out is not this one's", async () => {
    const left = ', x-animamesh-left-out: [{ point: Q1, by: human:ada, why: "no" }, { point: Q4, by: human:ada, why: "no" }]';
    const b = await job({ "work/other.md": letter("", left) });
    expect(states(b, "work/letter.md")).toMatchObject({ Q1: "answered", Q4: "open" });
    expect(states(b, "work/other.md")).toMatchObject({ Q1: "left-out", Q4: "left-out" });
    // On the claims file it holds for every output made from it.
    expect(states(await job({ "work/claims.md": claimsFile(THREE, ', x-animamesh-left-out: [{ point: Q4, by: human:ada, why: "no" }]') }), "work/letter.md")).toMatchObject({ Q4: "left-out" });
  });

  it("unquoted, 4.10 reaches YAML as 4.1: it never leaves out a point it may not have meant", async () => {
    const request = fm(["type: reference", "date: 2026-05-01"], "- **4.1** Content.\n- **4.10** Training.");
    const b = await bundleOf({ ...FACTS, "work/posting.md": request, "work/letter.md": letter("", ', x-animamesh-left-out: [{ point: 4.10, by: human:ada, why: "no" }]') });
    const r = claimsAnswers(b, "work/posting.md", ["work/letter.md"])!;
    expect(r.points.map((p) => p.state)).toEqual(["open", "open"]);
    expect(r.notes.join("\n")).toContain("put the number in quotes");
    const quoted = await bundleOf({ ...FACTS, "work/posting.md": request, "work/letter.md": letter("", ', x-animamesh-left-out: [{ point: "4.10", by: human:ada, why: "no" }]') });
    expect(claimsAnswers(quoted, "work/posting.md", ["work/letter.md"])!.points.map((p) => p.state)).toEqual(["open", "left-out"]);
  });

  it("a range answers nothing, a number inside another is not that number, and a claim about something else is not counted", async () => {
    const request = fm(["type: reference", "date: 2026-05-01"], "- **4.1** One.\n- **4.2** Two.\n- **4.3** Three.\n- **4.12** Twelve.");
    const of = async (serves: string) => {
      const b = await bundleOf({ ...FACTS, "work/posting.md": request, "work/claims.md": claimsFile(claim("C1", serves)) });
      const r = claimsAnswers(b, "work/posting.md")!;
      return { ids: r.points.filter((p) => p.state === "answered").map((p) => p.id), notes: r.notes };
    };
    const range = await of("4.1 to 4.3.[^posting]");
    expect(range.ids).toEqual([]);
    expect(range.notes[0]).toContain('serves "4.1 to 4.3": a range answers nothing until it names each point');
    expect((await of("4.1\u20134.3, and 4.12.[^posting]")).ids).toEqual(["4.12"]);
    expect((await of("requirement 4.12.[^posting]")).ids).toEqual(["4.12"]);
    expect((await of("requirements 4.1, 4.2\n  and 4.3.[^posting]")).ids).toEqual(["4.1", "4.2", "4.3"]);
    // Models write the numbers and no footnote on the line: the file cites the request, so they count.
    expect((await of("4.1, 4.2; 4.3.")).ids).toEqual(["4.1", "4.2", "4.3"]);
    expect((await of("4.1 of our own rules.[^ask]")).ids).toEqual([]);
  });

  it("the number of a standard or a version is not a point, and a range is one across its footnotes", async () => {
    const posting = fm(["type: reference", "date: 2026-05-01"], "- **2.1** Two references.\n- **4.1** Content.\n- **4.3** Access.\n- **4.8** Leads.");
    const of = async (serves: string) => claimsAnswers(await job({ "work/posting.md": posting, "work/claims.md": claimsFile(claim("C1", serves)) }), "work/posting.md", ["work/letter.md"])!;
    for (const serves of ["requirement 4.3, accessibility to WCAG 2.1 AA.[^posting]", "4.3, over TLS 2.1.[^posting]", "4.3, version 2.1.[^posting]", "4.3 (ISO 2.1).[^posting]"]) {
      const r = await of(serves);
      expect(r.points.filter((p) => p.state === "answered").map((p) => p.id), serves).toEqual(["4.3"]);
      expect(r.notes.join(), serves).toContain("read as that name's own number, and not as a point");
    }
    // The second number is the name's too, and a name nobody listed is still a name.
    for (const serves of ["4.3, to WCAG 2.0 and 2.1.[^posting]", "4.3, off Python 2.1.[^posting]"]) expect((await of(serves)).points.map((p) => p.state), serves).toEqual(["open", "open", "answered", "open"]);
    for (const serves of ["4.3, on .NET 4.8", "4.3, on PCI-DSS 4.1", "4.3, on iOS 4.8", "4.3, with jQuery 2.1", "4.3, to WCAG 2.1 AA and 4.1 AA", "4.3, rated 4.8 out of 5", "4.3 (not 4.1, which is the client's to do)", "4.3, except 4.1", "4.3, over HTTP/2.1", "4.3, to WCAG 2.0 (and 2.1)", "4.3, as in annex 4.1"]) expect((await of(`${serves}.[^posting]`)).points.filter((p) => p.state === "answered").map((p) => p.id), serves).toEqual(["4.3"]);
    for (const serves of ["everything between 4.1 and 4.3", "4.1 Content to 4.3 Access", "4.1 -> 4.8", "4.1, ..., 4.8", "4.1, to 4.8", "4.1 ~ 4.8", "4.1 right through to 4.8", "4.1 and on to 4.8", "4.1 inclusive to 4.8", "4.1 onwards"]) expect((await of(`${serves}.[^posting]`)).points.filter((p) => p.state === "answered"), serves).toEqual([]);
    // What a request is called, or numbers itself by, is no such name.
    for (const serves of ["SQ 2.1.[^posting]", "ITN 2.1.[^posting]", "TOR 2.1.[^posting]", "QUESTION 2.1.[^posting]"]) expect((await of(serves)).points[0]!.state, serves).toBe("answered");
    // A date or a length of time after the number takes nothing from it.
    for (const serves of ["requirement 4.3 in 2027.[^posting]", "requirement 4.3 - 30 weeks.[^posting]", "4.3, within 30 weeks.[^posting]"]) expect((await of(serves)).points.map((p) => p.state), serves).toEqual(["open", "open", "answered", "open"]);
    for (const serves of ["RFP 2.1.[^posting]", "REQ 2.1.[^posting]", "RFP 2.1 and RFQ 4.1.[^posting]"]) expect((await of(serves)).points[0]!.state, serves).toBe("answered");
    for (const serves of ["4.1[^posting] to 4.8.[^posting]", "4.1 (content) to 4.8.[^posting]", "`4.1` to `4.8`.[^posting]"]) {
      const r = await of(serves);
      expect(r.points.map((p) => p.state), serves).toEqual(["open", "open", "open", "open"]);
      expect(r.notes.join(), serves).toContain("a range answers nothing");
    }
  });

  it("a range is a range however it is written, whichever end the request knows, and a quantity is not a point", async () => {
    const request = fm(["type: reference", "date: 2026-05-01"], "### 4.1 Content\n\n- **4.1.1** One.\n- **4.2** Two.\n- **4.3** Three.\n- **Q3** Quarter.");
    const of = async (serves: string) => {
      const b = await bundleOf({ ...FACTS, "work/posting.md": request, "work/claims.md": claimsFile(claim("C1", serves)) });
      return claimsAnswers(b, "work/posting.md")!.points.filter((p) => p.state === "answered").map((p) => p.id);
    };
    for (const range of ["\u00a74.2 to \u00a74.3", "4.2 through to 4.3", "4.2 thru 4.3", "4.2 up to 4.3", "4.2 up to and including 4.3", "4.2 till 4.3", "4.2..4.3", "4.2--4.3", "4.2-4.3", "4.2\u20114.3", "4.2\u22124.3", "**4.2** to **4.3**", "4.2 to requirement 4.3", "requirements 4.2 to 4.9", "4.1 to 4.3", "4.0 to 4.3", "4.2 to 9"])
      expect(await of(`${range}.[^posting]`), range).toEqual([]);
    for (const quantity of ["pages open in 4.2 seconds", "4.3% of pages", "the launch is in Q3 of 2027", "\u20ac4.2 million", "Q3 2027"]) expect(await of(`${quantity}.[^posting]`), quantity).toEqual([]);
    expect(await of("4.2 and 4.3, and Q3 too.[^posting]")).toEqual(["4.2", "4.3", "Q3"]);
    expect(await of("requirement 4.2 - every address, and criterion 4.3.[^posting]")).toEqual(["4.2", "4.3"]);
  });

  it("a number belongs to the source footnoted after it", async () => {
    const other = fm(["type: reference", "date: 2026-05-01"], "- **Q1** Something else.\n- **Q2** And this.");
    const of = async (serves: string, path = "work/posting.md") => {
      const files = claimsFile(claim("C1", serves)).replace("sources:\n", "sources:\n  - { id: other, resource: other.md, x-animamesh-role: guidance }\n");
      const r = claimsAnswers(await bundleOf({ ...FACTS, "work/posting.md": POSTING, "work/other.md": other, "work/claims.md": files }), path)!;
      return { ids: r.points.filter((p) => p.state === "answered").map((p) => p.id), notes: r.notes.join("\n") };
    };
    const two = "Q1 of the posting,[^posting] and Q2 of the other.[^other]";
    expect((await of(two)).ids).toEqual(["Q1"]);
    expect((await of(two, "work/other.md")).ids).toEqual(["Q2"]);
    // A number the other file does not use can only be this one's: a review that lists Q1 to Q9 takes nothing from 4.4.
    expect((await of("Q3 and Q4.")).ids).toEqual(["Q3", "Q4"]);
    expect((await of("Q1 of the other,[^other] and Q3.")).ids).toEqual(["Q3"]);
    // Only in a plain list: in a sentence such a number may say the opposite (a reviewer, on this very rule).
    for (const serves of ["Q3 of the posting.[^posting] It does not cover Q4.", "Q3.[^posting] The answer to Q4 is in Priya's claims.", "Q3,[^posting] and Q2 of the other[^other] under its rule Q4."]) expect((await of(serves)).ids, serves).toEqual(["Q3"]);
    expect(await of("none directly; the answer to Q4 is in Priya's claims.")).toEqual({ ids: [], notes: expect.stringContaining("serves Q4 and does not say of which source") });
    // With two numbered requests and no footnote, nobody can say whose Q1 it is.
    expect(await of("Q1.")).toEqual({ ids: [], notes: expect.stringContaining("does not say of which source") });
    expect(await of("Q1,[^posting] and Q2.")).toEqual({ ids: ["Q1"], notes: expect.stringContaining("serves Q2 and does not say of which source") });
  });

  it("a line that names each point is read whole, however it calls them", async () => {
    const posting = fm(["type: reference", "date: 2026-05-01", 'x-animamesh-points: ["4.1", "4.2", "4.3"]'], "- **4.1** One.\n- **4.2** Two.\n- **4.3** Three.");
    const of = async (serves: string) => claimsAnswers(await job({ "work/posting.md": posting, "work/claims.md": claimsFile(claim("C1", serves)) }), "work/posting.md", ["work/letter.md"])!.points.filter((p) => p.state === "answered").map((p) => p.id);
    for (const serves of ["Req. 4.1 and 4.2", "No. 4.1 and no. 4.2", "Reqs. 4.1, 4.2", "Sub-section 4.1 and 4.2", "RFP-2027-031 4.1 and 4.2", "4.1 and contributes to 4.2", "4.1 in addition to 4.2", "4.1 + 4.2", "4.1 of the RFP. 4.2 as well"]) expect(await of(`${serves}.[^posting]`), serves).toEqual(["4.1", "4.2"]);
  });

  it("a retired claim, and a claim with nothing under it but the request, answer nothing", async () => {
    const retired = claim("C1", "Q1.[^posting]").replace("\n\n- Evidence", "\n\nRetired: 2026-05-03, no longer true.\n\n- Evidence");
    const r = claimsAnswers(await job({ "work/claims.md": claimsFile(retired) }), "work/posting.md", ["work/letter.md"])!;
    expect(r.points[0]!.state).toBe("open");
    expect(r.notes.join("\n")).toContain("C1 in work/claims.md is retired");
    // Written under the claim, as the skill's page on upkeep says to, and in the other ways people write it.
    for (const line of ["Retired: 2026-05-03, no longer true.", "**Retired 2026-05-03:** no longer true.", "- **Retired** 2026-05-03: no longer true.", "- Retired: 2026-05-03, no longer true.", "- **Retired (2026-05-03):** no longer true.", "- Status: retired 2026-05-03, no longer true."]) {
      const after = claimsAnswers(await job({ "work/claims.md": claimsFile(`${claim("C1", "Q1.[^posting]")}\n${line}\n`) }), "work/posting.md", ["work/letter.md"])!;
      expect(after.points[0]!.state, line).toBe("open");
    }
    expect(states(await job({ "work/claims.md": claimsFile(claim("C1", "Q1.[^posting]", "they ask for it.[^posting]")) }), "work/letter.md")).toMatchObject({ Q1: "unsupported" });
  });

  it("a leaving-out for another output, on a claims file this one never cites, is not this one's", async () => {
    const elsewhere = claimsFile(claim("D1", "the ask.[^ask]"), ', x-animamesh-left-out: [{ point: Q4, by: human:ada, why: "not for that job" }]');
    expect(states(await job({ "work/claims-2.md": elsewhere }), "work/letter.md")).toMatchObject({ Q4: "open" });
  });

  it("an output that cannot be read is never passed over: exit 2, by name", async () => {
    const good = letter("C1, C2", ', x-animamesh-left-out: [{ point: Q3, by: human:ada, why: "a" }, { point: Q4, by: human:ada, why: "b" }]');
    for (const [name, text] of [["broken yaml", good.replace("type: note", "type: [note")], ["no type", good.replace("type: note\n", "")], ["no front matter", "Dear kitchen."]] as const) {
      const b = await job({ "work/letter.md": good, "work/second.md": text });
      const r = await cli("okf", "claims", "answers", "work/posting.md", "work/letter.md", "work/second.md", "--instance", b.root);
      expect(r.code, `${name}: ${r.out}`).toBe(2);
      expect(r.out, name).toContain("no concept at work/second.md");
      expect(claimsAnswers(b, "work/posting.md", ["work/letter.md", "work/second.md"]), name).toBeNull();
    }
    expect((await cli("okf", "claims", "answers", "work/posting.md", "index.md", "--instance", (await job()).root)).code).toBe(2);
  });

  it("what it could not count keeps it from passing", async () => {
    // What the hint prints is not what somebody decided.
    const pasted = await job({ "work/letter.md": letter("C1, C2", ", x-animamesh-left-out: [{ point: Q3, by: 'human:<id>', why: 'on request' }, { point: Q4, by: human:ada, why: '...' }]") });
    expect((await cli("okf", "claims", "answers", "work/posting.md", "work/letter.md", "--instance", pasted.root)).code).toBe(1);
    const all = letter("C1, C2", ', x-animamesh-left-out: [{ point: Q3, by: human:ada, why: "a" }, { point: Q4, by: human:ada, why: "b" }]');
    for (const [extra, said] of [["- **5** Are you free in May?", "opens with a number"], ["- **Q2** Another one.", "more than one point Q2"]] as const) {
      const b = await job({ "work/posting.md": `${POSTING.trimEnd()}\n${extra}\n`, "work/letter.md": all });
      const r = await cli("okf", "claims", "answers", "work/posting.md", "work/letter.md", "--instance", b.root);
      expect(r.code, r.out).toBe(2);
      expect(r.out).toContain(said);
      expect(r.out).toContain("CANNOT TELL");
      expect(r.out).not.toContain("PASS");
    }
    // The way out is printed, and it works: name the points, and the other number is a note.
    const stuck = await job({ "work/posting.md": `${POSTING.trimEnd()}\n\n1. Send it by post.\n`, "work/letter.md": all });
    const said = await cli("okf", "claims", "answers", "work/posting.md", "work/letter.md", "--instance", stuck.root);
    expect(said.code).toBe(2);
    expect(said.out).toContain('`x-animamesh-points: ["Q1", "Q2", "Q3", "Q4"]`');
    const settled = await job({ "work/posting.md": `${POSTING.trimEnd()}\n\n1. Send it by post.\n`.replace("type: reference", 'type: reference\nx-animamesh-points: ["Q1", "Q2", "Q3", "Q4"]'), "work/letter.md": all });
    const passed = await cli("okf", "claims", "answers", "work/posting.md", "work/letter.md", "--instance", settled.root);
    expect(passed.code, passed.out).toBe(0);
    expect(passed.out).toContain("PASS - no point was missed. This reads");
    expect(passed.out).toContain("not on the request's list of points, and not counted: a list numbered 1");
    // With no output named it is a work list: it never says that nothing was missed.
    const listed = await cli("okf", "claims", "answers", "work/posting.md", "--instance", (await job({ "work/letter.md": all })).root);
    expect(listed.out).not.toContain("PASS");
  });

  it("a long request costs its length too", () => {
    const t0 = performance.now();
    const read = (body: string, fields: Record<string, unknown> = {}) => readRequest({ relPath: "r.md", path: "r.md", frontmatter: { type: "reference", ...fields }, body } as unknown as Parameters<typeof readRequest>[0]);
    const many = Array.from({ length: 20_000 }, (_, i) => `Q${i + 1}`);
    expect(read(many.map((id) => `- **${id}** One.`).join("\n"), { "x-animamesh-points": many }).points).toHaveLength(20_000);
    read(`- **4.1** One.\nwords${"[^a]".repeat(40_000)}\nmore`);
    read(`- **4.1** One.\n${"and one more line\n".repeat(40_000)}`);
    read(`- **4.1** One | two\n${" ".repeat(40_000)}x`);
    read(`| No | Ask |\n|---|---|\n${"| 4.1 | One |\n".repeat(130_000)}`);
    expect(performance.now() - t0).toBeLessThan(6_000);
  }, 60_000);

  it("long and hostile lines cost their length", async () => {
    const t0 = performance.now();
    for (const line of ["[^".repeat(100_000), "**".repeat(100_000), "4.1".repeat(60_000), `- **${"A-".repeat(60_000)}`, "<!--".repeat(50_000), "4.1 to ".repeat(40_000), "> ".repeat(80_000), `4.1${"(a)".repeat(50_000)}`]) {
      const b = await bundleOf({ ...FACTS, "work/posting.md": fm(["type: reference", "date: 2026-05-01"], `- **4.1** ${line}\n${line}`), "work/claims.md": claimsFile(claim("C1", `4.1 ${line}[^posting]`)) });
      claimsAnswers(b, "work/posting.md");
      claimsAnswers(await bundleOf({ ...FACTS, "work/posting.md": fm(["type: reference", "date: 2026-05-01"], "- **4.1** One."), "work/claims.md": claimsFile(claim("C1", "none of it.[^ask]")), "work/letter.md": `${letter("C1")}\n${line} C1\n${"C1 ".repeat(30_000)}4.1` }), "work/posting.md", ["work/letter.md"]);
    }
    expect(performance.now() - t0).toBeLessThan(6_000);
  }, 60_000);

  it("an output that does not say which claims it took, and a claims file with no sections, are said and not guessed", async () => {
    const r = claimsAnswers(await job({ "work/letter.md": letter("") }), "work/posting.md", ["work/letter.md"])!;
    expect(r.points[0]!.state).toBe("not-taken");
    expect(r.notes).toEqual(["work/letter.md cites work/claims.md and does not say which claims it took (x-animamesh-claims): none of them is counted"]);
    const old = claimsAnswers(await job({ "work/claims.md": claimsFile("1. **Ran a kitchen.** Seven years.[^kitchen]") }), "work/posting.md")!;
    expect(old.notes[0]).toContain("has no claim sections");
  });

  it("the command: 0 when nothing was missed, 1 when a point is open, 2 when it could not tell", async () => {
    const open = await job();
    const bad = await cli("okf", "claims", "answers", "work/posting.md", "work/letter.md", "--instance", open.root);
    expect(bad.code).toBe(1);
    expect(bad.out).toContain("Q2  OPEN      A food safety certificate.\n                C2 would answer it, and letter.md does not take it");
    expect(bad.out).toContain("1 of 4 answered, 0 left out on purpose, 3 open\nFAIL - ");
    const whole = await job({ "work/letter.md": letter("C1, C2", ', x-animamesh-left-out: [{ point: Q3, by: human:ada, why: "on request" }, { point: Q4, by: human:ada, why: "on the phone" }]') });
    const good = await cli("okf", "claims", "answers", "bundle/work/posting.md", "/work/letter.md", "--instance", whole.root);
    expect(good.code, good.out).toBe(0);
    expect(good.out).toContain("2 of 4 answered, 2 left out on purpose, 0 open\nPASS - no point was missed of the 4 this could read (the request does not name its points itself: `x-animamesh-points`).");
    expect(good.out).toContain("whether each one really answers it is the review step's call");
    const none = await cli("okf", "claims", "answers", "facts/kitchen.md", "--instance", whole.root);
    expect(none.code).toBe(2);
    expect(none.out).toContain("NOTHING TO COUNT");
    expect((await cli("okf", "claims", "answers", "work/posting.md", "work/nope.md", "--instance", whole.root)).code).toBe(2);
    expect((await cli("okf", "claims", "answers", "--instance", whole.root)).code).toBe(2);
    const json = JSON.parse((await cli("okf", "claims", "answers", "work/posting.md", "work/letter.md", "--instance", open.root, "--json")).out);
    expect(json).toMatchObject({ schema: "anima-mesh/claims-answers@1", path: "work/posting.md", title: "The posting", outputs: ["work/letter.md"] });
    expect(json.points[1]).toMatchObject({ id: "Q2", state: "not-taken", claims: [{ id: "C2", file: "work/claims.md", tier: "sourced", takenBy: [] }] });
  });

  it("the plan names a request the claims serve, and how much of it nothing answers yet", async () => {
    const b = await job();
    expect(claimsPlan(b).requests).toEqual([{ path: "work/posting.md", points: 4, open: 2 }]);
    expect((await cli("okf", "claims", "plan", "--instance", b.root)).out).toContain("  work/posting.md: 4 point(s), 2 that nothing answers yet");
    // What it could not count is said in the plan too.
    const more = await job({ "work/posting.md": `${POSTING.trimEnd()}\n- **5** Are you free in May?\n` });
    expect(claimsPlan(more).requests).toEqual([{ path: "work/posting.md", points: 4, open: 2, uncounted: 1 }]);
    expect((await cli("okf", "claims", "plan", "--instance", more.root)).out).toContain("and 1 thing(s) in the request it could not count, so this is not the whole of it");
    // A cited file with numbers in it that no claim serves is not a request.
    expect(claimsPlan(await job({ "work/claims.md": claimsFile(claim("C1", "the ask.[^ask]")) })).requests).toEqual([]);
  });
});

describe("the samples answer what was asked", () => {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  it("the proposal: eleven points answered, and the twelfth left out by Priya, by name", async () => {
    const b = await loadBundle(path.join(ROOT, "docs/sample-brain-proposal/bundle"));
    const at = "pursuits/2026-larkmoor-website/";
    const outputs = b.concepts.map((c) => c.relPath).filter((p) => p === `${at}proposal.md` || p.startsWith(`${at}section-`));
    const r = claimsAnswers(b, `${at}rfp.md`, outputs)!;
    expect(outputs).toHaveLength(7);
    expect(openPoints(r)).toEqual([]);
    expect(r.points.filter((p) => p.state === "answered")).toHaveLength(11);
    expect(r.points.find((p) => p.state === "left-out")).toMatchObject({ id: "4.7", leftOut: { by: "human:priya" } });
  });
  it("the household: the note to the preparer answers all four lines of the checklist", async () => {
    const b = await loadBundle(path.join(ROOT, "docs/sample-brain-household/bundle"));
    const r = claimsAnswers(b, "taxes/2025/preparer-checklist.md", ["taxes/2025/note-to-preparer.md"])!;
    expect(r.points.map((p) => [p.id, p.state, p.claims.map((x) => x.id)])).toEqual([["L1", "answered", ["T1"]], ["L2", "answered", ["T2"]], ["L3", "answered", ["T3"]], ["L4", "answered", ["T4"]]]);
  });
});
