import { isSection, tableCsv, tablesCsv } from "@/lib/care-report-plus";
import { todayIn } from "@/lib/care-dates";
import { callName, getHorse } from "@/lib/data/care";
import { loadReport, parseQuery } from "@/lib/data/care-report";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { textDenied } from "@core/supabase/api-guard";

// A horse's care report as a CSV file. Same choices as the page: ?from=&to=&preset=&s=vaccines&s=health. ?section=vaccines = that one section.
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ horseId: string }> }) {
  if (!(await getMe())) return textDenied(401, "Sign in first.");
  const { horseId } = await params;
  const horse = await getHorse(horseId);
  if (!horse) return new Response("Not found", { status: 404 });
  const u = new URL(req.url);
  const today = todayIn(await getTz());
  const sp: Record<string, string[]> = {};
  for (const [k, v] of u.searchParams) (sp[k] ??= []).push(v);
  const q = parseQuery(sp, today);
  const one = u.searchParams.get("section");
  if (one && isSection(one)) q.sections = [one];
  const rep = await loadReport(horse, q);
  if (rep.failed) return new Response("The report didn't load. Try again.", { status: 502 });
  const base = callName(horse).replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "horse";
  const csv = one && rep.tables[0] ? tableCsv(rep.tables[0]) : tablesCsv(rep.tables);
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${base}-${one ?? "care-report"}.csv"`, "cache-control": "private, no-store" } });
}
