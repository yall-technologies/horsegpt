import { myPicksCsv, OFF_NOTE, raceOn } from "@features/racing-fan/server";
import { getMe } from "@core/supabase/server";
import { textDenied } from "@core/supabase/api-guard";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await getMe())) return textDenied(401, "Sign in first.");
  if (!(await raceOn())) return new Response(OFF_NOTE, { status: 503 });
  const csv = await myPicksCsv();
  if (csv === null) return new Response("Your picks didn't load. Try again.", { status: 502 });
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="my-race-picks.csv"', "cache-control": "private, no-store" } });
}
