import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { EmptyState } from "@core/ui";
import { isUuid } from "../domain/is-uuid";
import type { Sent } from "../domain/messages-data-shared";
import { openChat } from "../services/open-chat";
import { openPageChat } from "../services/open-page-chat";

export const openChatMetadata: Metadata = { title: "Messages" };

// Opens one shared or private chat and goes straight to it; a refusal shows the reason with a way back.
// /messages/g/[id] (group), /messages/team/[id] (team), /messages/p/[page]/reply (my private conversation with a page).
async function OpenChat(id: string, open: (id: string) => Promise<Sent<string>>, what: string, back: string) {
  const r = isUuid(id) ? await open(id) : null;
  if (r?.ok) redirect(`/messages/${r.data}`);
  return (
    <div className="mx-auto max-w-[760px]">
      <EmptyState icon="envelope" title={`You can't open this ${what}`}
        body={r && !r.ok ? r.error : `Only members can read and write here.`} action={{ label: "Go back", href: back }} />
    </div>
  );
}

type P = { params: Promise<{ id: string }> };
type PageP = { params: Promise<{ page: string }> };
export const GroupChatPage = async ({ params }: P) =>
  OpenChat((await params).id, (id) => openChat("group", id), "group chat", "/messages?tab=groups");
export const TeamChatPage = async ({ params }: P) =>
  OpenChat((await params).id, (id) => openChat("team", id), "team chat", "/messages?tab=groups");
export const PageReplyPage = async ({ params }: PageP) => {
  const { page } = await params;
  return OpenChat(page, (id) => openPageChat("inbox", id), "conversation with this page", `/messages/p/${page}`);
};
