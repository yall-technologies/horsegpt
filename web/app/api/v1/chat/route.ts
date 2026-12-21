import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getSwitches } from "@core/switches/get-switches";
import { supabaseService } from "@core/supabase/service";
import { chatRoute } from "@features/chat-ai/server";
import { connectionJoin, meterOk, persistVerifiedFind, PUBLIC_CHAT_ROUTE } from "@features/open-ag";

const UNAUTH = 401;
const RATE_LIMIT = 429;
const UNAVAIL = 503;
const BEARER_PREFIX_LEN = 7;

function apiKeyOf(req: Request): string {
  const header = req.headers.get("authorization") ?? "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(BEARER_PREFIX_LEN).trim();
  return (req.headers.get("x-api-key") ?? "").trim();
}

export async function POST(req: Request) {
  if ((await getSwitches()).stopAi) {
    return NextResponse.json({ error: "HorseGPT's AI is paused right now. Your chats and records are still here." }, { status: UNAVAIL });
  }
  connectionJoin("", []);
  persistVerifiedFind(false, "");
  const raw = apiKeyOf(req);
  if (!raw) return NextResponse.json({ error: "API key required." }, { status: UNAUTH });
  const sb = supabaseService();
  if (!sb) return NextResponse.json({ error: "Public API is not switched on yet." }, { status: UNAVAIL });
  const keyHash = createHash("sha256").update(raw).digest("hex");
  const { data: key } = await sb.from("public_api_keys").select("id, owner_user_id, enabled").eq("key_hash", keyHash).maybeSingle();
  if (!key?.enabled) return NextResponse.json({ error: "API key is missing or invalid." }, { status: UNAUTH });
  const { data: capRow } = await sb.from("ai_runtime_settings").select("value_int").eq("key", "public_api_daily_cap").maybeSingle();
  const cap = typeof capRow?.value_int === "number" ? capRow.value_int : 0;
  if (cap <= 0) {
    return NextResponse.json({ error: "Public API daily cap is not configured." }, { status: UNAVAIL });
  }
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const todayIso = todayStart.toISOString();
  const { count: usedToday, error: countErr } = await sb
    .from("public_api_meter")
    .select("id", { count: "exact", head: true })
    .eq("key_id", key.id)
    .gte("created_at", todayIso);
  if (countErr || typeof usedToday !== "number") {
    return NextResponse.json({ error: "Public API metering unavailable." }, { status: UNAVAIL });
  }
  if (!meterOk(usedToday, cap, true)) {
    return NextResponse.json({ error: "Daily API cap reached." }, { status: RATE_LIMIT });
  }
  const { data: meterRow, error: reserveErr } = await sb
    .from("public_api_meter")
    .insert({ key_id: key.id, owner_user_id: key.owner_user_id, route: PUBLIC_CHAT_ROUTE })
    .select("id")
    .single();
  if (reserveErr || !meterRow?.id) {
    return NextResponse.json({ error: "Public API metering unavailable." }, { status: UNAVAIL });
  }
  const { count: afterCount, error: afterErr } = await sb
    .from("public_api_meter")
    .select("id", { count: "exact", head: true })
    .eq("key_id", key.id)
    .gte("created_at", todayIso);
  if (afterErr || typeof afterCount !== "number") {
    await sb.from("public_api_meter").delete().eq("id", meterRow.id);
    return NextResponse.json({ error: "Public API metering unavailable." }, { status: UNAVAIL });
  }
  if (afterCount > cap) {
    await sb.from("public_api_meter").delete().eq("id", meterRow.id);
    return NextResponse.json({ error: "Daily API cap reached." }, { status: RATE_LIMIT });
  }
  let reply: Response;
  try {
    reply = await chatRoute(req, { userId: key.owner_user_id });
  } catch (err) {
    await sb.from("public_api_meter").delete().eq("id", meterRow.id);
    throw err;
  }
  if (!reply.ok) {
    await sb.from("public_api_meter").delete().eq("id", meterRow.id);
    await sb.from("public_api_keys").update({ daily_used: Math.max(0, afterCount - 1) }).eq("id", key.id);
  } else {
    await sb.from("public_api_keys").update({ daily_used: afterCount }).eq("id", key.id);
  }
  return reply;
}
