import { NextResponse } from "next/server";
import { addDays, isYmd, startOfWeek, todayIn, ymdIn } from "@/lib/care-dates";
import { hoursCsv, weekHours } from "@/lib/barn-hours";
import { myBarns, me } from "@/lib/data/barn-team";
import { nameMap, timeEntries } from "@/lib/data/barn-deep";
import { teamPowers } from "@/lib/barn-team";
import { getTz } from "@core/config/tz";

// The hours report for one week as a spreadsheet file. Owner and managers only.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const barn = url.searchParams.get("barn") ?? "";
  const tz = await getTz();
  const w = url.searchParams.get("week") ?? "";
  const week = startOfWeek(isYmd(w) ? w : todayIn(tz));
  const [uid, barns] = await Promise.all([me(), myBarns()]);
  if (!uid) return new NextResponse("Sign in first.", { status: 401 });
  const mine = barns.rows.find((b) => b.barn_id === barn);
  if (!mine || !teamPowers(mine).manage) return new NextResponse("Only the owner or a manager can download hours.", { status: 403 });
  const [entries, names] = await Promise.all([timeEntries(barn, week, addDays(week, 6)), nameMap(barn)]);
  const csv = hoursCsv(weekHours(entries.rows, names, week, (iso) => ymdIn(iso, tz)), week);
  return new NextResponse(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="hours-week-of-${week}.csv"`, "cache-control": "no-store" } });
}
