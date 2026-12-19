import type { ReactNode } from "react";
import { initials } from "@/lib/social-core";
import { Avatar } from "@core/ui";
import type { Message } from "../services/list-messages";
import type { ThreadInfo } from "../services/thread-info";
import { KIND_LABEL } from "../domain/thread-kind";
import { MessageList } from "./message-list";
import { threadLinks } from "../services/thread-links";
import { MessageComposer } from "./message-composer";
import { LoadFailed } from "@/components/social/states";
import type { ActionSwitches } from "../services/action-switches";
import { PinnedBar } from "./pinned-bar";
import { ConversationLive } from "./conversation-live";
import { ConversationTools } from "./conversation-tools";
import { WelcomeBanner } from "./welcome-banner";
import { CallBar } from "./call-bar";

// A group or team chat (BarnLine M05 to M07): group name and size on top, bubbles with each sender's name, send box.
export async function GroupConversation({ info, msgs, page, before, back, on, replyTo, editing, tr }: {
  info: ThreadInfo; msgs: { state: string; rows: Message[] }; page: number; before: string | null; back: ReactNode;
  on: ActionSwitches; replyTo: Message | null; editing: Message | null; tr: { auto: string | null; translations: Map<string, string> };
}) {
  const title = info.title ?? KIND_LABEL[info.kind];
  const links = await threadLinks(msgs.rows);
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <div>{back}</div>
      <header className="flex items-center gap-3 rounded-[16px] border border-line bg-card p-3 md:p-4">
        <Avatar initials={initials(title)} size={48} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[21px] md:text-[24px]">{title}</h1>
          <p className="text-[14.5px] text-muted">{KIND_LABEL[info.kind]} · <span className="num">{info.member_count}</span> {info.member_count === 1 ? "member" : "members"}</p>
        </div>
      </header>
      <WelcomeBanner threadId={info.thread_id} />
      <ConversationTools threadId={info.thread_id} auto={tr.auto} showTranslate={on.autoTranslate} />
      <CallBar threadId={info.thread_id} threadKind={info.kind} />
      <PinnedBar threadId={info.thread_id} />
      <section aria-label="Messages" className="grid gap-2">
        {msgs.state === "error" ? <LoadFailed what="the messages" href={`/messages/${info.thread_id}`} /> : (
          <MessageList threadId={info.thread_id} rows={msgs.rows} page={page} before={before} otherName={null} otherReadAt={null} links={links} on={on} translations={tr.translations}
            empty="No messages yet. Say hello to the group." />
        )}
      </section>
      <ConversationLive threadId={info.thread_id} />
      <MessageComposer threadId={info.thread_id} replyTo={replyTo} editing={editing} canSchedule={on.scheduled} on={on} mentionAll={on.mentionAll && (info.kind === "group" || info.kind === "team")} />
    </div>
  );
}
