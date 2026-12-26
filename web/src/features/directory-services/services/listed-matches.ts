import "server-only";
import { searchBusinesses } from "@/lib/directory";
import type { Listing } from "@/lib/directory-core";
import { onlyOwnPages, type ProSearch } from "../domain/search";

const [REACH_KM, SHOWN, KM_A_MILE] = [160, 12, 1.609];
/** Public listings for the same search. Filters only a business's own page can answer leave them out. */
export async function listedMatches(s: ProSearch): Promise<{ rows: Listing[]; total: number; failed: boolean }> {
  if (onlyOwnPages(s)) return { rows: [], total: 0, failed: false };
  try {
    const r = await searchBusinesses({ q: s.q || s.city, state: s.state || null, type: s.type || null, discipline: s.discipline || null, group: "equine", openOnly: true, lat: s.lat, lng: s.lng, radiusKm: s.miles ? Math.min(Number(s.miles) * KM_A_MILE, REACH_KM) : REACH_KM, limit: SHOWN });
    return { ...r, failed: false };
  } catch {
    return { rows: [], total: 0, failed: true };
  }
}
