// What the talk's terminals show. Every word comes out of something that
// was recorded or printed: the turns of a run played by models
// (data/real-run.json), the output of the engine's own commands on the run
// on the screen, and the records in its brains (server.ts, /api/under).
// A passage is named by how it starts and how it ends and is cut out of its
// source; a cut in the middle shows as "...". Nothing is written here.

/** A paragraph broken over lines in its file, on one line: the window wraps it. */
const flow = (text) => text.replace(/([^\n])\n(?![\n#-]|\s+-)\s*/g, "$1 ");

/** The passages of a text, each from its first words to its last, with "..." where something is left out. */
export function cut(source, ...parts) {
  const text = flow(source);
  let at = 0;
  let out = "";
  for (const [from, to] of parts) {
    const i = text.indexOf(from, at);
    if (i < 0) throw new Error(`not in the text: ${from}`);
    const j = text.indexOf(to, i);
    if (j < 0) throw new Error(`not in the text after "${from}": ${to}`);
    const between = text.slice(at, i);
    if (out) out += between.trim() ? (between.includes("\n") ? "\n...\n" : " ... ") : between;
    out += text.slice(i, j + to.length);
    at = j + to.length;
  }
  return out;
}

/** Whole lines of a command's output, one per pattern in order, with "..." for the lines between. */
export function linesOf(out, ...patterns) {
  const all = out.split("\n");
  const kept = [];
  let at = 0;
  for (const p of patterns) {
    const i = all.findIndex((l, k) => k >= at && l.includes(p));
    if (i < 0) throw new Error(`no line with ${p}`);
    if (i > at) kept.push(`${/^ */.exec(all[i])[0]}...`);
    kept.push(all[i]);
    at = i + 1;
  }
  return kept.join("\n");
}

/** Everything the terminals show, by scene. */
export function underText({ real, shell, files }) {
  const turn = (n) => real.turns[n].text;
  const seconds = (a, b) => real.turns[b].second - real.turns[a].second;
  const claims = real.files["approach-claims.md"];
  return {
    model: real.model,
    prompt: {
      cmd: shell.prompt.cmd,
      top: cut(shell.prompt.out, ["You are \"Kit", "one person's life."]),
      all: shell.prompt.out,
      never: cut(shell.prompt.out, ["**Never use them", "anything meant for the team."]),
      shape: cut(shell.prompt.out, ["**A claims file**", "one section per claim:"], ["## A1.", "it answers.[^rfp]"]),
    },
    ask: {
      ask: cut(turn(14), ["ask_agent: Draft", "RFP 2026-14 response."], ["One claim per section", "the part of the RFP it serves."], ["If a claim has no record", "or leave it out."]),
      reply: cut(turn(16), ["1 draft(s)", "approach-claims.md"], ["- **Components:**", "no record says whether it does."]),
      took: seconds(14, 16),
    },
    file: {
      path: "approach-claims.md",
      title: cut(claims.A2, ["## A2.", "engineering hours."]),
      evidence: cut(claims.A2, ["- Evidence:", "24 hours a component."], ["[^build]", "[^build]"]),
      argument: cut(claims.A2, ["- Argument:", "like Port Wren's"]),
      limits: cut(claims.A2, ["- Limits:", "has no record."]),
      source: claims.source,
      record: "evidence/tomas/port-wren-2025-build-log.md",
      log: cut(files.buildLog, ["generated:", "human:tomas"], ["# Port Wren", "took 110."], ["By kind of component", "84 hours."]),
      sheet: cut(files.buildLog, ["shared-drive:", ".xlsx"]),
    },
    review: {
      draft: cut(claims.A6, ["## A6.", "7,200 engineering hours"], ["- Limits:", "is not in the records."]),
      ask: cut(turn(56), ["ask_agent: Please review", "claim by claim"]),
      found: cut(turn(58), ["- **A6:**", "six of seven jobs late."]),
      record: cut(files.closeout, ["generated:", "human:priya"], ["The job was planned", "took 22."]),
      fixed: cut(turn(72), ["**Changes, per Nora's review:**", "**Changes, per Nora's review:**"], ["- **A6:**", "4,000 pages\"."]),
    },
    refuse: {
      no: turn(93),
      ask: cut(turn(95), ["ask_agent: The team brain refused", "Fix only that."]),
      fix: cut(turn(97), ["The footnote was the only break.", "re-sent the whole file."], ["- I renamed", "existing source `ask-3`"]),
      yes: turn(100),
      tries: [32, 33, 34, 35].map((n) => cut(turn(n), [turn(n).slice(0, 12), n === 32 ? "own brain" : n === 33 || n === 34 ? "does not share with the team" : "shares with the team"])),
    },
    trace: {
      cmd: shell.lineage.cmd,
      out: linesOf(shell.lineage.out, "deck.md - ", "qualifications-claims.md", "approach-claims.md", "port-wren-2025-build-log.md", "build-log-tomas.xlsx"),
    },
    flag: {
      cmd: shell.flagged.cmd,
      out: linesOf(shell.flagged.out, "review-of-client-claims.md", "larkmoor-open-requests.md", "flagged edge(s)"),
    },
  };
}
