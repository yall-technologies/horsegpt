import Link from "next/link";
import type { Metadata } from "next";
import { getThread, listMessages, markRead, MESSAGES_PAGE } from "@/lib/data/messages";
import { answerAction } from "@/lib/data/social-actions";
import { initials, isUuid, timeAgo } from "@/lib/social-core";
import { Avatar, Button, EmptyState, Icon, cx } from "@/components/ui";
import { BlockButton } from "@/components/block-button";
import { MessageComposer } from "@/components/social/composers";
import { ReportSheet } from "@/components/social/report-sheet";
import { LoadFailed } from "@/components/social/states";

export const metadata: Metadata = { title: "Conversation" };

export default async function ConversationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ before?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const back = <Link href="/messages" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All messages</Link>;
  if (!isUuid(id)) return <div className="mx-auto max-w-[760px]">{back}<NotHere /></div>;
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;
  const [info, msgs] = await Promise.all([getThread(id), listMessages(id, before)]);
  const t = info.rows[0];
  if (info.state === "error") return <div className="mx-auto max-w-[760px]">{back}<LoadFailed what="this conversation" href={`/messages/${id}`} /></div>;
  if (!t) return <div className="mx-auto max-w-[760px]">{back}<NotHere notOn={info.state === "missing"} /></div>;
  if (t.status === "open" && !t.blocked && !before) await markRead(id);
  const now = new Date();
  const first = msgs.rows[0];
  const canWrite = !t.blocked && (t.status === "open");
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <div>{back}</div>
      <header className="grid gap-3 rounded-[16px] border border-line bg-card p-3 md:p-4">
        <div className="flex items-center gap-3">
          <Avatar initials={initials(t.other_name)} size={48} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[21px] md:text-[24px]">{t.other_name}</h1>
            <p className="text-[14.5px] text-muted">
              {t.other_member_no ? <Link href={`/members/${t.other_member_no}`}>See their profile</Link> : "Member"}
              {" · "}{t.follows_me ? "Follows you" : "Doesn't follow you"}
            </p>
          </div>
        </div>
        {/* Safety is always one tap away in a conversation. */}
        <div className="flex flex-wrap items-start gap-2 border-t border-line pt-3" aria-label="Safety">
          <ReportSheet kind="member" id={t.other_id} owner={t.other_id} what={`messages from ${t.other_name}`} />
          <BlockButton userId={t.other_id} back={`/messages/${id}`} blocked={t.blocked} label="Block" />
        </div>
      </header>

      {t.blocked && <p role="status" className="notice">You blocked {t.other_name}. They can&rsquo;t message you or see your posts. They aren&rsquo;t told.</p>}

      {t.status === "request" && !t.blocked && (
        <section aria-labelledby="req-h" className="grid gap-3 rounded-[16px] border border-gold-line bg-gold-soft p-4">
          <h2 id="req-h" className="flex items-center gap-2"><Icon name="shield" className="text-gold-ink" />{t.other_name} wants to message you</h2>
          <p>You don&rsquo;t follow them. They can&rsquo;t see that you read this. If you accept, you can write back. If something feels wrong, decline, block or report. A parent, coach or trainer can help.</p>
          <p className="text-[15px]">Never send a deposit, money or a sign-in code to someone you haven&rsquo;t met. HorseGPT will never ask you for a code.</p>
          <div className="flex flex-wrap gap-2">
            <form action={answerAction}><input type="hidden" name="thread" value={id} /><input type="hidden" name="accept" value="1" />
              <Button type="submit" variant="primary" icon="check">Accept</Button></form>
            <form action={answerAction}><input type="hidden" name="thread" value={id} /><input type="hidden" name="accept" value="0" />
              <Button type="submit">Decline</Button></form>
          </div>
        </section>
      )}
      {t.status === "sent_request" && !t.blocked && (
        <p role="status" className="flex gap-2 rounded-[14px] border border-line bg-side px-4 py-3"><Icon name="clock" className="mt-0.5" />
          <span>{t.other_name} doesn&rsquo;t follow you, so your message went to their requests. You can send more once they accept.</span></p>
      )}
      {t.status === "declined" && <p role="status" className="notice">This message request was declined. Nothing more can be sent here.</p>}

      <section aria-label="Messages" className="grid gap-2">
        {msgs.state === "error" ? <LoadFailed what="the messages" href={`/messages/${id}`} /> : (
          <>
            {msgs.rows.length >= MESSAGES_PAGE && first && (
              <Link href={`/messages/${id}?before=${encodeURIComponent(first.sent_at)}`} className="inline-flex min-h-12 items-center justify-self-center font-semibold">Show older messages</Link>
            )}
            {before && <Link href={`/messages/${id}`} className="inline-flex min-h-12 items-center justify-self-center font-semibold">Back to the newest</Link>}
            {msgs.rows.length === 0 ? (
              <p className="py-8 text-center text-muted">{canWrite ? `Say hello to ${t.other_name}.` : "No messages here."}</p>
            ) : (
              <ol className="grid gap-2">
                {msgs.rows.map((m, i) => {
                  const lastMine = m.from_me && !msgs.rows.slice(i + 1).some((x) => x.from_me);
                  return (
                    <li key={m.id} className={cx("flex", m.from_me ? "justify-end" : "justify-start")}>
                      <div className={cx("grid max-w-[85%] gap-1 md:max-w-[70%]", m.from_me && "justify-items-end")}>
                        <p className={cx("whitespace-pre-line rounded-[18px] border px-4 py-2.5 text-[16.5px] long-text",
                          m.from_me ? "rounded-br-[6px] border-line bg-side" : "rounded-bl-[6px] border-line bg-card")}>
                          <span className="sr-only">{m.from_me ? "You: " : `${t.other_name}: `}</span>{m.body}
                        </p>
                        <p className="px-1 text-[13.5px] text-muted">
                          <time dateTime={m.sent_at}>{timeAgo(m.sent_at, now)}</time>
                          {lastMine && t.status === "open" && (m.read_at ? " · Read" : " · Sent")}
                        </p>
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
