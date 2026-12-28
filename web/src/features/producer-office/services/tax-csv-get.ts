import "server-only";
import { taxList } from "../data/tax-read";
import { csvFile, dollarsCell } from "../domain/csv-lists";
import { pickYear } from "../domain/tax-year";
import { csvReply } from "./csv-reply";
import { plainReply } from "./plain-reply";

export async function taxCsvGet(req: Request) {
  const year = pickYear(new URL(req.url).searchParams.get("year"), new Date().getFullYear());
  const list = await taxList(year);
  if (list.failed) return plainReply("Try again in a minute.", 503);
  return csvReply(csvFile(["Name", "Paid", "Times paid", "Events", "Ask for a W-9"], list.rows.map((r) => [r.payee_name, dollarsCell(r.paid_cents), r.checks, r.shows, r.over ? "Yes" : "No"])), `tax-list-${year}.csv`);
}
