import { COLORS, apply, esc, fmtDuration, initialState, play, progress, replayUrl, simDate, fileName } from "./common.js";

let state = null;
let status = { mode: "loading" };
const $ = (id) => document.getElementById(id);

function laneHtml(p) {
  return `
  <article class="lane" id="lane-${p.id}" style="--c:${COLORS[p.id]}">
    <div class="lane-head">
      <div class="avatar">${esc(p.first[0])}</div>
      <div>
        <div class="name">${esc(p.name)}</div>
        <div class="muted small">${esc(p.job)} · agent ${esc(p.agent)}</div>
      </div>
      <div class="badges" id="badges-${p.id}"></div>
    </div>
    <div class="activity" id="act-${p.id}"></div>
    <div class="file muted small">${esc(p.claimsFile)}</div>
    <div class="chips" id="chips-${p.id}"></div>
    <div class="refusals" id="ref-${p.id}"></div>
  </article>`;
}

function setup(meta, runs, name) {
  state = initialState(meta);
  $("runs").innerHTML = runs.length
    ? runs.map((r) => `<option value="${esc(r.name)}"${r.name === name ? " selected" : ""}>${esc(r.label)} · ${esc(r.mode)}${r.finished ? (r.passed ? " · pass" : " · FAIL") : " · running"}</option>`).join("")
    : `<option>no runs yet: pnpm mesh-harness run</option>`;
  $("runs").onchange = () => (location.search = `?run=${encodeURIComponent($("runs").value)}`);
  $("replay").onclick = () => {
    const speed = $("speed").value;
    const t0 = Date.now() + 500;
    location.href = replayUrl("/", name, speed, t0);
  };
  const params = new URLSearchParams(location.search);
  if (params.get("speed")) $("speed").value = params.get("speed");
  const proposal = new URL("/proposal", location.href);
  proposal.search = location.search || `?run=${encodeURIComponent(name ?? "")}`;
  $("open-proposal").href = proposal.toString();
  $("lanes").innerHTML =
    meta.people.map(laneHtml).join("") +
    `<article class="lane editor" id="lane-editor" style="--c:${COLORS.editor}">
      <div class="lane-head">
        <div class="avatar">E</div>
        <div><div class="name">The team brain</div><div class="muted small">fernhill-pursuits · editor agent</div></div>
        <div class="badges" id="badges-editor"></div>
      </div>
      <div class="activity" id="act-editor"></div>
      <div class="team-counts" id="team-counts"></div>
      <div class="chips" id="chips-editor"></div>
    </article>`;
  $("stepper").innerHTML = state.phases.map((ph) => `<li data-phase="${ph}"><span class="dot"></span><span>${esc(ph)}</span></li>`).join("");
  render();
}

function pop(el) {
  el.classList.remove("pop");
  void el.offsetWidth;
  el.classList.add("pop");
}

function renderLane(p, animate, changed) {
  const act = $(`act-${p.id}`);
  act.innerHTML = p.busy ? `${esc(p.activity)}<span class="dots"><i></i><i></i><i></i></span>` : esc(p.activity);
  act.classList.toggle("busy", p.busy);
  const chips = $(`chips-${p.id}`);
  const html = p.claims
    .map((c) => `<span class="chip ${c.status}" title="${esc(c.text)}">${esc(c.id)}${c.status === "signed" ? " ✓" : ""}</span>`)
    .join("");
  if (chips.innerHTML !== html) {
    chips.innerHTML = html;
    if (animate) chips.querySelectorAll(".chip").forEach((el, i) => { el.style.animationDelay = `${i * 90}ms`; el.classList.add("land"); });
  }
  const b = [];
  if (p.reviewed) b.push(`<span class="badge soft">reviewed ${esc(state.people[p.reviewed].first)}</span>`);
  if (p.answered) b.push(`<span class="badge soft">${esc(p.answered)}</span>`);
  if (p.signed) b.push(`<span class="badge ok">signed</span>`);
  $(`badges-${p.id}`).innerHTML = b.join("");
  $(`ref-${p.id}`).innerHTML = p.refused.map((r) => `<span class="chip refused" title="${esc(r.reason)}">✕ ${esc(r.what)}</span>`).join("");
  if (animate && changed) pop($(`lane-${p.id}`));
}

