import type { RoadmapItemRow, RoadmapStatus } from "./studio-rows";

export const OVERVIEW_TAB = "overview";
export const SHORT_SHA_LEN = 8;
export const PERCENT_SCALE = 100;
export const GATE_KEYS = ["schema_migrated", "ui_wired", "e2e_tested", "gate_sh_passed", "prod_sha_verified"] as const;
const LANE = /(?:^|\|)\s*lane=([a-z]+)/;

export type PhaseSummary = {
  phase: string;
  total: number;
  epics: number;
  stories: number;
  doneLive: number;
  approved: number;
  progress: number;
};

export function laneOf(spec: string): string {
  const hit = LANE.exec(spec);
  return hit?.[1] ?? "";
}

export function phasesFromRows(rows: Pick<RoadmapItemRow, "pillar" | "sequence_order">[]): string[] {
  const first = new Map<string, number>();
  for (const row of rows) {
    const prev = first.get(row.pillar);
    if (prev === undefined || row.sequence_order < prev) first.set(row.pillar, row.sequence_order);
  }
  return [...first.entries()]
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
    .map(([phase]) => phase);
}

export function parseTab(raw: string | string[] | undefined, phases: string[]): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || value === OVERVIEW_TAB) return OVERVIEW_TAB;
  return phases.includes(value) ? value : OVERVIEW_TAB;
}

export function rowsInPhase(rows: RoadmapItemRow[], phase: string): RoadmapItemRow[] {
  return rows
    .filter((row) => row.pillar === phase)
    .slice()
    .sort((a, b) => a.sequence_order - b.sequence_order || a.item_id.localeCompare(b.item_id));
}

export function summarizePhase(phase: string, rows: RoadmapItemRow[]): PhaseSummary {
  const mine = rowsInPhase(rows, phase);
  const doneLive = mine.filter((row) => row.status === "DONE_LIVE").length;
  const approved = mine.filter((row) => row.status === "APPROVED_FOR_BUILD").length;
  const total = mine.length;
  return {
    phase,
    total,
    epics: mine.filter((row) => row.kind === "epic").length,
    stories: mine.filter((row) => row.kind === "story").length,
    doneLive,
    approved,
    progress: total === 0 ? 0 : Math.round((doneLive / total) * PERCENT_SCALE),
  };
}

export function overviewSummaries(rows: RoadmapItemRow[]): PhaseSummary[] {
  return phasesFromRows(rows).map((phase) => summarizePhase(phase, rows));
}

export function statusCount(rows: RoadmapItemRow[], status: RoadmapStatus): number {
  return rows.filter((row) => row.status === status).length;
}
