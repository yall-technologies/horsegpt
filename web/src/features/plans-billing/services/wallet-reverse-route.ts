import "server-only";
import { NextResponse } from "next/server";
import { getMe, supabaseServer } from "@core/supabase/server";
import { ledgerReverseError } from "../domain/ledger-reverse-errors";

// Admin POST reverses a ledger tx. Wallet GET never calls this.
export async function walletReverseRoute(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to reverse." }, { status: 401 });
  if (!me.isAdmin) return NextResponse.json({ error: "Only an admin can reverse." }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { tx_id?: string; reason?: string } | null;
  if (!body?.tx_id) return NextResponse.json({ error: "Need a ledger tx." }, { status: 400 });
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("lane4_reverse_ledger", { p_tx: body.tx_id, p_reason: body.reason ?? "admin ledger reverse" });
  if (error) {
    const { status, message } = ledgerReverseError(error.message);
    return NextResponse.json({ error: message }, { status });
  }
  return NextResponse.json({ ok: true, reversal: data });
}
