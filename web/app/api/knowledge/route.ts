import { NextResponse } from "next/server";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => null) as { notebook?: string; query?: string; embedding?: number[] } | null;
  if (!body?.notebook || !body.query) return NextResponse.json({ error: "Need a notebook and a query." }, { status: 400 });
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("search_knowledge_chunks", {
    p_notebook: body.notebook, p_query: body.query, p_limit: null, p_query_embedding: body.embedding ?? null,
  });
  if (error) return NextResponse.json({ error: "Knowledge search is not switched on yet." }, { status: 503 });
  const rows = Array.isArray(data) ? data : [];
  if (rows.length === 0) return NextResponse.json({ refused: true, text: "I cannot answer without a cited rule." });
  return NextResponse.json({ refused: false, hits: rows });
}

export async function PUT(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => null) as { title?: string; body?: string; visibility?: string } | null;
  if (!body?.title || !body.body) return NextResponse.json({ error: "Need a title and text." }, { status: 400 });
  const sb = await supabaseServer();
  // One call: the notebook, its document and its text all save, or none do.
  const { data: notebookId, error } = await sb.rpc("knowledge_notebook_add", {
    p_title: body.title, p_body: body.body, p_visibility: body.visibility === "public" ? "public" : "private",
  });
  if (error || !notebookId) return NextResponse.json({ error: "Notebook didn't save." }, { status: 503 });
  return NextResponse.json({ ok: true, notebookId });
}
