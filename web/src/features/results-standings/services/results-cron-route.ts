import "server-only";
import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/barn-team";
import { supabaseService } from "@core/supabase/service";
import { recordFreshness } from "./freshness-job";

// StatBook's timed jobs (W31, W32, W28): "Class coming up" alerts, the weekly digest, and today's counted telemetry
// (which also sends any stop-ship or stale-source alert to admins), and each source's freshness. Call every 5 minutes with
// Authorization: Bearer <CRON_SECRET>. The database decides who gets what (switches, lead times, digest day, each
// member's notification settings); this only starts the two jobs and reports how many alerts went out.
export async function resultsCronGet(req: Request) {
  if (!cronAuthorized(req.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  const svc = supabaseService();
  if (!svc) return NextResponse.json({ error: "Server settings are missing" }, { status: 503 });
  // Freshness first, so today's telemetry (and the stale alert it sends) sees this run's answer.
  const fresh = await recordFreshness(svc);
  const [cls, dig, roll] = await Promise.all([svc.rpc("results_class_alerts" as never), svc.rpc("results_digest" as never),
    svc.rpc("results_telemetry_roll" as never)]);
  if (cls.error || dig.error || roll.error) return NextResponse.json({ error: "A results job failed" }, { status: 502 });
  return NextResponse.json({ classComingUp: Number(cls.data ?? 0), digest: Number(dig.data ?? 0), telemetryRows: Number(roll.data ?? 0), sourcesUpdated: fresh });
}
