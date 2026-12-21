import { NextResponse } from "next/server";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => null) as { notebook?: string; query?: string } | null;
  if (!body?.notebook || !body.query) return NextResponse.json({ error: "Need a notebook and a query." }, { status: 400 });
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("search_knowledge_chunks", { p_notebook: body.notebook, p_query: body.query, p_limit: null });
  if (error) return NextResponse.json({ error: "Knowledge search is not switched on yet." }, { status: 503 });
  const rows = Array.isArray(data) ? data : [];
  if (rows.length === 0) return NextResponse.json({ refused: true, text: "I cannot answer without a cited rule." });
  return NextResponse.json({ refused: false, hits: rows });
}
