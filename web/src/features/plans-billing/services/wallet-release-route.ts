import "server-only";
import { NextResponse } from "next/server";
import { getMe, supabaseServer } from "@core/supabase/server";

// Explicit POST releases a Gate 2 payout. Wallet GET never calls this.
export async function walletReleaseRoute(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to release." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { payout_id?: string } | null;
  if (!body?.payout_id) return NextResponse.json({ error: "Need a payout." }, { status: 400 });
  const sb = await supabaseServer();
  const ready = await sb.rpc("lane4_gate2_ready", { p_owner: me.userId });
  if (ready.data !== true) return NextResponse.json({ error: "Gate 2 is locked.", result: "held" }, { status: 409 });
  const { data, error } = await sb.rpc("lane4_release_payout", { p_owner: me.userId, p_payout: body.payout_id });
  if (error?.message.includes("HG_FACE_ID")) return NextResponse.json({ error: "Check Face ID to release this.", need: "face_id" }, { status: 403 });
  if (error) return NextResponse.json({ error: "Release failed." }, { status: 500 });
  if (data !== "released") return NextResponse.json({ error: "Payout is still locked.", result: data }, { status: 409 });
  return NextResponse.json({ ok: true, result: data });
}
