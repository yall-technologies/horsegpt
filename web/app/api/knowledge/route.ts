import { NextResponse } from "next/server";
import { getMe } from "@core/supabase/server";
import { send } from "@features/learn/server";
import { isUuid } from "@/lib/learn-core";

export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => null) as { notebook?: string; query?: string } | null;
  if (!body?.notebook || !isUuid(body.notebook) || typeof body.query !== "string" || !body.query.trim()) {
    return NextResponse.json({ error: "Pick a vault and type what you're looking for." }, { status: 400 });
  }
  const r = await send<unknown[]>("vault_search", { p_vault: body.notebook, p_q: body.query });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 503 });
  if (!r.data?.length) return NextResponse.json({ refused: true, text: "I cannot answer without a cited rule." });
  return NextResponse.json({ refused: false, hits: r.data });
}
