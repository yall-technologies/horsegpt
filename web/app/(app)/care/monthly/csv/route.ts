import { monthlyOverview, overviewCsv, type OverviewRecord } from "@/lib/care-report-plus";
import { todayIn } from "@/lib/care-dates";
import { callName, listCareRecords, listHorses } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { textDenied } from "@core/supabase/api-guard";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await getMe())) return textDenied(401, "Sign in first.");
  const m = new URL(req.url).searchParams.get("month") ?? "";
  const ym = /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : todayIn(await getTz()).slice(0, 7);
  const [recs, horses] = await Promise.all([listCareRecords({ areas: ["health", "vaccines", "farrier", "dental"], limit: 2000 }), listHorses()]);
  if (recs.failed || horses.failed) return new Response("Treatments didn't load. Try again.", { status: 502 });
  const records: OverviewRecord[] = recs.rows.map((r) => ({ animalId: r.animalId, date: r.date, area: r.area, kind: r.kind, title: r.title, cost: r.cost }));
  const csv = overviewCsv(ym, monthlyOverview(records, ym, horses.rows.map((h) => ({ id: h.id, name: callName(h) }))));
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="monthly-treatments-${ym}.csv"`, "cache-control": "private, no-store" } });
}
