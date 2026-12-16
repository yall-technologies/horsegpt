import { reportCsv } from "@/lib/care-report";
import { isYmd } from "@/lib/care-dates";
import { callName, getHorse } from "@/lib/data/care";
import { careReport } from "@/lib/data/health";

// A horse's care report as a CSV file (the backend's care_report rows). Optional ?from=YYYY-MM-DD&to=YYYY-MM-DD.
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ horseId: string }> }) {
  const { horseId } = await params;
  const horse = await getHorse(horseId);
  if (!horse) return new Response("Not found", { status: 404 });
  const u = new URL(req.url);
  const from = u.searchParams.get("from"), to = u.searchParams.get("to");
  const rep = await careReport(horse.id, isYmd(from) ? from : null, isYmd(to) ? to : null);
  if (rep.state === "error") return new Response("The report didn't load. Try again.", { status: 502 });
  const file = `${callName(horse).replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "horse"}-care-report.csv`;
  return new Response(reportCsv(rep.rows), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${file}"`, "cache-control": "private, no-store" },
  });
}
