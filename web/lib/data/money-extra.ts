import "server-only";
import { db } from "@core/data/db";
import { myResultsByHorse } from "./results";
import { supabaseServer } from "@core/supabase/server";
import { BUCKET } from "@features/uploads-documents/server";

// Money extras that read other areas. No new tables.
//   Winnings: results the member holds for the horse (lib/data/results.ts myResultsByHorse: their own runs and shared results on their horses).
//     A horse with no dated rows in the range is left out. Never zero, never guessed. Winnings are never added to money in.
//   Receipts: the private "records" bucket, <user id>/receipts/<expense id>-<name> (the same bucket and folder rule care record files use).

const CENTS_PER_DOLLAR = 100;

/** Winnings in cents by horse for a date range. Keys are horse ids. */
export async function incomeByHorse(from: string, to: string): Promise<{ map: Map<string, { winnings: number }>; failed: boolean }> {
  const map = new Map<string, { winnings: number }>();
  const res = await myResultsByHorse();
  if (!res.ok) return { map, failed: !res.missing };
  for (const g of res.data) {
    if (!g.recordId) continue;
    const inRange = g.rows.filter((x) => x.date && x.date >= from && x.date <= to);
    if (inRange.length) map.set(g.recordId, { winnings: Math.round(inRange.reduce((n, x) => n + (x.money ?? 0), 0) * CENTS_PER_DOLLAR) });
  }
  return { map, failed: false };
}

export async function removeReceipt(path: string): Promise<void> {
  const { userId } = await db();
  if (!userId || !path.startsWith(`${userId}/receipts/`)) return;
  await (await supabaseServer()).storage.from(BUCKET).remove([path]);
}
