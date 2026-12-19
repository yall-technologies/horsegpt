import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseServer, getMe } from "@core/supabase/server";

// The Stop button. Records the request in the database (the answer may be running on another server instance);
// the stream sees it within about a second, stops the model and saves what was written so far.
const Body = z.object({ conversationId: z.string().uuid() });

export async function chatStopRoute(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to chat." }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Missing chat." }, { status: 400 });
  const sb = await supabaseServer();
  const { error } = await sb.rpc("chat_stop_request", { p_conversation: parsed.data.conversationId });
  if (error) return NextResponse.json({ error: "Chat not found." }, { status: error.code === "42501" ? 404 : 500 });
  return NextResponse.json({ ok: true });
}
