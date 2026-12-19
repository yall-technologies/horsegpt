import Link from "next/link";
import { ThemePicker } from "./theme-picker";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { CopyButton } from "@core/ui/copy-button";
import { isUuid } from "../domain/is-uuid";
import { chatMembers } from "../services/chat-members";
import { chatIsAdmin } from "../services/chat-is-admin";
import { chatWelcome } from "../services/chat-welcome";
import { threadInfo } from "../services/thread-info";
import { switchOn } from "../services/switch-on";
import { chatAdminAction } from "../actions/chat-admin-action";
import { inviteLinkAction } from "../actions/invite-link-action";
import { isInviteToken } from "../domain/invite-token";
import { MemberTagForm } from "./member-tag-form";
import { OwnerHandoverForm } from "./owner-handover-form";

export const chatInfoMetadata: Metadata = { title: "Chat info" };
type Search = Promise<{ link?: string }>;

// /messages/[id]/info (BarnLine M22): people with their tags, my tag and nickname, the welcome note and the invite
// link (chat admins), handing the chat to a new owner (the owner), and the way to photos, files and links.
export async function ChatInfoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const back = <Link href={`/messages/${isUuid(id) ? id : ""}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Back to the conversation</Link>;
  const people = isUuid(id) ? await chatMembers(id) : null;
  if (!people) return <div className="mx-auto grid max-w-[760px] gap-3">{back}<EmptyState icon="chat" title="This chat isn't here" body="You may not be in it." /></div>;
  const [admin, welcome, info, tags, links, handover] = await Promise.all([chatIsAdmin(id), chatWelcome(id), threadInfo(id), switchOn("messages_labels_on"), switchOn("messages_invite_links_on"), switchOn("messages_owner_handover_on")]);
  const nicknames = info.rows[0]?.kind === "direct" && await switchOn("messages_nicknames_on");
  const isGroup = info.rows[0]?.kind === "group";
  const iOwn = handover && people.some((m) => m.me && m.role === "owner");
  const hidden = (tool: string) => <><input type="hidden" name="thread" value={id} /><input type="hidden" name="tool" value={tool} /></>;
  const invitePath = isInviteToken(sp.link) ? `/messages/join/${sp.link}` : null;
  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      {back}
      <h1 className="text-[24px]">Chat info</h1>
      <Link href={`/messages/${id}/media`} className="inline-flex min-h-12 items-center justify-between rounded-[14px] border border-line bg-card px-4 font-semibold">Photos, files and links<Icon name="chevronRight" size={18} /></Link>
      <ThemePicker threadId={id} />
      <section className="grid gap-2" aria-label="People">
        <h2 className="text-[18px]">People</h2>
        <ul className="grid gap-2">
          {people.map((m) => (
            <li key={m.link} className="grid gap-2 rounded-[14px] border border-line bg-card p-3">
              <span className="font-semibold">{m.nickname ? `${m.nickname} (${m.name})` : m.name}{m.me && " · You"}
                {m.role !== "member" && <span className="ml-2 text-[13px] text-muted">{m.role === "owner" ? "Owner" : "Admin"}</span>}
                {tags && m.label && <span className="ml-2 rounded-full border border-line px-2 text-[13px]">{m.label}</span>}</span>
              {tags && (m.me || admin) ? <MemberTagForm threadId={id} m={m} /> : nicknames && !m.me && <MemberTagForm threadId={id} m={m} nicknameOnly />}
              {iOwn && !m.me && <OwnerHandoverForm threadId={id} m={m} />}
            </li>
          ))}
        </ul>
      </section>
      {admin && (
        <form action={chatAdminAction} className="grid gap-2">{hidden("welcome")}
          <label className="grid gap-1 font-semibold">Welcome note
            <textarea name="text" defaultValue={welcome ?? ""} maxLength={1000} rows={3} className="input font-normal" placeholder="What new people should know first" />
          </label>
          <button type="submit" className="btn btn-secondary min-h-12 justify-self-start">Save welcome note</button>
        </form>
      )}
      {admin && isGroup && links && (
        <section className="grid gap-2" aria-label="Invite link">
          <h2 className="text-[18px]">Invite link</h2>
          <p className="text-[14.5px] text-muted">Anyone in HorseGPT with the link can ask to join. The group&rsquo;s own join rule still decides.</p>
          {sp.link === "refused" && <p role="alert" className="text-[14.5px]">The link couldn&rsquo;t be made. Try again.</p>}
          {invitePath && <div className="flex flex-wrap items-center gap-2"><code className="break-all text-[14px]">{invitePath}</code><CopyButton path={invitePath} label="Copy link" /></div>}
          <div className="flex flex-wrap gap-2">
            <form action={inviteLinkAction}><input type="hidden" name="thread" value={id} />
              <button type="submit" className="btn btn-secondary min-h-12">{invitePath ? "Refresh" : "Show invite link"}</button></form>
            <form action={inviteLinkAction}><input type="hidden" name="thread" value={id} /><input type="hidden" name="reset" value="1" />
              <button type="submit" className="btn btn-ghost min-h-12">Make a new link (old one stops working)</button></form>
          </div>
        </section>
      )}
    </div>
  );
}
