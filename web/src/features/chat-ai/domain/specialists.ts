import { SPECIALIST_COUNT, SPECIALIST_PARALLEL_MAX } from "./lane5-limits.ts";

export type SpecialistRow = {
  slug: string;
  label: string;
  system_prompt: string;
  model_route: string;
  allowed_tool_keys: string[];
  max_hops: number;
  enabled: boolean;
  owner_only: boolean;
  host: string;
};

export const SPECIALIST_SLUGS = [
  "barn_equine",
  "show_sport",
  "money_commerce",
  "social_crm_business",
  "ranch_land_haul",
  "account_safety_pro",
  "admin_ops",
] as const;

/** The helpers this caller works with: an admin or a partner key gets every one, a member never gets the owner's. */
export function specialistsFor(rows: readonly SpecialistRow[], seesAll: boolean): SpecialistRow[] {
  return rows.filter((row) => seesAll || !row.owner_only);
}

export function visibleSpecialists(rows: readonly SpecialistRow[], host: string, isAdmin: boolean): SpecialistRow[] {
  return rows.filter((row) => {
    if (!row.enabled) return false;
    if (row.owner_only && (!isAdmin || host !== "admin.horsegpt.com")) return false;
    return true;
  });
}

export async function runSpecialists<T>(
  rows: readonly SpecialistRow[],
  worker: (row: SpecialistRow) => Promise<T>,
  cap = SPECIALIST_PARALLEL_MAX,
): Promise<T[]> {
  const live = rows.filter((r) => r.enabled).slice(0, cap);
  return Promise.all(live.map((row) => worker(row)));
}

export function specialistSeedOk(rows: readonly SpecialistRow[]): boolean {
  return rows.length === SPECIALIST_COUNT && SPECIALIST_SLUGS.every((slug) => rows.some((r) => r.slug === slug));
}
