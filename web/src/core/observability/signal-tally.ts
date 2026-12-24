import { signalArea } from "./signal-area.ts";
import { speedStep } from "./signal-steps.ts";

export type SignalRow = { area: string; outcome: "ok" | "failed"; up_to_ms: number; hits: number };
const SERVER_ERROR = 500;

/** Adds up answers in memory until they are sent. Keeps counts only. */
export function signalTally() {
  let counts = new Map<string, SignalRow>();
  return {
    add(path: string, status: number, ms: number) {
      const row: SignalRow = { area: signalArea(path), outcome: status >= SERVER_ERROR ? "failed" : "ok", up_to_ms: speedStep(ms), hits: 1 };
      const key = `${row.area}|${row.outcome}|${row.up_to_ms}`;
      const had = counts.get(key);
      if (had) had.hits += 1; else counts.set(key, row);
    },
    take(max: number): SignalRow[] {
      const rows = [...counts.values()].sort((a, b) => b.hits - a.hits).slice(0, max);
      counts = new Map();
      return rows;
    },
  };
}
