import "server-only";
import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/barn-team";
import { supabaseService } from "@core/supabase/service";

export async function adminWatchCron(request: Request) {
  if (!cronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  const svc = supabaseService();
  const res = svc ? await svc.rpc("svc_watch") : null;
  if (!res || res.error) return NextResponse.json({ ok: false }, { status: 500 });
  return NextResponse.json({ ok: true, ...(res.data as Record<string, unknown>) });
}
