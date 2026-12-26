import { NextResponse } from "next/server";
import { reportCsv, reportLayout, reportLines } from "@features/breeding-stallions/server";
import { getStallion, listBreedings } from "@/lib/data/breeding";
import { getMe } from "@core/supabase/server";

const SIGNED_OUT = 401;
const MISSING = 404;
const BAD = 400;
const NOT_READY = 503;

/** The stallion breeding report as a spreadsheet file, for his side only. */
export async function GET(req: Request, { params }: { params: Promise<{ animalId: string }> }) {
  if (!(await getMe())) return new NextResponse("Sign in again.", { status: SIGNED_OUT });
  const query = new URL(req.url).searchParams;
  const year = Number(query.get("year"));
  if (!Number.isInteger(year) || year <= 0) return new NextResponse("Pick the season.", { status: BAD });
  const s = await getStallion((await params).animalId);
  if (s.state === "error") return new NextResponse("The report didn't load. Try again in a minute.", { status: NOT_READY });
  if (!s.horse) return new NextResponse("That stallion wasn't found.", { status: MISSING });
  const all = await listBreedings({ stallionId: s.horse.id });
  if (all.state === "error") return new NextResponse("The report didn't load. Try again in a minute.", { status: NOT_READY });
  const file = `${s.horse.name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "stallion"}-${year}-breeding-report.csv`;
  const body = reportCsv(reportLines(all.rows.filter((b) => b.season_year === year)), reportLayout(query.get("layout")));
  return new NextResponse(body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${file}"`, "cache-control": "private, no-store" } });
}
