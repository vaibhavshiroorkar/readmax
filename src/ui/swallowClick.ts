/** The click that follows a long-press or a drop would open or toggle what is
 *  under it. Swallows only the next click, and only briefly. */
export function swallowNextClick() {
  const stop = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener("click", stop, { capture: true, once: true });
  setTimeout(
    () => window.removeEventListener("click", stop, { capture: true }),
    400,
  );
}
