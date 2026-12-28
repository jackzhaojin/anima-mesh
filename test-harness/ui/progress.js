import { COLORS, apply, esc, fmtDuration, initialState, play, progress, replayUrl, simDate, fileName } from "./common.js";

let state = null;
let status = { mode: "loading" };
const $ = (id) => document.getElementById(id);

/**
 * Write html into an element only when it differs from what was last
 * written there; true when it wrote. The comparison is with our own
 * string, never with el.innerHTML: the browser gives that back spelled
 * its own way (an apostrophe is ' there and &#39; in ours), so anything
 * with an apostrophe or a quote never matched and was written again on
 * every tick, and its entrance animation started over before it showed.
 */
const written = new WeakMap();
function put(el, html) {
  if (written.get(el) === html) return false;
  written.set(el, html);
  el.innerHTML = html;
  return true;
}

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
    <div class="talk" id="talk-${p.id}"></div>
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
  $("go-wrap").innerHTML = (meta.go ?? [])
    .map((m) => `<button type="button" class="go" data-mode="${esc(m)}">Go${m === "ai" ? " (real models)" : " (scripted)"}</button>`)
    .join("");
  $("go-wrap").querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", async () => {
      b.disabled = true;
      const r = await fetch(`/api/go?mode=${b.dataset.mode}`, { method: "POST" });
      const j = await r.json();
      if (j.run) location.href = `/?run=${encodeURIComponent(j.run)}`;
      else {
        b.disabled = false;
        b.textContent = j.error ?? "could not start";
      }
    }),
  );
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
  put(act, p.busy ? `${esc(p.activity)}<span class="dots"><i></i><i></i><i></i></span>` : esc(p.activity));
  act.classList.toggle("busy", p.busy);
  const talk = $(`talk-${p.id}`);
  const t = [];
  if (p.lastAsk?.text) t.push(`<div class="bubble me"><b>${esc(p.first)} → ${esc(p.lastAsk.to)}</b>${esc(p.lastAsk.text.length > 180 ? p.lastAsk.text.slice(0, 177) + "..." : p.lastAsk.text)}</div>`);
  if (p.lastReply) t.push(`<div class="bubble agent"><b>${esc(p.agent)}</b>${esc(p.lastReply)}</div>`);
  put(talk, t.join(""));
  const chips = $(`chips-${p.id}`);
  const html = p.claims
    .map((c) => `<span class="chip ${c.status}" title="${esc(c.text)}">${esc(c.id)}${c.status === "signed" ? " ✓" : ""}</span>`)
    .join("");
  if (put(chips, html)) {
    if (animate) chips.querySelectorAll(".chip").forEach((el, i) => { el.style.animationDelay = `${i * 90}ms`; el.classList.add("land"); });
  }
  const b = [];
  if (p.reviewed) b.push(`<span class="badge soft">reviewed ${esc(state.people[p.reviewed].first)}</span>`);
  if (p.answered) b.push(`<span class="badge soft">${esc(p.answered)}</span>`);
  if (p.signed) b.push(`<span class="badge ok">signed</span>`);
  put($(`badges-${p.id}`), b.join(""));
  put($(`ref-${p.id}`), p.refused.map((r) => `<span class="chip refused" title="${esc(r.reason)}">✕ ${esc(r.what)}</span>`).join(""));
  if (animate && changed) pop($(`lane-${p.id}`));
}

