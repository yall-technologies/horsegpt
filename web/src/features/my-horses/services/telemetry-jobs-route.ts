import "server-only";
import { NextResponse } from "next/server";
import { supabaseService } from "@core/supabase/service";

// GET /api/cron/my-horses, called every 15 minutes with  Authorization: Bearer <CRON_SECRET>: counts today's My Horses
// measurements from the database, then checks the alert rules (one alert per rule per period).
export async function telemetryJobsRoute(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  const svc = supabaseService();
  if (!svc) return NextResponse.json({ error: "Server settings are missing" }, { status: 502 });
  const roll = await svc.rpc("my_horses_telemetry_roll", {});
  const alerts = roll.error ? null : await svc.rpc("my_horses_alerts_run", {});
  if (roll.error || !alerts || alerts.error) return NextResponse.json({ error: "Could not run the My Horses checks" }, { status: 502 });
  return NextResponse.json({ counted: roll.data, newAlerts: alerts.data });
}
