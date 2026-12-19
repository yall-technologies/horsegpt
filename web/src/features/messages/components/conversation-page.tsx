import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getThread } from "../services/get-thread";
import { listMessages } from "../services/list-messages";
import { threadPageSize } from "../services/thread-page-size";
import { markRead } from "../services/mark-read";
import { catchUpState } from "../services/catch-up-state";
import { CatchUpCard } from "./catch-up-card";
import { threadInfo } from "../services/thread-info";
import { threadLinks } from "../services/thread-links";
import { initials } from "@/lib/social-core";
import { isUuid } from "../domain/is-uuid";
import { messageBlockedReason } from "../domain/blocked-reason";
import { Avatar, EmptyState, Icon } from "@core/ui";
import { BlockButton } from "@features/trust-safety";
import { MessageComposer } from "./message-composer";
import { ReportButton } from "./report-button";
import { MessageList } from "./message-list";
import { GroupConversation } from "./group-conversation";
import { PinnedBar } from "./pinned-bar";
import { ConversationLive } from "./conversation-live";
import { CallBar } from "./call-bar";
import { ConversationTools } from "./conversation-tools";
import { conversationTranslations } from "../services/conversation-translations";
import { actionSwitches } from "../services/action-switches";
import { LoadFailed } from "@/components/social/states";
import { ProtectBanner } from "./protect-banner";
import { StreakBar } from "./streak-bar";
import { SafetyCard } from "./safety-card";
import { TimeTracker } from "./time-tracker";
import { safetyReads } from "../services/safety-reads";
import { protectState } from "../services/protect-state";
import { myIdentity } from "../services/my-identity";
import { ChatBackground } from "./chat-background";
import { lastMineId } from "../domain/last-mine";

export const conversationMetadata: Metadata = { title: "Conversation" };

export async function ConversationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ before?: string; reply?: string; edit?: string; tr?: string; sealed?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const back = <Link href="/messages" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All messages</Link>;
  if (!isUuid(id)) return <div className="mx-auto max-w-[760px]">{back}<NotHere /></div>;
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;
  const page = await threadPageSize();
  const [info, msgs, switches, ai, protect, me] = await Promise.all([getThread(id), listMessages(id, before, page), actionSwitches(), catchUpState(id), protectState(id), myIdentity()]);
  const on = protect?.sealed ? { ...switches, edit: false, translate: false, autoTranslate: false } : switches;
  const replyTo = msgs.rows.find((m) => m.id === sp.reply && !m.hidden) ?? null;
  const editing = on.edit ? msgs.rows.find((m) => m.id === sp.edit && m.from_me && !m.hidden) ?? null : null;
  const tr = await conversationTranslations(id, msgs.rows, sp.tr, { translate: on.translate, auto: on.autoTranslate });
  const t = info.rows[0];
  if (info.state === "error") return <div className="mx-auto max-w-[760px]">{back}<LoadFailed what="this conversation" href={`/messages/${id}`} /></div>;
  if (!t) {
    const g = (await threadInfo(id)).rows[0];
    if (g?.kind === "page_channel" && g.page_id) redirect(`/messages/p/${g.page_id}`);
    if (g && g.kind !== "direct") {
      if (!before) await markRead(id);
      return <GroupConversation info={g} ai={ai} msgs={msgs} page={page} before={before} back={back} on={on} replyTo={replyTo} editing={editing} tr={tr} />;
    }
  }
  if (!t) return <div className="mx-auto max-w-[760px]">{back}<NotHere notOn={info.state === "missing"} /></div>;
  if (!t.blocked && !before) await markRead(id);
  const links = await threadLinks(msgs.rows);
  const stop = t.blocked ? null : messageBlockedReason(t.can_message, t.other_name);
  const canWrite = !t.blocked && !stop;
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <div>{back}</div>
      <header className="grid gap-3 rounded-[16px] border border-line bg-card p-3 md:p-4">
        <div className="flex items-center gap-3">
          <Avatar initials={initials(t.other_name)} size={48} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[21px] md:text-[24px]">{t.other_name}</h1>
            <p className="text-[14.5px] text-muted">
              {t.other_handle ? <Link href={`/members/${t.other_handle}`} className="underline">See their profile</Link> : "Member"}
              {" · "}{t.follows_me ? "Follows you" : "Doesn't follow you"}
            </p>
          </div>
        </div>
        {/* Safety is always one tap away in a conversation. */}
        <div className="flex flex-wrap items-start gap-2 border-t border-line pt-3" aria-label="Safety">
          <ReportButton kind="member" id={t.other_id} what={`messages from ${t.other_name}`} />
          <BlockButton userId={t.other_id} back={`/messages/${id}`} blocked={t.blocked} label="Block" />
        </div>
      </header>

      {t.blocked && <p role="status" className="notice">You blocked {t.other_name}. They can&rsquo;t message you or see your posts. They aren&rsquo;t told. Unblock here or in <Link href="/safety" className="underline">Safety</Link>.</p>}
      {stop && (
        <p role="status" className="flex gap-3 rounded-[14px] border border-gold-line bg-gold-soft px-4 py-3">
          <Icon name="shield" className="mt-0.5 text-gold-ink" /><span>{stop}</span>
        </p>
      )}

      <ProtectBanner threadId={id} note={sp.sealed?.slice(0, 200)} />
      <StreakBar threadId={id} />
      {!t.blocked && <SafetyCard threadId={id} otherId={t.other_id} name={t.other_name} />}
      {(await safetyReads({ time: true })).timeWanted && <TimeTracker kind="chats" />}
      {!t.blocked && <ConversationTools threadId={id} auto={tr.auto} showTranslate={on.autoTranslate} otherId={t.other_id} />}
      {canWrite && <CallBar threadId={id} threadKind="direct" />}
      {ai.offer && !before && <CatchUpCard threadId={id} unread={ai.unread} summariesOn={ai.summariesOn} since={ai.since} />}
      {!t.blocked && <PinnedBar threadId={id} />}
      <ChatBackground threadId={id}>
        <section aria-label="Messages" className="grid gap-2">
          {msgs.state === "error" ? <LoadFailed what="the messages" href={`/messages/${id}`} /> : (
            <MessageList threadId={id} rows={msgs.rows} page={page} before={before} otherName={t.other_name} otherReadAt={t.other_read_at} links={links} on={on} translations={tr.translations} sealed={protect?.sealed && me ? { me: me.id } : null}
              empty={t.blocked ? "Messages are hidden while this member is blocked." : canWrite ? `Say hello to ${t.other_name}.` : "No messages here."} />
          )}
        </section>
      </ChatBackground>
      {!t.blocked && <ConversationLive threadId={id} />}
      {canWrite && <MessageComposer threadId={id} replyTo={replyTo} editing={editing} canSchedule={on.scheduled} on={on} lastMine={on.edit ? lastMineId(msgs.rows) : null} />}
    </div>
  );
}

function NotHere({ notOn }: { notOn?: boolean }) {
  return notOn
    ? <EmptyState icon="envelope" title="Messages aren't switched on yet" body="Nothing was lost. Try again later." action={{ label: "Back to messages", href: "/messages" }} />
    : <EmptyState icon="envelope" title="This conversation isn't here" body="It may have been removed, or you're not in it." action={{ label: "Back to messages", href: "/messages" }} />;
}
