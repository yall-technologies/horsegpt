import "server-only";
import { NextResponse } from "next/server";
import { barnView } from "../data/barn";
import { barnOn } from "../data/barn-on";
import { makeReport } from "../data/reports";
import { toCsv } from "../domain/csv";
import { reportAsk } from "../domain/report-ask";

const FORBIDDEN = 403;
/** One report as a spreadsheet file, for the people who can read it on the screen. */
export async function reportRoute(req: Request) {
  if (!(await barnOn())) return new NextResponse("Barn is switched off right now.", { status: 503 });
  const asked = Object.fromEntries(new URL(req.url).searchParams);
  const view = await barnView(Promise.resolve(asked));
  const { report, from, to } = reportAsk(view.sp, view.today);
  if (!view.barn || (report.need !== "any" && !view.can[report.need])) return new NextResponse("You can't open this report.", { status: FORBIDDEN });
  const csv = toCsv(await makeReport(report.key, { barn: view.barn.barn_id, from, to, tz: view.tz, today: view.today }));
  return new NextResponse(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${report.key}-${from}-to-${to}.csv"`, "cache-control": "no-store" } });
}
