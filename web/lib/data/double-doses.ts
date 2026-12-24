import "server-only";
import { dayShort, timeIn, ymdIn } from "@/lib/care-dates";
import { doubleDoseWords, type DoubleDose } from "@/lib/double-dose-words";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

export type DoubleDoseView = { recordId: string; horseId: string; words: string };

/** Doses logged too close together that nobody has explained yet, in the member's own time. */
export async function listDoubleDoses(horseIds: string[]): Promise<{ rows: DoubleDoseView[]; failed: boolean }> {
  const { sb, userId } = await db();
  if (!userId || !horseIds.length) return { rows: [], failed: false };
  const tz = await getTz();
  const r = await loadRows<DoubleDose & { record_id: string; animal_id: string }>(sb.rpc("dose_doubles", { p_animals: horseIds }));
  const when = (iso: string) => `${timeIn(iso, tz)} on ${dayShort(ymdIn(iso, tz))}`;
  return { failed: r.state !== "ok", rows: r.rows.map((d) => ({ recordId: d.record_id, horseId: d.animal_id, words: doubleDoseWords(d, when) })) };
}
