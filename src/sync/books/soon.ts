/** Runs `run` once, `ms` after the last of a burst of calls: a folder of
 *  twenty new books starts one book sync, not twenty. */
export function coalesce(run: () => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  function flush() {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    run();
  }
  return Object.assign(
    () => {
      clearTimeout(timer);
      timer = setTimeout(flush, ms);
    },
    { flush },
  );
}
