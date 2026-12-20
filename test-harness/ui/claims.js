// Reading a claims file for the screen: each claim's Evidence, Argument,
// Limits and Serves, and what each footnote points at (whose record).

import { esc } from "./common.js";

/** Source id -> resource, from the frontmatter (inline or block YAML). */
export function sourcesOf(content) {
  const fm = /^---\n([\s\S]*?)\n---/.exec(String(content ?? ""))?.[1] ?? "";
  const out = {};
  const block = fm.split(/\n(?=\s*-\s)/);
  for (const item of block) {
    const id = /\bid:\s*["']?([\w.-]+)["']?/.exec(item)?.[1];
    const res = /\bresource:\s*(?:"([^"]*)"|'([^']*)'|([^,}\n]+))/.exec(item);
    if (id && res) out[id] = (res[1] ?? res[2] ?? res[3] ?? "").replace(/\s+/g, " ").trim();
  }
  return out;
}

/** The claim sections with their parts. */
export function claimSections(content) {
  const text = String(content ?? "").replace(/^---\n[\s\S]*?\n---\n/, "");
  const parts = text.split(/^(?=#{2,4}\s+[A-Z]\d+\.\s)/m).slice(1);
  return parts.map((part) => {
    const head = /^#{2,4}\s+([A-Z]\d+)\.\s+(.+)$/m.exec(part);
    const body = part.slice(head[0].length);
    const fields = { Evidence: "", Argument: "", Limits: "", Serves: "" };
    let current = null;
    for (const line of body.split("\n")) {
      const m = /^\s*-?\s*\**(Evidence|Argument|Limits|Serves)\**:\s*(.*)$/.exec(line);
      if (m) {
        current = m[1];
        fields[current] = m[2];
      } else if (current && line.trim() && !/^\s*-\s/.test(line)) {
        fields[current] += ` ${line.trim()}`;
      } else if (!line.trim()) {
        current = null;
      }
    }
    return { id: head[1], text: head[2].replace(/\[\^[^\]]+\]/g, "").trim(), evidence: fields.Evidence.trim(), argument: fields.Argument.trim(), limits: fields.Limits.trim(), serves: fields.Serves.trim() };
  });
}

/** Who a resource belongs to, in words, for the screen. */
export function describeSource(resource, people) {
  const ev = /evidence\/(\w+)\/([\w.-]+)\.md/.exec(resource ?? "");
  if (ev) {
    const p = people[ev[1]];
    return { owner: ev[1], label: ev[2].replace(/^\d{4}-\d{2}-\d{2}-/, "").replace(/-/g, " "), where: p ? `${p.first}'s brain, contributed as a copy` : "a member's record" };
  }
  if (/^(rfp|addendum|inventory)/.test(fileOf(resource))) return { owner: "team", label: fileOf(resource).replace(/\.md$/, "").replace(/-/g, " "), where: "the team brain: the client's request" };
  if (/decisions\//.test(resource ?? "")) return { owner: "team", label: "team decision", where: "the team brain" };
  return { owner: "words", label: String(resource ?? "").slice(0, 90), where: "in a person's own words" };
}

function fileOf(r) {
  return String(r ?? "").split("/").pop();
}

/** A claim part with its footnotes turned into pills naming whose record it is. */
export function withPills(text, sources, people, colors) {
  return esc(text).replace(/\[\^([^\]]+)\]/g, (_m, id) => {
    const d = describeSource(sources[id], people);
    return `<span class="pill" style="--c:${colors[d.owner] ?? "#8892a6"}" title="${esc(sources[id] ?? id)} · ${esc(d.where)}">${esc(d.label)}</span>`;
  });
}
