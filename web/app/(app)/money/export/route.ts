import { isYmd, todayIn } from "@/lib/care-dates";
import { listHorses } from "@/lib/data/care";
import { forExport, listExpenses } from "@/lib/data/money";
import { LAYOUTS, exportExpensesCsv, type Layout } from "@/lib/expense-csv";
import { incomeByHorse } from "@/lib/data/money-extra";
import { earnedAgainstSpent, earnedSpentCsv } from "@/lib/earned-spent";
import { scheduleFCsv, scheduleFSummary } from "@/lib/schedule-f";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { textDenied } from "@core/supabase/api-guard";

// Expenses as a CSV file for QuickBooks, Xero or a spreadsheet: /money/export?layout=quickbooks|xero|full&from=YYYY-MM-DD&to=YYYY-MM-DD
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await getMe())) return textDenied(401, "Sign in first.");
  const u = new URL(req.url);
  const layout = (LAYOUTS.find((l) => l.key === u.searchParams.get("layout"))?.key ?? "full") as Layout;
  const today = todayIn(await getTz());
  const from = u.searchParams.get("from"), to = u.searchParams.get("to");
  const [list, horses] = await Promise.all([listExpenses(isYmd(from) ? from : `${today.slice(0, 4)}-01-01`, isYmd(to) ? to : today), listHorses()]);
  if (list.state === "error") return new Response("Expenses didn't load. Try again.", { status: 502 });
  if (u.searchParams.get("layout") === "schedulef") {
    const start = isYmd(from) ? from : `${today.slice(0, 4)}-01-01`, year = start.slice(0, 4);
    const inc = await incomeByHorse(start, isYmd(to) ? to : today);
    if (inc.failed) return new Response("Your earnings didn't load, so the file would be missing money. Try again.", { status: 502 });
    const summary = scheduleFSummary(list.rows);
    const csv = scheduleFCsv(year, summary) + earnedSpentCsv(year, earnedAgainstSpent([...inc.map.values(), inc.loose], summary.total));
    return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="horse-schedule-f-summary-${today}.csv"`, "cache-control": "private, no-store" } });
  }
  const csv = exportExpensesCsv(forExport(list.rows, horses.rows).reverse(), layout);
  return new Response(csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="horse-expenses-${layout}-${today}.csv"`, "cache-control": "private, no-store" },
  });
}
