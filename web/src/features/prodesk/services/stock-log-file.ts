import "server-only";
import { getTz } from "@core/config/tz";
import { csvFile, csvText } from "@core/desk/csv";
import { dayOf } from "@core/desk/days";
import { isId } from "@core/desk/form";
import { myDeskPages } from "@core/desk/pages";
import { timeIn } from "@/lib/care-dates";
import { proStock, stockLog, stockPage } from "../data/stock";
import { whyName } from "../domain/stock-log";

const HEADS = ["Day", "Time", "Item", "What happened", "Change", "Unit", "Left after", "Horse", "Witness", "Note", "Written by"];

/** One item's log as a spreadsheet, for the people who run its page. */
export async function stockLogFile(_: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params, page = isId(id) ? await stockPage(id) : null;
  const item = page && (await myDeskPages()).some((p) => p.id === page) ? (await proStock(page)).rows.find((s) => s.id === id) : undefined;
  if (!item) return new Response("Not found", { status: 404 });
  const [log, tz] = await Promise.all([stockLog(id), getTz()]);
  if (log.state !== "ok") return new Response("The log didn't load. Try again.", { status: 503 });
  const rows = log.rows.map((m) => [dayOf(m.at, tz), timeIn(m.at, tz), m.item, whyName(m.why), Number(m.qty), item.unit, Number(m.left_after), m.horse_name, m.witness, m.note, m.who]);
  return csvFile(`log-${item.name}`, csvText(HEADS, rows));
}
