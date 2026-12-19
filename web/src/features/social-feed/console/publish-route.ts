import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseService } from "@core/supabase/service";

// Timer for the content console: publishes scheduled posts that are due. Called with Authorization: Bearer <CRON_SECRET>.
const digest = (s: string) => createHash("sha256").update(s).digest();

function allowed(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  return timingSafeEqual(digest(header), digest(`Bearer ${secret}`));
}

export async function socialPublishGet(req: Request) {
  if (!allowed(req.headers.get("authorization"))) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const svc = supabaseService();
  if (!svc) return NextResponse.json({ error: "Server settings are missing" }, { status: 503 });
  const { data, error } = await svc.rpc("social_publish_due");
  if (error) return NextResponse.json({ error: "Could not publish" }, { status: 502 });
  return NextResponse.json({ posted: data ?? 0 });
}
