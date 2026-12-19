import "server-only";
import { NextResponse } from "next/server";
import { supabaseService } from "@core/supabase/service";
import { cronAllowed } from "../console/cron-auth";
import { DAY_MS, ISO_DAY } from "../config/caps";

// Nightly timer for insights (W39): rebuilds yesterday and today from the source rows. Safe to run again.
export async function socialInsightsGet(req: Request) {
  if (!cronAllowed(req.headers.get("authorization"))) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const svc = supabaseService();
  if (!svc) return NextResponse.json({ error: "Server settings are missing" }, { status: 503 });
  const days = [new Date(Date.now() - DAY_MS), new Date()].map((d) => d.toISOString().slice(0, ISO_DAY));
  let rows = 0;
  for (const day of days) {
    const { data, error } = await svc.rpc("social_rollup_insights", { p_day: day });
    if (error) return NextResponse.json({ error: "Could not roll up insights" }, { status: 502 });
    rows += Number(data ?? 0);
  }
  return NextResponse.json({ days, rows });
}
