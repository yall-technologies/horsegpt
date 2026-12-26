import { EmptyState } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { getGroup } from "@/lib/data/groups";
import { isSlug } from "@/lib/groups-core";
import { LoadFailed } from "@/components/social/states";
import { chatHead } from "../../services/chat-head";
import { sendDue } from "../../services/send-due";
import { ChatScreen } from "./chat-screen";

/** A group's chat at the group's own address. It is the same chat that shows in Messages. */
export async function GroupChatPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [page, me] = await Promise.all([isSlug(slug) ? getGroup(slug) : null, getMe()]);
  const group = page?.rows[0];
  if (page?.state === "error") return <LoadFailed what="this group" href={`/groups/${slug}/chat`} />;
  if (page?.state === "missing") return <EmptyState icon="chat" title="Group chat isn't switched on yet" body="Nothing was lost. Try again later." action={{ label: "Back to groups", href: "/groups" }} />;
  if (!group || !me) return <EmptyState icon="chat" title="This group isn't here" body="It may have been removed, or you're not in it." action={{ label: "Find groups", href: "/groups?show=find" }} />;
  if (group.my_status !== "active") return <EmptyState icon="lock" title="The group chat is for members" body={`Join ${group.name} to read and write in its chat.`} action={{ label: "See the group", href: `/groups/${slug}` }} />;
  await sendDue();
  const { head } = await chatHead(group.id);
  return head ? <ChatScreen head={head} me={me.userId} home={`/groups/${slug}`} /> : <LoadFailed what="the group chat" href={`/groups/${slug}/chat`} />;
}
