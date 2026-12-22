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
  const notebookId = crypto.randomUUID();
  const docId = crypto.randomUUID();
  const chunkId = crypto.randomUUID();
  const visibility = body.visibility === "public" ? "public" : "private";
  const { error: nErr } = await sb.from("knowledge_notebooks").insert({
    id: notebookId, thing_uuid: notebookId, title: body.title, visibility, owner_user_id: me.userId, tenant_uuid: me.userId,
  });
  if (nErr) return NextResponse.json({ error: "Notebook didn't save." }, { status: 503 });
  const { error: nReg } = await sb.rpc("knowledge_register_thing", { p_id: notebookId, p_home: "horsegpt.knowledge_notebooks", p_owner: me.userId });
  if (nReg) return NextResponse.json({ error: "Notebook was not registered." }, { status: 503 });
  const { error: dErr } = await sb.from("knowledge_docs").insert({ id: docId, notebook_id: notebookId, thing_uuid: docId, title: body.title, doc_sha256: notebookId });
  if (dErr) return NextResponse.json({ error: "Document didn't save." }, { status: 503 });
  const { error: dReg } = await sb.rpc("knowledge_register_thing", { p_id: docId, p_home: "horsegpt.knowledge_docs", p_owner: me.userId });
  if (dReg) return NextResponse.json({ error: "Document was not registered." }, { status: 503 });
  const { error: cErr } = await sb.from("knowledge_vault_chunks").insert({
    id: chunkId, notebook_id: notebookId, doc_id: docId, thing_uuid: chunkId, body: body.body, doc_sha256: notebookId, rule_code: "UPLOAD", page_no: 1, org_label: "Upload",
  });
  if (cErr) return NextResponse.json({ error: "Chunk didn't save." }, { status: 503 });
  const { error: cReg } = await sb.rpc("knowledge_register_thing", { p_id: chunkId, p_home: "horsegpt.knowledge_vault_chunks", p_owner: me.userId });
  if (cReg) return NextResponse.json({ error: "Chunk was not registered." }, { status: 503 });
  return NextResponse.json({ ok: true, notebookId });
}
