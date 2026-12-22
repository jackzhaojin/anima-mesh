// The deck alone, full screen. Arrows turn pages; L (or a click on any
// figure) opens where it comes from; Esc closes. `?print=1` lays every page
// out one under another, for the PDF.

import { getJson } from "./common.js";
import { fit } from "./canvas.js";
import { renderSlide } from "./slides.js";
import { mainFigure, renderTrace } from "./trace.js";

const params = new URLSearchParams(location.search);
const runs = await getJson("/api/runs");
const run = params.get("run") ?? runs[0]?.name;
const model = await getJson(`/api/deck?run=${encodeURIComponent(run)}`);
const page = document.getElementById("page");
const trace = document.getElementById("trace");
const canvas = document.getElementById("canvas");
document.title = `${model.title} · the deck`;

if (params.get("print")) {
  document.body.className = "print";
  document.body.innerHTML = `<style>@page { size: 1920px 1080px; margin: 0 } body { margin: 0; background: #fff } .slide { break-after: page; -webkit-print-color-adjust: exact; print-color-adjust: exact }</style>${model.slides.map((s) => renderSlide(s, model)).join("")}`;
} else {
  fit(canvas);
  let n = Math.min(model.slides.length, Math.max(1, Number(params.get("slide") ?? 1)));
  const stale = params.get("stale") !== "0";
  const show = () => {
    const s = model.slides[n - 1];
    trace.innerHTML = "";
    page.innerHTML = renderSlide(s, model, stale && s.changed.length ? { stale: "28 October" } : {});
    history.replaceState(null, "", `?${new URLSearchParams({ ...Object.fromEntries(params), run, slide: String(n) })}`);
  };
  const open = (fig) => fig && renderTrace(trace, canvas, model, model.slides[n - 1], fig);
  addEventListener("keydown", (ev) => {
    if (["ArrowRight", "PageDown", " ", "Enter"].includes(ev.key)) n = Math.min(model.slides.length, n + 1);
    else if (["ArrowLeft", "PageUp"].includes(ev.key)) n = Math.max(1, n - 1);
    else if (ev.key === "Escape") return void (trace.innerHTML = "");
    else if (ev.key.toLowerCase() === "l") return void (trace.innerHTML ? (trace.innerHTML = "") : open(mainFigure(model.slides[n - 1])));
    else if (ev.key.toLowerCase() === "f") return void document.documentElement.requestFullscreen?.();
    else return;
    ev.preventDefault();
    show();
  });
  canvas.addEventListener("click", (ev) => {
    if (trace.innerHTML) return void (trace.innerHTML = "");
    const t = ev.target.closest?.(".fig");
    if (t) open(model.slides[n - 1].figures.find((f) => f.text === t.dataset.fig));
  });
  show();
}
await document.fonts.ready;
document.body.dataset.ready = "1";
