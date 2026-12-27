import { COLORS, apply, esc, initialState, play, simDate } from "./common.js";
import { claimSections, describeSource, sourcesOf, withPills } from "./claims.js";

let openId = null;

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
      openId = a.dataset.id;
      renderClaims();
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

function claimDetail(p, sec, sources) {
  const people = state.people;
  const owners = [...new Set(Object.values(sources).map((r) => describeSource(r, people)).filter((d) => d.owner in people).map((d) => people[d.owner].first))];
  const cited = [...`${sec.evidence} ${sec.argument}`.matchAll(/\[\^([^\]]+)\]/g)].map((m) => m[1]);
  const records = [...new Set(cited)].map((id) => describeSource(sources[id], people)).filter((d) => d.owner !== "team");
  const trail = [
    `<span class="step">the proposal</span>`,
    `<span class="step claim">${esc(sec.id)} · ${esc(p.first)}'s claim</span>`,
    ...records.map((d) => `<span class="step rec" style="--c:${COLORS[d.owner] ?? "#8892a6"}">${esc(d.label)}<small>${esc(d.where)}</small></span>`),
  ].join('<span class="arrow">←</span>');
  const row = (k, v) => (v ? `<div class="part"><b>${k}</b><span>${withPills(v, sources, people, COLORS)}</span></div>` : "");
  return `<div class="detail">
    <div class="trail">${trail}</div>
    ${row("Evidence", sec.evidence)}${row("Argument", sec.argument)}${row("Limits", sec.limits)}${row("Serves", sec.serves)}
    <div class="signed-line">${p.signed ? `Signed by ${esc(p.first)}, ${esc(simDate(p.signedAt))}` : "Not signed yet"}${owners.length ? ` · rests on records from ${esc(owners.join(", "))}` : ""}</div>
  </div>`;
}

function renderClaims(evt, animate) {
  const s = state;
  $("claims-col").innerHTML = Object.values(s.people)
    .map((p) => {
      const content = s.files[`${s.meta.pursuit}/${p.claimsFile}`];
      const secs = content ? claimSections(content) : [];
      const sources = content ? sourcesOf(content) : {};
      const flagged = p.flagged;
      const status = flagged ? "flagged: a fact changed" : p.signed ? "signed" : p.claims.length ? (p.answered === "revised" ? "revised" : "in the team brain") : p.busy ? `${p.agent} is drafting` : "not in yet";
      return `<section class="claims-card${p.claims.length ? "" : " empty"}" style="--c:${COLORS[p.id]}">
        <header><span class="avatar sm">${esc(p.first[0])}</span><b>${esc(p.claimsFile)}</b><span class="badge ${flagged ? "warn" : p.signed ? "ok" : "soft"}">${esc(status)}</span></header>
        <ol>${p.claims
          .map((c) => {
            const sec = secs.find((x) => x.id === c.id);
            const open = openId === c.id && sec;
            return `<li id="claim-${esc(c.id)}" data-id="${esc(c.id)}" class="${c.status}${open ? " open" : ""}"><b>${esc(c.id)}</b> ${esc(c.text)}${open ? claimDetail(p, sec, sources) : ""}</li>`;
          })
          .join("")}</ol>
      </section>`;
    })
    .join("");
  $("claims-col").querySelectorAll("li[data-id]").forEach((li) =>
    li.addEventListener("click", () => {
      openId = openId === li.dataset.id ? null : li.dataset.id;
      renderClaims();
    }),
  );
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
  const behind = Object.values(state.people).filter((p) => p.flagged);
  if (behind.length) lines.push(`⚑ A fact changed after these claims were signed (${state.fact?.what}, ${state.fact?.was} to ${state.fact?.now}). Lineage flags ${behind.map((p) => `${p.first}'s claims`).join(" and ")} and what is built on them, until they are brought up to date.`);
  else if (state.fact?.contributed) lines.push(`A fact changed after the claims were signed (${state.fact.what}, ${state.fact.was} to ${state.fact.now}). Nothing is flagged now.`);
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
    m.textContent = st.mode === "replay" ? (st.paused ? "paused" : `replay ${st.speed}`) : st.mode;
    m.className = `badge ${st.mode}`;
  },
});
