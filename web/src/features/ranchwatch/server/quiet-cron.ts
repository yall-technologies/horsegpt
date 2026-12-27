import "server-only";
import { cronAuthorized } from "@/lib/barn-team";
import { supabaseService } from "@core/supabase/service";

/** GET /api/cron/ranch: the scheduler's look for devices that stopped reading, so their owners are told without opening the page. The switch ranch_quiet_timer is checked in the database. */
export async function quietCronGet(req: Request): Promise<Response> {
  if (!cronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)) return Response.json({ error: "Not allowed" }, { status: 401 });
  const sb = supabaseService();
  if (!sb) return Response.json({ error: "Server settings are missing" }, { status: 503 });
  const { data, error } = await sb.rpc("ranch_quiet_run");
  if (error) {
    console.error("ranch quiet run", error.code);
    return Response.json({ error: "Could not look for quiet devices" }, { status: 502 });
  }
  return Response.json({ told: data });
}
