import { NextResponse } from "next/server";
import { z } from "zod";
import type { ModelMessage } from "ai";
import { supabaseServer, getMe } from "@/lib/supabase/server";
import { answer, NoModelAvailable } from "@/lib/ai";
import { buildTools, systemPrompt, type Action, type Citation } from "@/lib/chat-tools";

export const maxDuration = 60;

const Body = z.object({
  conversationId: z.string().uuid().nullable().optional(),
  message: z.string().trim().min(1).max(2000),
});

export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to chat." }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Type a question first (up to 2,000 characters)." }, { status: 400 });
  const { message } = parsed.data;
  const sb = await supabaseServer();

  const { data: quota } = await sb.rpc("chat_quota");
  if (quota === "minute") return NextResponse.json({ error: "That's a lot of questions at once. Wait a minute and send it again." }, { status: 429 });
  if (quota === "day") return NextResponse.json({ error: "You've reached today's question limit. It resets within 24 hours." }, { status: 429 });

  let conversationId = parsed.data.conversationId ?? null;
  if (!conversationId) {
    const { data, error } = await sb.rpc("chat_new", { p_title: message.slice(0, 60) });
    if (error) return NextResponse.json({ error: "Could not start a chat. Try again." }, { status: 500 });
    conversationId = data as string;
  }

  const { data: history, error: histErr } = await sb.rpc("chat_messages", { p_conversation: conversationId });
  if (histErr || (parsed.data.conversationId && (history ?? []).length === 0))
    return NextResponse.json({ error: "Chat not found." }, { status: 404 });
  const { error: saveErr } = await sb.rpc("chat_add_message", { p_conversation: conversationId, p_role: "user", p_content: message });
  if (saveErr) return NextResponse.json({ error: "Could not save your message. Try again." }, { status: 500 });

  const messages: ModelMessage[] = [
    ...((history ?? []) as { role: "user" | "assistant"; content: string }[]).slice(-20).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: message },
  ];
  const citations: Citation[] = [];
  const actions: Action[] = [];

  try {
    const result = await answer({ system: systemPrompt(), messages, tools: buildTools(sb, citations, actions) });
    const text = result.text.trim() || "I couldn't put an answer together that time. Ask again, maybe with a few more details.";
    const used = citations.filter((c) => text.includes(`[${c.id}]`));
    await sb.rpc("chat_add_message", {
      p_conversation: conversationId, p_role: "assistant", p_content: text,
      p_citations: used, p_actions: actions, p_model: result.model,
    });
    return NextResponse.json({ conversationId, reply: { role: "assistant", content: text, citations: used, actions, model: result.model } });
  } catch (e) {
    const busy = e instanceof NoModelAvailable;
    console.error("chat failed", (e as Error).message);
    return NextResponse.json(
      { conversationId, error: busy ? "The answer service is busy right now. Wait a minute and send it again." : "Something went wrong answering. Send it again." },
      { status: 503 },
    );
  }
}
