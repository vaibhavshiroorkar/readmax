/** Runs `run` once, `ms` after the last of a burst of calls: a folder of
 *  twenty new books starts one book sync, not twenty. */
export function coalesce(run: () => void, ms: number): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      run();
    }, ms);
  };
}
