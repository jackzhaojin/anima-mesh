import { COLORS, apply, esc, initialState, play, simDate } from "./common.js";

let state = null;
let shownProposal = null;
const $ = (id) => document.getElementById(id);

/** Just enough Markdown for a proposal: headings, paragraphs, lists, tables, emphasis, footnotes, claim markers. */
function inline(text, owners) {
  return esc(text)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[\^([^\]]+)\]/g, '<sup class="fn">$1</sup>')
    .replace(/\(((?:[A-Z]\d+)(?:\s*,\s*[A-Z]\d+)*)\)/g, (_m, ids) =>
      `(${ids
        .split(/\s*,\s*/)
        .map((id) => `<a href="#claim-${id}" class="marker" data-id="${id}" style="--c:${COLORS[owners[id[0]]] ?? "#999"}">${id}</a>`)
        .join(", ")})`,
    );
}

function markdown(md, owners) {
  const body = md.replace(/^---\n[\s\S]*?\n---\n/, "");
  const lines = body.split("\n");
  const out = [];
  let para = [];
  let list = null;
  let table = null;
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join(" "), owners)}</p>`);
    para = [];
    if (list) out.push(`<ul>${list.map((l) => `<li>${inline(l, owners)}</li>`).join("")}</ul>`);
    list = null;
    if (table) {
      const rows = table.filter((r) => !/^\|\s*-/.test(r)).map((r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
      out.push(`<table>${rows.map((r, i) => `<tr>${r.map((c) => (i ? `<td>${inline(c, owners)}</td>` : `<th>${inline(c, owners)}</th>`)).join("")}</tr>`).join("")}</table>`);
    }
    table = null;
  };
  for (const line of lines) {
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      out.push(`<h${h[1].length + 1}>${inline(h[2], owners)}</h${h[1].length + 1}>`);
    } else if (/^\[\^[^\]]+\]:/.test(line)) {
      flush();
      out.push(`<p class="footnote">${inline(line, owners)}</p>`);
    } else if (/^\s*[-*]\s+/.test(line)) {
      if (para.length) { out.push(`<p>${inline(para.join(" "), owners)}</p>`); para = []; }
      (list ??= []).push(line.replace(/^\s*[-*]\s+/, ""));
    } else if (/^\|/.test(line)) {
      (table ??= []).push(line);
    } else if (!line.trim()) {
      flush();
    } else if (list && /^\s+/.test(line)) {
      list[list.length - 1] += ` ${line.trim()}`;
    } else {
      para.push(line.trim());
    }
  }
  flush();
  return out.join("\n");
}

function skeleton() {
  const s = state;
  const byLetter = {};
  for (const p of Object.values(s.people)) byLetter[p.letter] = p;
  return `
    <h1 class="ghost-title">Proposal to Larkmoor: rebuilding the website</h1>
    <p class="muted">Not written yet. The editor writes it once the three claims files are in and signed, from those claims only. What each section will rest on:</p>
    ${s.meta.sections
      .map((sec) => {
        const p = byLetter[sec.from];
        const claims = p?.claims ?? [];
        return `<section class="ghost" style="--c:${COLORS[p?.id] ?? "#999"}">
          <h2>${esc(sec.id)} ${esc(sec.title)}</h2>
          <div class="ghost-lines"><i></i><i></i><i></i></div>
          <div class="small muted">from ${esc(p?.first ?? "?")}'s claims: ${claims.length ? claims.map((c) => `<span class="chip ${c.status}">${esc(c.id)}</span>`).join(" ") : "not in yet"}</div>
        </section>`;
      })
      .join("")}`;
}

function renderPaper(animate) {
  const s = state;
  const owners = {};
  for (const p of Object.values(s.people)) owners[p.letter] = p.id;
  const proposal = s.files[`${s.meta.pursuit}/proposal.md`];
  const paper = $("paper");
  if (!proposal) {
    paper.innerHTML = skeleton();
    paper.classList.remove("written");
    return;
  }
  if (proposal === shownProposal) return;
  shownProposal = proposal;
  paper.innerHTML = markdown(proposal, owners);
  paper.classList.add("written");
  if (animate) [...paper.children].forEach((el, i) => { el.style.animationDelay = `${Math.min(i, 40) * 120}ms`; el.classList.add("reveal"); });
  paper.querySelectorAll(".marker").forEach((a) =>
    a.addEventListener("click", (ev) => {
      ev.preventDefault();
      const card = document.getElementById(`claim-${a.dataset.id}`);
      if (card) {
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        card.classList.remove("flash");
        void card.offsetWidth;
        card.classList.add("flash");
      }
    }),
  );
}

function renderClaims(evt, animate) {
  const s = state;
  $("claims-col").innerHTML = Object.values(s.people)
    .map((p) => {
      const flagged = state.fact?.contributed && p.id === "nora";
      const status = flagged ? "flagged: a fact changed" : p.signed ? "signed" : p.claims.length ? (p.answered === "revised" ? "revised" : "in the team brain") : p.busy ? `${p.agent} is drafting` : "not in yet";
      return `<section class="claims-card${p.claims.length ? "" : " empty"}" style="--c:${COLORS[p.id]}">
        <header><span class="avatar sm">${esc(p.first[0])}</span><b>${esc(p.claimsFile)}</b><span class="badge ${flagged ? "warn" : p.signed ? "ok" : "soft"}">${esc(status)}</span></header>
        <ol>${p.claims.map((c) => `<li id="claim-${esc(c.id)}" class="${c.status}"><b>${esc(c.id)}</b> ${esc(c.text)}</li>`).join("")}</ol>
      </section>`;
    })
    .join("");
  if (animate && evt?.kind === "contribution" && evt.data?.ok) {
    const p = s.people[evt.who];
    const card = p && [...document.querySelectorAll(".claims-card")][Object.keys(s.people).indexOf(p.id)];
    if (card) card.classList.add("pop");
  }
}

function render(evt, animate) {
  renderPaper(animate);
  renderClaims(evt, animate);
  $("clock").textContent = state.at ? `simulated: ${simDate(state.at)}` : "";
  const lines = [];
  if (state.fact) lines.push("⚑ A fact under Nora's claims changed (Larkmoor's open requests, 23 to 27). Lineage flags her claims and this proposal as built on it, until someone re-checks them.");
  if (state.send) lines.push(state.send.held ? "🔒 Priya tried to send it. Held at the gate: sending to a client needs a recorded approval." : "Sent without an approval.");
  const b = $("banner");
  b.className = lines.length ? "banner warn" : "banner hidden";
  b.innerHTML = lines.map((l) => `<div>${esc(l)}</div>`).join("");
  if (state.final) {
    const ok = state.final.checks.filter((c) => c.ok).length;
    $("sub").textContent = `${ok} of ${state.final.checks.length} checks pass. Click a marker like (C1) to see the claim it rests on.`;
  }
}

play({
  onMeta: (meta, _runs, name) => {
    state = initialState(meta);
    const progressUrl = new URL("/", location.href);
    progressUrl.search = location.search || `?run=${encodeURIComponent(name ?? "")}`;
    $("open-progress").href = progressUrl.toString();
    render();
  },
  onEvent: (e, animate) => {
    apply(state, e);
    render(e, animate);
  },
  onStatus: (st) => {
    const m = $("mode");
    m.textContent = st.mode === "replay" ? `replay ${st.speed}x` : st.mode;
    m.className = `badge ${st.mode}`;
  },
});
