import type { ReactNode } from "react";
import { ChatBackground } from "./chat-background";
import { lastMineId } from "../domain/last-mine";
import { initials } from "@/lib/social-core";
import Link from "next/link";
import { Avatar, Icon } from "@core/ui";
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
import { switchOn } from "../services/switch-on";
import { pageTools } from "../services/page-tools";
import type { AiChatState } from "../services/catch-up-state";
import { CatchUpCard } from "./catch-up-card";
import { ProtectBanner } from "./protect-banner";
import { StreakBar } from "./streak-bar";
import { TimeTracker } from "./time-tracker";
import { safetyReads } from "../services/safety-reads";

// A group or team chat (BarnLine M05 to M07): group name and size on top, bubbles with each sender's name, send box.
export async function GroupConversation({ info, ai, msgs, page, before, back, on, replyTo, editing, tr }: {
  info: ThreadInfo; ai: AiChatState; msgs: { state: string; rows: Message[] }; page: number; before: string | null; back: ReactNode;
  on: ActionSwitches; replyTo: Message | null; editing: Message | null; tr: { auto: string | null; translations: Map<string, string> };
}) {
  const title = info.title ?? KIND_LABEL[info.kind];
  const [links, topics, tools] = await Promise.all([threadLinks(msgs.rows), switchOn("messages_topics_on"),
    info.kind === "page_inbox" && info.page_id ? pageTools(info.page_id) : Promise.resolve(null)]);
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
      <ProtectBanner threadId={info.thread_id} />
      <StreakBar threadId={info.thread_id} />
      {(await safetyReads({ time: true })).timeWanted && <TimeTracker kind="groups" />}
      {topics && (info.kind === "group" || info.kind === "team") && (
        <Link href={`/messages/${info.thread_id}/topics`} className="inline-flex min-h-12 items-center justify-between rounded-[14px] border border-line bg-card px-4 font-semibold">Topics<Icon name="chevronRight" size={18} /></Link>
      )}
      <ConversationTools threadId={info.thread_id} auto={tr.auto} showTranslate={on.autoTranslate} />
      <CallBar threadId={info.thread_id} threadKind={info.kind} />
      {ai.offer && !before && <CatchUpCard threadId={info.thread_id} unread={ai.unread} summariesOn={ai.summariesOn} since={ai.since} />}
      <PinnedBar threadId={info.thread_id} />
      <ChatBackground threadId={info.thread_id}>
        <section aria-label="Messages" className="grid gap-2">
          {msgs.state === "error" ? <LoadFailed what="the messages" href={`/messages/${info.thread_id}`} /> : (
            <MessageList threadId={info.thread_id} rows={msgs.rows} page={page} before={before} otherName={null} otherReadAt={null} links={links} on={on} translations={tr.translations}
              empty="No messages yet. Say hello to the group." />
          )}
        </section>
      </ChatBackground>
      <ConversationLive threadId={info.thread_id} />
      <MessageComposer threadId={info.thread_id} replyTo={replyTo} editing={editing} canSchedule={on.scheduled} on={on} mentionAll={on.mentionAll && (info.kind === "group" || info.kind === "team")} savedReplies={tools?.replies} lastMine={on.edit ? lastMineId(msgs.rows) : null} />
    </div>
  );
}
