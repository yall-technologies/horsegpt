import { raceCalendar, OFF_NOTE, raceOn } from "@features/racing-fan/server";
import { getMe } from "@core/supabase/server";
import { textDenied } from "@core/supabase/api-guard";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ cardId: string }> }) {
  if (!(await getMe())) return textDenied(401, "Sign in first.");
  if (!(await raceOn())) return new Response(OFF_NOTE, { status: 503 });
  const { file, failed } = await raceCalendar((await params).cardId);
  if (failed) return new Response("This race didn't load. Try again.", { status: 502 });
  if (file === null) return new Response("This race has no post time yet.", { status: 404 });
  return new Response(file, { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="race.ics"', "cache-control": "private, no-store" } });
}