function render(evt, animate = false) {
  if (!state) return;
  const s = state;
  for (const p of Object.values(s.people)) renderLane(p, animate, evt && (evt.who === p.id));
  const ed = $("act-editor");
  ed.innerHTML = s.editor.busy ? `${esc(s.editor.activity)}<span class="dots"><i></i><i></i><i></i></span>` : esc(s.editor.activity);
  ed.classList.toggle("busy", s.editor.busy);
  const files = Object.keys(s.files);
  $("team-counts").innerHTML = `
    <div><b>${files.length}</b><span>files contributed</span></div>
    <div><b>${s.copies}</b><span>evidence copies</span></div>
    <div><b>${s.refusedCount}</b><span>refused</span></div>`;
  const eb = [];
  if (s.files[`${s.meta.pursuit}/proposal.md`]) eb.push(`<span class="badge ok">proposal in</span>`);
  if (s.fact) eb.push(`<span class="badge warn">fact changed</span>`);
  if (s.send) eb.push(s.send.held ? `<span class="badge lock">🔒 held at gate</span>` : `<span class="badge bad">sent!</span>`);
  $("badges-editor").innerHTML = eb.join("");
  $("chips-editor").innerHTML = files.map((f) => `<span class="chip file">${esc(fileName(f))}</span>`).join("");
  if (animate && evt && (evt.kind === "contribution" || evt.kind === "gate")) pop($("lane-editor"));

  const pr = progress(s);
  $("fill").style.width = `${(pr * 100).toFixed(1)}%`;
  $("bar").setAttribute("aria-valuenow", String(Math.round(pr * 100)));
  $("pct").textContent = `${Math.round(pr * 100)}%`;
  $("phase-label").textContent = s.final ? "Done" : s.phase ? s.meta.labels[s.phase] ?? s.phase : "Starting";
  $("clock").textContent = s.at ? `simulated: ${simDate(s.at)}` : "";
  $("spend").textContent = `$${(s.usd ?? 0).toFixed(2)}`;
  const idx = s.phases.indexOf(s.phase);
  document.querySelectorAll("#stepper li").forEach((li, i) => {
    li.classList.toggle("done", s.final ? true : i < idx);
    li.classList.toggle("now", !s.final && i === idx);
  });

  // Estimate: the time so far, over the share done (live: the wall clock; replay: the replay clock).
  let elapsed = 0;
  if (status.mode === "replay") elapsed = status.elapsed;
  else if (s.firstWall) elapsed = (status.mode === "live" ? Date.now() : s.lastWall) - s.firstWall;
  if (s.final) $("eta").textContent = `finished in ${fmtDuration(status.mode === "replay" ? status.elapsed : s.lastWall - s.firstWall)}`;
  else if (pr > 0.04 && elapsed > 0) $("eta").textContent = `about ${fmtDuration((elapsed * (1 - pr)) / pr)} left · ${fmtDuration(elapsed)} so far`;
  else $("eta").textContent = elapsed ? `${fmtDuration(elapsed)} so far` : "";

  if (s.final) {
    $("checks").classList.remove("hidden");
    const ok = s.final.checks.filter((c) => c.ok).length;
    $("checks-title").textContent = `Checks: ${ok} of ${s.final.checks.length} pass${s.final.judge ? ` · judge ${s.final.judge.total}/10` : ""}`;
    $("check-grid").innerHTML = s.final.checks
      .map((c, i) => `<div class="check ${c.ok ? "ok" : "bad"}" style="animation-delay:${animate ? i * 70 : 0}ms" title="${esc(c.detail)}"><b>${c.ok ? "✓" : "✕"}</b><span>${esc(c.title)}</span></div>`)
      .join("");
  }
}

function addFeed(item, animate) {
  const li = document.createElement("li");
  li.className = `card ${item.kind}${animate ? " slide" : ""}`;
  li.style.setProperty("--c", COLORS[item.who] ?? "#8892a6");
  li.innerHTML = `${item.kind === "phase" ? "" : `<span class="when">${esc(simDate(state.at))}</span>`}<span class="text">${esc(item.text)}</span>${
    item.chips ? `<span class="chips inline">${item.chips.map((c) => `<span class="chip new">${esc(c)}</span>`).join("")}</span>` : ""
  }`;
  const feed = $("feed");
  feed.prepend(li);
  while (feed.children.length > 40) feed.lastChild.remove();
}

play({
  onMeta: setup,
  onEvent: (e, animate) => {
    const item = apply(state, e);
    if (item) addFeed(item, animate);
    render(e, animate);
  },
  onStatus: (st) => {
    status = st;
    const m = $("mode");
    m.textContent = st.mode === "replay" ? `replay ${st.speed}x` : st.mode === "live" ? "live" : st.mode === "finished" ? "finished" : "no runs";
    m.className = `badge ${st.mode}`;
    render();
  },
});

// Keep the estimate moving between events while live.
setInterval(() => status.mode === "live" && render(), 1000);
