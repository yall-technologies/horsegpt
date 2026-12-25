import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { moneyFile, type MoneyLine } from "../domain/money-file";
import { taxYears } from "../domain/tax-years";

/** One year of money records as a file. The database sends a page at a time, logs the download and checks for an admin itself. */
export async function adminMoneyRecords(year: number): Promise<Response> {
  if (!taxYears(new Date()).includes(year)) return new Response("Pick a year from the Plans page.", { status: 400 });
  const sb = await supabaseServer();
  const lines: MoneyLine[] = [];
  for (let last: MoneyLine | undefined, more = true; more; last = lines.at(-1)) {
    const { data, error } = await sb.rpc("admin_money_records", { p_year: year, ...(last ? { p_after_at: last.moved_at, p_after_id: last.record_id } : {}) });
    if (error) return new Response("The money records couldn't be read. Try again.", { status: 500 });
    const page = (data ?? []) as MoneyLine[];
    lines.push(...page);
    more = page.length > 0;
  }
  return new Response(moneyFile(lines), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="horsegpt-money-records-${year}.csv"`, "Cache-Control": "no-store" },
  });
}
