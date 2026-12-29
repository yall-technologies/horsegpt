import "server-only";
import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/barn-team";
import { readLiveFlag } from "@core/policy/live-flag";
import { supabaseService } from "@core/supabase/service";
import { placeTowns } from "./place-towns";
import { readSources } from "./read-sources";
import { searchFinds } from "./search-finds";

/** GET /api/cron/events, every 5 minutes (web/vercel.json): read outside sources, place their towns, look for events on the web, then notices and waiting lists. Each part has its own Admin switch. */
export async function eventsCronGet(req: Request) {
  if (!cronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const svc = supabaseService();
  if (!svc) return NextResponse.json({ error: "Server settings are missing" }, { status: 503 });
  const pull = await readLiveFlag("events_outside_pull");
  const sources = pull ? await readSources(svc) : [];
  const placed = pull ? await placeTowns(svc) : 0;
  const searched = (await readLiveFlag("event_finds_job")) ? await searchFinds(svc) : [];
  const [notices, follows] = await Promise.all([svc.rpc("event_notices_run"), svc.rpc("event_follow_notices_run")]);
  const done = { sources, placed, searched };
  return notices.error || follows.error ? NextResponse.json({ error: "Notices didn't run", ...done }, { status: 502 }) : NextResponse.json({ ...done, notices: notices.data, follows: follows.data });
}
