import type { Metadata } from "next";
import { ChatView } from "@/components/chat/chat-view";
import { deepAvailable } from "@/lib/ai";

export const metadata: Metadata = { title: "Chat" };

export default function NewChatPage() {
  return <ChatView conversationId={null} initial={[]} deepAvailable={deepAvailable()} />;
}
