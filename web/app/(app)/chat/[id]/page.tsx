import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { ChatBox, type Msg } from "@/components/chat-box";
import { deleteChat } from "../actions";
import { ConfirmButton } from "@/components/confirm-button";

export const metadata: Metadata = { title: "Chat" };

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("chat_messages", { p_conversation: id });
  if (error) throw new Error("chat load failed");
  const msgs = (data ?? []) as Msg[];
  if (msgs.length === 0) notFound();
  return (
    <div className="grid gap-3 max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/chat" className="inline-flex min-h-11 items-center">← All chats</Link>
        <form action={deleteChat}>
          <input type="hidden" name="id" value={id} />
          <ConfirmButton label="Delete this chat" confirmLabel="Tap again to delete this chat" />
        </form>
      </div>
      <ChatBox conversationId={id} initial={msgs.map((m) => ({ role: m.role, content: m.content, citations: m.citations, actions: m.actions }))} />
    </div>
  );
}
