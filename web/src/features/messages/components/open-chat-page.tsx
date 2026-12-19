import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { EmptyState } from "@core/ui";
import { isUuid } from "../domain/is-uuid";
import { openChat, type ChatOf } from "../services/open-chat";

export const openChatMetadata: Metadata = { title: "Group chat" };

// /messages/g/[id] and /messages/team/[id]: opens the group's or team's one chat and goes straight to it.
async function OpenChat(of: ChatOf, params: Promise<{ id: string }>) {
  const { id } = await params;
  const r = isUuid(id) ? await openChat(of, id) : null;
  if (r?.ok) redirect(`/messages/${r.data}`);
  const who = of === "group" ? "group" : "team";
  return (
    <div className="mx-auto max-w-[760px]">
      <EmptyState icon="envelope" title={`You can't open this ${who} chat`}
        body={r && !r.ok ? r.error : `Only members of the ${who} can read and write here.`}
        action={{ label: "Back to messages", href: "/messages?tab=groups" }} />
    </div>
  );
}

export const GroupChatPage = ({ params }: { params: Promise<{ id: string }> }) => OpenChat("group", params);
export const TeamChatPage = ({ params }: { params: Promise<{ id: string }> }) => OpenChat("team", params);
