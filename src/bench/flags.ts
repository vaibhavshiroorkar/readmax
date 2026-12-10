/**
 * VITE_BENCH_AUTORUN=1 opens the benchmark screen and runs it with no clicks.
 * Only takes effect in builds that include the benchmark (see __BENCH_ENABLED__
 * in vite.config.ts).
 */
export const BENCH_AUTORUN = import.meta.env.VITE_BENCH_AUTORUN === "1";
