import { pausedLine } from "../services/paused-line";
import type { Metadata } from "next";
import { ChatView } from "./chat-view";
import { presetLabels } from "@core/ai";
import { getSwitches } from "@core/switches/get-switches";
import { liveNumbers } from "@core/policy/live";
import { redirect } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";

const BARE_3 = 3;
const BARE_60 = 60;
const BARE_600 = 600;
const BARE_1000 = 1000;
export const chatMetadata: Metadata = { title: "Chat" };

// /chat?q=... starts the box with that text (area helpers use it to open the chat with their context).
// 1.13: every "Ask about this horse" / area helper question opened a brand-new chat, so one morning made a pile of
// one-question chats. A question sent here now continues your chat from the last 3 hours (the box is filled, you tap
// Send); "New chat" still starts a fresh one (?new=1, and the New chat button never passes q).
const CONTINUE_MS = BARE_3 * BARE_60 * BARE_60 * BARE_1000;

async function recentChatId(): Promise<string | null> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("chat_list");
  const since = Date.now() - CONTINUE_MS;
  const recent = ((data ?? []) as { id: string; updated_at: string; archived: boolean; mine: boolean }[])
    .filter((c) => c.mine && !c.archived && new Date(c.updated_at).getTime() > since)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
  return recent?.id ?? null;
}

export async function NewChatPage({ searchParams }: { searchParams: Promise<{ q?: string; new?: string }> }) {
  const [{ q, new: fresh }, sw] = await Promise.all([searchParams, getSwitches()]);
  if (q && !fresh) {
    const recent = await recentChatId();
    if (recent) redirect(`/chat/${recent}?${new URLSearchParams({ q: q.slice(0, BARE_600) })}`);
  }
  return <ChatView conversationId={null} initial={[]} labels={await presetLabels()} maxChars={(await liveNumbers(["chat_question_max_chars"] as const)).chat_question_max_chars} draft={q?.slice(0, BARE_600)}
    switches={{ voice: sw.voice, camera: sw.camera, video: sw.video }} paused={sw.stopAi ? await pausedLine() : null} />;
}
