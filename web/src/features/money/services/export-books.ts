import "server-only";
import { isYmd, todayIn } from "@/lib/care-dates";
import { listHorses } from "@/lib/data/care";
import { forExport, listExpenses } from "@/lib/data/money";
import { csvLine, exportExpensesCsv, LAYOUTS, money, raw } from "@/lib/expense-csv";
import { scheduleFCsv, scheduleFSummary } from "@/lib/schedule-f";
import { getTz } from "@core/config/tz";
import { liveText } from "@core/policy/live";
import { YMD } from "../config/money-limits";
import { allLines } from "../data/all-lines";
import { pickBook } from "../data/books";
import { horseNames } from "../data/horses";
import { bookTotals } from "../data/totals";
import { parseTaxLines } from "../domain/categories";
import { sumOf, taxTotals } from "../domain/report";

const UNAVAILABLE = 502;

/** The route checks the member is signed in. Money in and out of the open books as a CSV file: ?layout=quickbooks|xero|full|schedulef&from=&to=&book= */
export async function exportBooks(req: Request): Promise<Response> {
  const u = new URL(req.url);
  const today = todayIn(await getTz());
  const asked = u.searchParams.get("layout");
  const fromAsked = u.searchParams.get("from"), toAsked = u.searchParams.get("to");
  const from = isYmd(fromAsked) ? fromAsked : `${today.slice(0, today.indexOf("-"))}-01-01`, to = isYmd(toAsked) ? toAsked : today;
  const { book } = await pickBook(u.searchParams.get("book") ?? undefined);
  const failed = () => new Response("Your books didn't load. Try again.", { status: UNAVAILABLE });
  const file = (csv: string, name: string) => new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}-${today}.csv"`, "cache-control": "private, no-store" } });

  if (asked === "schedulef") {
    const totals = await bookTotals(book, from, to);
    if (totals.state !== "ok") return failed();
    const [income, expense, note] = await Promise.all([liveText("money_income_lines"), liveText("money_expense_lines"), liveText("money_tax_note")]);
    const L = [csvLine(["In or out", "Schedule F line", "Name", "What is in it", "Amount"])];
    for (const [way, label, text] of [["out", "Out", expense], ["in", "In", income]] as const) {
      const lines = taxTotals(totals.rows, way, parseTaxLines(text));
      for (const l of lines) L.push(csvLine([label, l.line, l.name, l.parts.map((p) => `${p.label} ${money(p.cents)}`).join("; "), raw(money(l.cents))]));
      const business = lines.reduce((n, l) => n + l.cents, 0);
      L.push(csvLine([label, "", `Business total from ${from} to ${to}`, `All of it: ${money(sumOf(totals.rows, way))}`, raw(money(business))]));
    }
    L.push(csvLine(["", "", note, "", ""]));
    if (book.key === "me" && !totals.rows.some((r) => r.direction === "in")) {
      const expenses = await listExpenses(from, to);
      if (expenses.state === "ok") return file(scheduleFCsv(from.slice(0, YMD.year), scheduleFSummary(expenses.rows)), "horse-schedule-f");
    }
    return file(L.join("\r\n") + "\r\n", "horse-schedule-f-summary");
  }

  const layout = LAYOUTS.find((l) => l.key === asked)?.key ?? "full";
  const [lines, names] = await Promise.all([allLines(book, from, to), horseNames(book)]);
  if (!lines) return failed();
  if (book.key === "me" && layout === "full" && lines.every((l) => l.direction !== "in")) {
    const [list, horses] = await Promise.all([listExpenses(from, to), listHorses()]);
    if (list.state === "ok") return file(exportExpensesCsv(forExport(list.rows, horses.rows).reverse(), layout), `horse-money-${layout}`);
  }
  return file(exportExpensesCsv(lines.map((l) => ({
    id: l.id, date: l.day, kind: l.category, cents: l.cents, vendor: l.who, notes: l.notes, in: l.direction === "in",
    horses: l.parts.map((p) => ({ name: names.get(p.animalId) ?? "Horse", cents: p.cents })).sort((a, b) => a.name.localeCompare(b.name)),
  })), layout), `horse-money-${layout}`);
}
