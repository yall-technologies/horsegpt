import "server-only";
import { NextResponse } from "next/server";
import { supabaseService } from "@core/supabase/service";
import { cronAllowed } from "./cron-auth";

// Timer for the content console: publishes scheduled posts that are due. Called with Authorization: Bearer <CRON_SECRET>.
export async function socialPublishGet(req: Request) {
  if (!cronAllowed(req.headers.get("authorization"))) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const svc = supabaseService();
  if (!svc) return NextResponse.json({ error: "Server settings are missing" }, { status: 503 });
  const { data, error } = await svc.rpc("social_publish_due");
  if (error) return NextResponse.json({ error: "Could not publish" }, { status: 502 });
  return NextResponse.json({ posted: data ?? 0 });
}
