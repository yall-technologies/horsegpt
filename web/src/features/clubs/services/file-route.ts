import "server-only";
import { getTz } from "@core/config/tz";
import { ask } from "@core/desk/call";
import { csvFile, csvText } from "@core/desk/csv";
import { todayIn } from "@/lib/care-dates";
import { clubFor } from "../data/club";

type Line = { rider: string; school: string | null; grade: string | null; project: string | null; kind: string | null; status: string | null; signed_by: string | null; signed_on: string | null; hours: number | null; spent_cents: number | null; earned_cents: number | null; service_hours: number | null; meetings_came: number | null };
const HEADS = ["Rider", "School", "Grade", "Project", "Kind", "Book", "Signed by", "Signed on", "Project hours", "Spent", "Earned", "Service hours", "Meetings came"];
const dollars = (cents: number | null) => (cents == null ? "" : (Number(cents) / 100).toFixed(2));

/** The club's lines for the county or the school, for its leaders only. */
export async function fileRoute(_: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const club = await clubFor((await params).id);
  if (!club?.leads) return new Response("Only the club's leaders can download this.", { status: 403 });
  const list = await ask<Line>("club_export", { p_group: club.id });
  if (list.state !== "ok") return new Response("The file didn't load. Go back and try again.", { status: 500 });
  const rows = list.rows.map((l) => [l.rider, l.school, l.grade, l.project, l.kind, l.status?.replace("_", " "), l.signed_by, l.signed_on, l.project ? l.hours : "", l.project ? dollars(l.spent_cents) : "", l.project ? dollars(l.earned_cents) : "", l.service_hours, l.meetings_came]);
  return csvFile(`club-riders-${todayIn(await getTz())}`, csvText(HEADS, rows));
}
