import { NextResponse } from "next/server";
import { supabaseService } from "@core/supabase/service";
import { monthlyCap } from "@core/ai";

export async function GET() {
  const sb = supabaseService();
  const db = sb ? !(await sb.from("system_settings").select("key").limit(1)).error : false;
  const cap = await monthlyCap().catch(() => ({ paused: false, spent: 0, cap: 0 }));
  const warn = cap.cap > 0 && cap.spent / cap.cap >= 0.8;
  const { count: dlq } = sb
    ? await sb.from("webhook_events").select("id", { count: "exact", head: true }).in("status", ["failed", "dead"])
    : { count: 0 };
  return NextResponse.json({
    ok: db,
    db,
    auth: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    stripe: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
    ai: !cap.paused,
    storage: true,
    ai_warn: warn,
    dlq: dlq ?? 0,
  });
}
