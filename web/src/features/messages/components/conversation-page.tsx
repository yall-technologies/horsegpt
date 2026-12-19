import Link from "next/link";
import type { Metadata } from "next";
import { getThread } from "../services/get-thread";
import { listMessages } from "../services/list-messages";
import { threadPageSize } from "../services/thread-page-size";
import { markRead } from "../services/mark-read";
import { deleteMessageAction } from "../actions/delete-message-action";
import { initials, timeAgo } from "@/lib/social-core";
import { isUuid } from "../domain/is-uuid";
import { messageBlockedReason } from "../domain/blocked-reason";
import { Avatar, EmptyState, Icon, cx } from "@core/ui";
import { BlockButton } from "@features/trust-safety";
import { ConfirmButton } from "@core/ui/confirm-button";
import { MessageComposer } from "./message-composer";
import { ReportButton } from "./report-button";
import { LoadFailed } from "@/components/social/states";

export const conversationMetadata: Metadata = { title: "Conversation" };

export async function ConversationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ before?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const back = <Link href="/messages" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All messages</Link>;
  if (!isUuid(id)) return <div className="mx-auto max-w-[760px]">{back}<NotHere /></div>;
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;
  const page = await threadPageSize();
  const [info, msgs] = await Promise.all([getThread(id), listMessages(id, before, page)]);
  const t = info.rows[0];
  if (info.state === "error") return <div className="mx-auto max-w-[760px]">{back}<LoadFailed what="this conversation" href={`/messages/${id}`} /></div>;
  if (!t) return <div className="mx-auto max-w-[760px]">{back}<NotHere notOn={info.state === "missing"} /></div>;
  if (!t.blocked && !before) await markRead(id);
  const now = new Date();
  const first = msgs.rows[0];
  const stop = t.blocked ? null : messageBlockedReason(t.can_message, t.other_name);
  const canWrite = !t.blocked && !stop;
  const lastMineAt = [...msgs.rows].reverse().find((m) => m.from_me)?.sent_at ?? null;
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

      <section aria-label="Messages" className="grid gap-2">
        {msgs.state === "error" ? <LoadFailed what="the messages" href={`/messages/${id}`} /> : (
          <>
            {msgs.rows.length >= page && first && (
              <Link href={`/messages/${id}?before=${encodeURIComponent(first.sent_at)}`} className="inline-flex min-h-12 items-center justify-self-center font-semibold">Show older messages</Link>
            )}
            {before && <Link href={`/messages/${id}`} className="inline-flex min-h-12 items-center justify-self-center font-semibold">Back to the newest</Link>}
            {msgs.rows.length === 0 ? (
              <p className="py-8 text-center text-muted">{t.blocked ? "Messages are hidden while this member is blocked." : canWrite ? `Say hello to ${t.other_name}.` : "No messages here."}</p>
            ) : (
              <ol className="grid gap-2">
                {msgs.rows.map((m) => {
                  const lastMine = m.from_me && m.sent_at === lastMineAt;
                  const read = lastMine && t.other_read_at && t.other_read_at >= m.sent_at;
                  return (
                    <li key={m.id} className={cx("flex", m.from_me ? "justify-end" : "justify-start")}>
                      <div className={cx("grid max-w-[85%] gap-1 md:max-w-[70%]", m.from_me && "justify-items-end")}>
                        <p className={cx("whitespace-pre-line rounded-[18px] border px-4 py-2.5 text-[16.5px] long-text",
                          m.from_me ? "rounded-br-[6px] border-line bg-side" : "rounded-bl-[6px] border-line bg-card")}>
                          <span className="sr-only">{m.from_me ? "You: " : `${t.other_name}: `}</span>{m.body || "Photo or file"}
                        </p>
                        {m.hidden && <p className="px-1 text-[13.5px] text-gold-ink">Hidden by an admin. {t.other_name} can&rsquo;t see it.</p>}
                        <div className="flex flex-wrap items-center gap-1 px-1 text-[13.5px] text-muted">
                          <time dateTime={m.sent_at}>{timeAgo(m.sent_at, now)}</time>
                          {lastMine && <span>{read ? " · Read" : " · Sent"}</span>}
                          {m.from_me ? (
                            <form action={deleteMessageAction}>
                              <input type="hidden" name="message" value={m.id} /><input type="hidden" name="thread" value={id} />
                              <ConfirmButton label="Delete" confirmLabel="Tap again to delete for both" className="inline-flex min-h-11 items-center rounded-[10px] px-2 font-semibold text-muted hover:bg-soft" />
                            </form>
                          ) : (
                            <ReportButton kind="message" id={m.id} what="this message" compact />
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </>
        )}
      </section>
      {canWrite && <MessageComposer threadId={id} />}
    </div>
  );
}

function NotHere({ notOn }: { notOn?: boolean }) {
  return notOn
    ? <EmptyState icon="envelope" title="Messages aren't switched on yet" body="Nothing was lost. Try again later." action={{ label: "Back to messages", href: "/messages" }} />
    : <EmptyState icon="envelope" title="This conversation isn't here" body="It may have been removed, or you're not in it." action={{ label: "Back to messages", href: "/messages" }} />;
}
