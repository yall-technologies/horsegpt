import { NextResponse, after } from "next/server";
import { z } from "zod";
import type { ModelMessage } from "ai";
import { supabaseServer, getMe } from "@/lib/supabase/server";
import { answer, streamAnswer, NoModelAvailable } from "@/lib/ai";
import { buildTools, savedResearchFor, systemPrompt, type Action, type Citation } from "@/lib/chat-tools";
import { intentAction, parseIntent } from "@/lib/market/intent";
import { citedIds } from "@/lib/answer-format";
import { agentTools, AGENT_PROMPT } from "@/lib/agent/tools";
import { getLang } from "@/lib/i18n/server";
import { isLang } from "@/lib/i18n";

// Several searches plus a long answer can take over a minute.
export const maxDuration = 120;

const Body = z.object({
  conversationId: z.string().uuid().nullable().optional(),
  message: z.string().trim().min(1).max(2000),
  model: z.enum(["fast", "deep"]).optional(),
  // true: answer as a stream of JSON lines (the chat screen). Otherwise one JSON reply (scripts, tests).
  stream: z.boolean().optional(),
});

const EMPTY = "I couldn't put an answer together that time. Ask again, maybe with a few more details.";
const BUSY = "HorseGPT can't reach its answer service right now. Send it again in a minute. If it keeps happening, email support@horsegpt.com.";
const READY = "Here's what I found. Tap a button below to open it, already filled in.";
const FAILED = "Something went wrong answering. Send it again.";

// Lines sent while streaming:
//   {type:"meta", conversationId}          first line
//   {type:"step"}                          new model step: drop text shown so far
//   {type:"text", text}                    more answer text
//   {type:"tool", name}                    looking something up (web, registry, rulebooks…)
//   {type:"sources", citations}            sources found so far
//   {type:"done", reply}                   final saved answer
//   {type:"error", error}                  plain-words problem
export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to chat." }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Type a question first (up to 2,000 characters)." }, { status: 400 });
  const { message } = parsed.data;
  const choice = parsed.data.model ?? "fast";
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
  // Answer in the member's language: their saved setting, else this device's choice.
  const { data: prefs } = await sb.rpc("settings_get");
  const savedLang = ((Array.isArray(prefs) ? prefs[0] : prefs) as { language?: string | null } | null)?.language;
  const citations: Citation[] = [];
  const actions: Action[] = [];
  const background: Promise<unknown>[] = [];
  // Horse wiki: check HorseGPT's saved facts before anything else (never blocks the answer if it fails).
  const saved = await savedResearchFor(message, citations).catch(() => null);
  const system = systemPrompt(isLang(savedLang) ? savedLang : await getLang()) + AGENT_PROMPT + (saved ?? "");
  const tools = {
    ...buildTools(sb, citations, actions, { question: message, conversationId, background, savedFirst: !!saved }),
    // "Do it for me": the AI acts in HorseGPT as this member (lib/agent).
    ...agentTools(actions, () => conversationId),
  };
  // Horse wiki: pages and facts found in this answer are saved after it is sent.
  const learned = () => Promise.allSettled(background);
  // A sentence that is a job to do ("bid $8,000 on lot 12", "sell Dobe") always carries the button that does it.
  const intent = parseIntent(message);
  const intentBtn = intent ? intentAction(intent) : null;
  if (intentBtn) actions.push(intentBtn);
  const HERE = "Here's what you asked for. Tap the button to carry on; it opens filled in, so one more tap finishes it.";

  async function save(text: string, model: string | null) {
    const ids = citedIds(text);
    const used = citations.filter((c) => ids.has(c.id));
    await sb.rpc("chat_add_message", {
      p_conversation: conversationId, p_role: "assistant", p_content: text,
      p_citations: used, p_actions: actions, p_model: model,
    });
    return { role: "assistant" as const, content: text, citations: used, actions, model };
  }

  if (!parsed.data.stream) {
    try {
      const result = await answer({ system, messages, tools, choice });
      const reply = await save(result.text.trim() || (actions.length ? READY : EMPTY), result.model);
      after(learned);
      return NextResponse.json({ conversationId, reply });
    } catch (e) {
      console.error("chat failed", (e as Error).message);
      if (intentBtn && e instanceof NoModelAvailable) return NextResponse.json({ conversationId, reply: await save(HERE, null) });
      return NextResponse.json({ conversationId, error: e instanceof NoModelAvailable ? BUSY : FAILED }, { status: 503 });
    }
  }

  // The answer is always finished and saved, even when the member leaves the page, locks the phone or presses
  // Stop: next time they open the chat the full answer is there. (Before 2026-12-16 a closed page threw the
  // answer away and left the question with no reply.)
  const stop = new AbortController();
  const enc = new TextEncoder();
  let finish: () => void = () => {};
  const finished = new Promise<void>((r) => { finish = r; });
  after(() => finished.then(learned));
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (o: unknown) => { try { controller.enqueue(enc.encode(JSON.stringify(o) + "\n")); } catch { /* reader gone */ } };
      send({ type: "meta", conversationId });
      let text = "";
      let sourcesSent = 0;
      try {
        let model = "";
        for await (const ev of streamAnswer({ system, messages, tools, choice, signal: stop.signal })) {
          if (ev.type === "step") { text = ""; send({ type: "step" }); }
          else if (ev.type === "text") { text += ev.text; send({ type: "text", text: ev.text }); }
          else if (ev.type === "tool") send({ type: "tool", name: ev.name });
          else if (ev.type === "tool-done" && citations.length > sourcesSent) { sourcesSent = citations.length; send({ type: "sources", citations }); }
          else if (ev.type === "done") model = ev.model;
        }
        send({ type: "done", reply: await save(text.trim() || (actions.length ? READY : EMPTY), model) });
      } catch (e) {
        if (stop.signal.aborted) {
          // Stopped by the member: keep what was written so far, so the chat reads the same next time.
          if (text.trim()) await save(text.trim() + "\n\n_(Stopped)_", null).catch(() => {});
        } else {
          console.error("chat failed", (e as Error).message);
          if (intentBtn && e instanceof NoModelAvailable) {
            send({ type: "text", text: HERE });
            send({ type: "done", reply: await save(HERE, null) });
            return;
          }
          send({ type: "error", error: e instanceof NoModelAvailable ? BUSY : FAILED });
        }
      } finally {
        try { controller.close(); } catch { /* already closed */ }
        finish();
      }
    },
    cancel() { /* reader gone: keep answering so the reply is saved */ },
  });
  return new Response(body, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