function render(evt, animate = false) {
  if (!state) return;
  const s = state;
  for (const p of Object.values(s.people)) renderLane(p, animate, evt && (evt.who === p.id));
  const ed = $("act-editor");
  put(ed, s.editor.busy ? `${esc(s.editor.activity)}<span class="dots"><i></i><i></i><i></i></span>` : esc(s.editor.activity));
  ed.classList.toggle("busy", s.editor.busy);
  const files = Object.keys(s.files);
  put($("team-counts"), `
    <div><b>${files.length}</b><span>files contributed</span></div>
    <div><b>${s.copies}</b><span>evidence copies</span></div>
    <div><b>${s.refusedCount}</b><span>refused</span></div>`);
  const eb = [];
  if (s.files[`${s.meta.pursuit}/proposal.md`]) eb.push(`<span class="badge ok">proposal in</span>`);
  if (s.fact) eb.push(`<span class="badge warn">fact changed</span>`);
  if (s.send) eb.push(s.send.held ? `<span class="badge lock">🔒 held at gate</span>` : `<span class="badge bad">sent!</span>`);
  put($("badges-editor"), eb.join(""));
  put($("chips-editor"), files.map((f) => `<span class="chip file">${esc(fileName(f))}</span>`).join(""));
  if (animate && evt && (evt.kind === "contribution" || evt.kind === "gate")) pop($("lane-editor"));

  const pr = progress(s);
  $("fill").style.width = `${(pr * 100).toFixed(1)}%`;
  $("bar").setAttribute("aria-valuenow", String(Math.round(pr * 100)));
  $("pct").textContent = `${Math.round(pr * 100)}%`;
  $("phase-label").textContent = s.final ? "Done" : s.phase ? s.meta.labels[s.phase] ?? s.phase : "Starting";
  $("clock").textContent = s.at ? `simulated: ${simDate(s.at)}` : "";
  // On a subscription the dollars say how big the run is: nobody is charged them.
  $("spend").textContent = `$${(s.usd ?? 0).toFixed(2)}${s.start?.paidFrom === "plan" ? " at API prices, paid by the plan" : ""}`;
  const real = s.start?.mode === "ai";
  $("who").textContent = s.start ? (real ? `Each person and each agent: a real ${s.start.model} call` : "Scripted people and agents (no model): the engine path is real") : "";
  $("who").className = `badge ${real ? "ok" : "soft"}`;
  const idx = s.phases.indexOf(s.phase);
  document.querySelectorAll("#stepper li").forEach((li, i) => {
    li.classList.toggle("done", s.final ? true : i < idx);
    li.classList.toggle("now", !s.final && i === idx);
  });

  // Time left. A replay knows its own length; a live run estimates from the time so far over the share done.
  let elapsed = 0;
  if (status.mode === "replay") elapsed = status.elapsed;
  else if (s.firstWall) elapsed = (status.mode === "live" ? Date.now() : s.lastWall) - s.firstWall;
  if (s.final) $("eta").textContent = `finished in ${fmtDuration(status.mode === "replay" ? status.elapsed : s.lastWall - s.firstWall)}`;
  else if (status.mode === "replay" && status.total) $("eta").textContent = `${fmtDuration(status.total - elapsed)} left · ${fmtDuration(elapsed)} so far`;
  else if (pr > 0.04 && elapsed > 0) $("eta").textContent = `about ${fmtDuration((elapsed * (1 - pr)) / pr)} left · ${fmtDuration(elapsed)} so far`;
  else $("eta").textContent = elapsed ? `${fmtDuration(elapsed)} so far` : "";

  if (s.final) {
    $("checks").classList.remove("hidden");
    const ok = s.final.checks.filter((c) => c.ok).length;
    $("checks-title").textContent = `Checks: ${ok} of ${s.final.checks.length} pass${s.final.judge ? ` · judge ${s.final.judge.total}/10` : ""}`;
    // Drawn once: the grid is below the lanes, and a grid written again on every tick never finishes landing.
    const grid = $("check-grid");
    const key = JSON.stringify(s.final.checks.map((c) => [c.ok, c.title]));
    if (grid.dataset.key !== key) {
      grid.dataset.key = key;
      grid.innerHTML = s.final.checks
        .map((c, i) => `<div class="check ${c.ok ? "ok" : "bad"}" style="animation-delay:${animate ? i * 70 : 0}ms" title="${esc(c.detail)}"><b>${c.ok ? "✓" : "✕"}</b><span>${esc(c.title)}</span></div>`)
        .join("");
      if (animate) $("checks").scrollIntoView({ behavior: "smooth", block: "end" });
    }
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
    m.textContent = st.mode === "replay" ? (st.paused ? "paused" : `replay ${st.speed}`) : st.mode === "live" ? "live" : st.mode === "finished" ? "finished" : "no runs";
    m.className = `badge ${st.mode}`;
    render();
  },
});

// Keep the estimate moving between events while live.
setInterval(() => status.mode === "live" && render(), 1000);
