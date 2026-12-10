import type { TurnSample } from "./pageTurns";
import { summarize, type Summary } from "./stats";

export interface Environment {
  userAgent: string;
  viewport: { width: number; height: number };
  devicePixelRatio: number;
  cpuCores: number | null;
  /** Median animation-frame interval, which bounds the paint timings. */
  frameMs: number;
}

/** One timing, summarized over all turns and split by chapter boundary. */
export interface TurnSplit {
  all: Summary | null;
  withinSection: Summary | null;
  sectionChange: Summary | null;
}

export interface BenchReport {
  version: 2;
  takenAt: string;
  environment: Environment;
  openMs: number;
  turns: { layout: TurnSplit; paint: TurnSplit };
}

export function collectEnvironment(frameMs: number): Environment {
  return {
    userAgent: navigator.userAgent,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    devicePixelRatio: window.devicePixelRatio,
    cpuCores: navigator.hardwareConcurrency ?? null,
    frameMs,
  };
}

function split(
  samples: readonly TurnSample[],
  pick: (s: TurnSample) => number,
): TurnSplit {
  const of = (list: readonly TurnSample[]) => summarize(list.map(pick));
  return {
    all: of(samples),
    withinSection: of(samples.filter((s) => !s.sectionChanged)),
    sectionChange: of(samples.filter((s) => s.sectionChanged)),
  };
}

export function buildReport(
  openMs: number,
  samples: readonly TurnSample[],
  environment: Environment,
  takenAt: Date = new Date(),
): BenchReport {
  return {
    version: 2,
    takenAt: takenAt.toISOString(),
    environment,
    openMs,
    turns: {
      layout: split(samples, (s) => s.layoutMs),
      paint: split(samples, (s) => s.paintMs),
    },
  };
}
