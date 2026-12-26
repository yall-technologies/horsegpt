import "server-only";
import { getMe } from "@core/supabase/server";
import { taxList } from "../data/tax-read";
import { csvFile, dollarsCell } from "../domain/csv-lists";
import { pickYear } from "../domain/tax-year";
import { csvReply, plainReply } from "./csv-reply";

export async function taxCsvGet(req: Request) {
  if (!(await getMe())) return plainReply("Sign in to download this.", 403);
  const year = pickYear(new URL(req.url).searchParams.get("year"), new Date().getFullYear());
  const list = await taxList(year);
  if (list.failed) return plainReply("Try again in a minute.", 503);
  return csvReply(csvFile(["Name", "Paid", "Times paid", "Events", "Ask for a W-9"], list.rows.map((r) => [r.payee_name, dollarsCell(r.paid_cents), r.checks, r.shows, r.over ? "Yes" : "No"])), `tax-list-${year}.csv`);
}
