// Where a native web view goes: native code lays it over the page, in the
// space an element leaves for it.

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where `el` sits in the window, in CSS pixels. */
export function boundsOf(el: Element): Bounds {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, width: r.width, height: r.height };
}

/** Reports where `el` is, now and after each resize, at most once a frame.
 *  Returns a function that stops it. */
export function watchBounds(
  el: Element,
  report: (bounds: Bounds) => void,
): () => void {
  let frame = 0;
  const place = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => report(boundsOf(el)));
  };
  // Fires at once, then on every change of size.
  const watch = new ResizeObserver(place);
  watch.observe(el);
  window.addEventListener("resize", place);
  return () => {
    cancelAnimationFrame(frame);
    watch.disconnect();
    window.removeEventListener("resize", place);
  };
}
