import { NextResponse } from "next/server";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function GET() {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const sb = await supabaseServer();
  const { data, error } = await sb.from("proactive_nudges").select("id, href, card_title, status").eq("status", "queued");
  if (error) return NextResponse.json({ cards: [] });
  return NextResponse.json({ cards: data ?? [] });
}
