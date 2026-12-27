import { EmptyState, PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { LoadFailed } from "@/components/social/states";
import { isUuid } from "@/lib/social-core";
import { sendDue } from "../../services/send-due";
import { chatHead } from "../../services/chat-head";
import { ChatScreen } from "./chat-screen";

export async function ChatPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ at?: string }> }) {
  const [{ id }, { at }, me] = await Promise.all([params, searchParams, getMe()]);
  if (!isUuid(id)) return <PageHeader title="Conversation" sub="That chat link is not valid." />;
  await sendDue();
  const { head, state } = await chatHead(id);
  if (state === "error") return <LoadFailed what="this conversation" href={`/messages/${id}`} />;
  if (!head || !me) return <EmptyState icon="chat" title="This conversation isn't here" body="It may have been removed, or you aren't in it." action={{ label: "All messages", href: "/messages" }} />;
  return <ChatScreen head={head} me={me.userId} at={at} />;
}
