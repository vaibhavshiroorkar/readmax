/** Runs jobs one at a time, in the order they came. Opening a file takes a
 *  moment and the database does not wait, so without this a later job could
 *  see the library halfway through an earlier one. */
export function jobQueue(): <T>(job: () => Promise<T>) => Promise<T> {
  let last: Promise<unknown> = Promise.resolve();
  return (job) => {
    const answer = last.then(job);
    // The caller gets the failure; the next job starts all the same.
    last = answer.catch(() => undefined);
    return answer;
  };
}
