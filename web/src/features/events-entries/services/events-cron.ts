import "server-only";
import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/barn-team";
import { readLiveFlag } from "@core/policy/live-flag";
import { supabaseService } from "@core/supabase/service";
import { placeTowns } from "./place-towns";
import { readSources } from "./read-sources";

/** The timed job: read outside sources, place their towns, then notices and waiting lists. Each part has its own Admin switch. */
export async function eventsCronGet(req: Request) {
  if (!cronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const svc = supabaseService();
  if (!svc) return NextResponse.json({ error: "Server settings are missing" }, { status: 503 });
  const pull = await readLiveFlag("events_outside_pull");
  const sources = pull ? await readSources(svc) : [];
  const placed = pull ? await placeTowns(svc) : 0;
  const { data, error } = await svc.rpc("event_notices_run");
  return error ? NextResponse.json({ error: "Notices didn't run", sources, placed }, { status: 502 }) : NextResponse.json({ sources, placed, notices: data });
}
