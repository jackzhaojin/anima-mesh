// One 1920 x 1080 canvas, scaled to whatever window it is in, so what is
// legible on this laptop is legible on the room's screen and in a call.

export const CW = 1920;
export const CH = 1080;

export function fit(el) {
  const apply = () => {
    const k = Math.min(innerWidth / CW, innerHeight / CH);
    el.style.transform = `translate(${(innerWidth - CW * k) / 2}px, ${(innerHeight - CH * k) / 2}px) scale(${k})`;
    el.dataset.scale = String(k);
  };
  addEventListener("resize", apply);
  apply();
}

/** Where an element is on the canvas, in the canvas's own pixels. */
export function boxOf(canvas, el) {
  const k = Number(canvas.dataset.scale) || 1;
  const c = canvas.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { x: (r.left - c.left) / k, y: (r.top - c.top) / k, w: r.width / k, h: r.height / k };
}

/** Where an element rests on the canvas, whatever animation it is in the middle of. */
export function restOf(canvas, el) {
  let x = 0;
  let y = 0;
  for (let e = el; e && e !== canvas; e = e.offsetParent) {
    x += e.offsetLeft;
    y += e.offsetTop;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

/** A soft S from one point to another. */
export function curve(x1, y1, x2, y2) {
  const m = (x2 - x1) * 0.5;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + m).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - m).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}
