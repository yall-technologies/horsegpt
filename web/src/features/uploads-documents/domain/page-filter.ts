import { US_STATES } from "../../../core/config/states.ts";

export type PageWhere = { words?: string; city?: string; state?: string; discipline?: string };

/** "Utah", "utah" and "UT" all mean UT, which is how a page keeps its state. Null when it is no US state. */
export function stateCode(state: string): string | null {
  const s = state.trim().toLowerCase();
  return US_STATES.find(([code, name]) => code.toLowerCase() === s || name.toLowerCase() === s)?.[0] ?? null;
}

/** Members type a discipline their own way, so look for "barrel racing", "Barrel racing" and "Barrel Racing". */
export function disciplineSpellings(discipline: string): string[] {
  const low = discipline.trim().toLowerCase();
  const first = low.charAt(0).toUpperCase() + low.slice(1);
  const every = low.replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  return [...new Set([discipline.trim(), low, first, every])];
}

// What a page search reads. Kept beside the filters: the row test reads the horse columns from app-records-shared.
export const PAGE_COLS = "id,slug,kind,name,city,state,about,disciplines";
