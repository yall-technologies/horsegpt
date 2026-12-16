import type { Metadata } from "next";
import { ChatView } from "@/components/chat/chat-view";
import { deepAvailable } from "@/lib/ai";
import { getSwitches } from "@/lib/switches";

export const metadata: Metadata = { title: "Chat" };

// /chat?q=... starts the box with that text (area helpers use it to open the chat with their context).
export default async function NewChatPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [{ q }, sw] = await Promise.all([searchParams, getSwitches()]);
  return <ChatView conversationId={null} initial={[]} deepAvailable={deepAvailable()} draft={q?.slice(0, 600)}
    switches={{ voice: sw.voice, camera: sw.camera, video: sw.video }} paused={sw.stopAi} />;
}
