import {
  listTree,
  type ListMethod,
  type TreeListing,
} from "../library/folders";
import { summarize, type Summary } from "./stats";

export const METHODS: readonly ListMethod[] = [
  "documentFile",
  "documentsContract",
];

export interface ScanRun extends TreeListing {
  method: ListMethod;
  round: number;
}

export interface ScanReport {
  version: 1;
  takenAt: string;
  runs: ScanRun[];
  byMethod: Record<ListMethod, Summary | null>;
}

/**
 * Method order for each round. It alternates so neither method always runs
 * first against a cold provider cache.
 */
export function roundOrder(round: number): readonly ListMethod[] {
  return round % 2 === 0 ? METHODS : [...METHODS].reverse();
}

export async function measureScans(
  uri: string,
  rounds: number,
  onRun?: (run: ScanRun) => void,
): Promise<ScanRun[]> {
  const runs: ScanRun[] = [];
  for (let round = 0; round < rounds; round++) {
    for (const method of roundOrder(round)) {
      const run = { ...(await listTree(uri, method)), method, round };
      runs.push(run);
      onRun?.(run);
    }
  }
  return runs;
}

export function buildScanReport(
  runs: readonly ScanRun[],
  takenAt: Date = new Date(),
): ScanReport {
  const timesFor = (method: ListMethod) =>
    runs.filter((r) => r.method === method).map((r) => r.elapsedMs);
  return {
    version: 1,
    takenAt: takenAt.toISOString(),
    runs: [...runs],
    byMethod: {
      documentFile: summarize(timesFor("documentFile")),
      documentsContract: summarize(timesFor("documentsContract")),
    },
  };
}
