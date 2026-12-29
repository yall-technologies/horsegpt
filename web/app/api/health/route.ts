import { NextResponse } from "next/server";
import { supabaseService } from "@core/supabase/service";
import { monthlyCap } from "@core/ai";

const PERCENT = 100;

export async function GET() {
  const sb = supabaseService();
  // Five checks that don't depend on each other, side by side.
  const [settings, cap, warnRow, buckets, stuck] = await Promise.all([
    sb ? sb.from("system_settings").select("key").limit(1) : null,
    monthlyCap().catch(() => ({ paused: false, spent: 0, cap: 0 })),
    sb ? sb.from("system_settings").select("value").eq("key", "health_ai_warn_pct").maybeSingle() : null,
    sb ? sb.storage.listBuckets() : null,
    sb ? sb.from("webhook_events").select("id", { count: "exact", head: true }).in("status", ["failed", "dead"]) : null,
  ]);
  const db = settings ? !settings.error : false;
  const warnPct = typeof warnRow?.data?.value === "number" ? warnRow.data.value : null;
  const warn = warnPct !== null && cap.cap > 0 && (cap.spent / cap.cap) * PERCENT >= warnPct;
  const storage = buckets ? !buckets.error : false;
  return NextResponse.json({
    ok: db && storage,
    db,
    auth: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
    stripe: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
    ai: !cap.paused,
    storage,
    ai_warn: warn,
    dlq: stuck?.count ?? 0,
  });
}
