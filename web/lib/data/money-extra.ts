import "server-only";
import { getMyBarn } from "./care";
import { db } from "@core/data/db";
import { myResultsByHorse } from "./results";
import { supabaseServer } from "@core/supabase/server";
import { BUCKET } from "@features/uploads-documents/server";
import { moneyReport } from "./money";

// Money extras that read other areas. No new tables.
//   Winnings: results the member holds for the horse (lib/data/results.ts myResultsByHorse: their own runs and shared results on their horses).
//     A horse with no rows gets null = "no winnings on file". Never zero, never guessed.
//   Board and lease income: paid client_invoices lines by horse, through the money_report backend function (rows whose kind starts "income_").
//   Receipts: the private "records" bucket, <user id>/receipts/<expense id>-<name> (the same bucket and folder rule care record files use).

export type HorseIncome = { board: number; other: number; winnings: number | null; winningsRuns: number };

/** Income by horse for a date range. Keys are horse ids; "" is income not tied to a horse. */
export async function incomeByHorse(from: string, to: string): Promise<{ map: Map<string, HorseIncome>; loose: HorseIncome; failed: boolean }> {
  const map = new Map<string, HorseIncome>();
  const get = (k: string) => { let v = map.get(k); if (!v) { v = { board: 0, other: 0, winnings: null, winningsRuns: 0 }; map.set(k, v); } return v; };
  const loose: HorseIncome = { board: 0, other: 0, winnings: null, winningsRuns: 0 }; // runs the member holds that name no horse on their list
  let failed = false;
  const [rep, res] = await Promise.all([moneyReport(from, to), myResultsByHorse()]);
  if (rep.state === "error") failed = true;
  for (const r of rep.rows) {
    if (!r.income) continue;
    const h = get(r.animalId ?? "");
    if (r.kind === "income_board") h.board += r.income; else h.other += r.income;
  }
  if (res.ok) {
    for (const g of res.data) {
      const inRange = g.rows.filter((x) => x.date && x.date >= from && x.date <= to);
      if (!inRange.length) continue;
      const won = inRange.reduce((n, x) => n + Math.round((x.money ?? 0) * 100), 0);
      const h = g.recordId ? get(g.recordId) : loose;
      h.winnings = (h.winnings ?? 0) + won;
      h.winningsRuns += inRange.length;
    }
  } else if (!res.missing) failed = true;
  return { map, loose, failed };
}

export async function removeReceipt(path: string): Promise<void> {
  const { userId } = await db();
  if (!userId || !path.startsWith(`${userId}/receipts/`)) return;
  await (await supabaseServer()).storage.from(BUCKET).remove([path]);
}

export { getMyBarn };
