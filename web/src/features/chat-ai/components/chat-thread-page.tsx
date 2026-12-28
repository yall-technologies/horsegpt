import { pausedLine } from "../services/paused-line";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";
import { ChatView, type Msg } from "./chat-view";
import { myRatings } from "../services/my-ratings";
import { presetLabels } from "@core/ai";
import { getSwitches } from "@core/switches/get-switches";
import { liveNumbers } from "@core/policy/live";

const BARE_600 = 600;
export const chatThreadMetadata: Metadata = { title: "Chat" };

export async function ChatThreadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string }> }) {
  const { id } = await params;
  const { q } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sb = await supabaseServer();
  const [{ data, error }, { data: list }, sw] = await Promise.all([
    sb.rpc("chat_messages", { p_conversation: id }),
    sb.rpc("chat_list"),
    getSwitches(),
  ]);
  if (error) throw new Error("chat load failed");
  const msgs = (data ?? []) as Msg[];
  if (msgs.length === 0) notFound();
  const rated = await myRatings(msgs.flatMap((m) => (m.role === "assistant" && m.id ? [m.id] : [])));
  const title = ((list ?? []) as { id: string; title: string }[]).find((c) => c.id === id)?.title;
  return (
    <ChatView key={id} conversationId={id} title={title} labels={await presetLabels()} maxChars={(await liveNumbers(["chat_question_max_chars"] as const)).chat_question_max_chars} draft={q?.slice(0, BARE_600)}
      switches={{ voice: sw.voice, camera: sw.camera, video: sw.video }} paused={sw.stopAi ? await pausedLine() : null}
      initial={msgs.map((m) => ({ id: m.id, rating: m.id ? rated.get(m.id) : undefined, role: m.role, content: m.content, citations: m.citations, actions: m.actions, model: m.model }))} />
  );
}
