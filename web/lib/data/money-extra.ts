import "server-only";
import { getMyBarn } from "./care";
import { db } from "./db";
import { myResultsByHorse } from "./results";
import { supabaseServer } from "@/lib/supabase/server";
import { mimeOf, BUCKET } from "./uploads";
import { moneyReport } from "./money";

// Money extras that read other areas. No new tables.
//   Winnings: results the member holds for the horse (lib/data/results.ts myResultsByHorse: their own runs and shared results on their horses).
//     A horse with no rows gets null = "no winnings on file". Never zero, never guessed.
//   Board and lease income: paid client_invoices lines by horse, through the money_report backend function (rows whose kind starts "income_").
//   Receipts: the private "records" bucket, <user id>/receipts/<expense id>-<name> (the same bucket and folder rule care record files use).

export type HorseIncome = { board: number; other: number; winnings: number | null; winningsRuns: number };

/** Income by horse for a date range. Keys are horse ids; "" is income not tied to a horse. */
export async function incomeByHorse(from: string, to: string): Promise<{ map: Map<string, HorseIncome>; failed: boolean }> {
  const map = new Map<string, HorseIncome>();
  const get = (k: string) => { let v = map.get(k); if (!v) { v = { board: 0, other: 0, winnings: null, winningsRuns: 0 }; map.set(k, v); } return v; };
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
      if (!g.recordId) continue;
      const inRange = g.rows.filter((x) => x.date && x.date >= from && x.date <= to);
      if (!inRange.length) continue;
      const h = get(g.recordId);
      h.winnings = Math.round(inRange.reduce((n, x) => n + (x.money ?? 0), 0) * 100);
      h.winningsRuns = inRange.length;
    }
  } else if (!res.missing) failed = true;
  return { map, failed };
}

const safe = (n: string) => n.replace(/[^\w.-]+/g, "_").slice(-60) || "receipt";

/** Store a receipt photo or PDF. Returns the storage path. */
export async function storeReceipt(expenseId: string, file: File): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const { userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const mime = mimeOf(file.type, file.name);
  if (!mime || !(mime.startsWith("image/") || mime === "application/pdf")) return { ok: false, error: "A receipt can be a photo or a PDF." };
  if (file.size > 15_000_000) return { ok: false, error: "That file is too big. Keep receipts under 15 MB." };
  const sb = await supabaseServer();
  const path = `${userId}/receipts/${expenseId}-${Date.now().toString(36)}-${safe(file.name)}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, new Uint8Array(await file.arrayBuffer()), { contentType: mime, upsert: false });
  if (error) return { ok: false, error: /not found/i.test(error.message) ? "File storage isn't switched on yet, so the receipt wasn't kept." : "The receipt didn't upload. Check your signal and try again." };
  return { ok: true, path };
}
export async function removeReceipt(path: string): Promise<void> {
  const { userId } = await db();
  if (!userId || !path.startsWith(`${userId}/receipts/`)) return;
  await (await supabaseServer()).storage.from(BUCKET).remove([path]);
}

export { getMyBarn };
