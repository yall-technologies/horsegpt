import Link from "next/link";
import type { Metadata } from "next";
import { CHAT_PAGE, chatMessages, getGroup, markChatRead } from "@/lib/data/groups";
import { isSlug } from "@/lib/groups-core";
import { timeAgo } from "@/lib/social-core";
import { EmptyState, Icon, cx } from "@core/ui";
import { buttonClass } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { BlockButton, MutedFold } from "@features/trust-safety";
import { myMutes } from "@features/trust-safety/server";
import { MuteButton } from "@/components/social/toggle-forms";
import { LoadFailed } from "@/components/social/states";
import { ChatForm } from "@/components/groups/forms";
import { ReportButton } from "@/components/groups/report-button";
import { deleteChatAction } from "../../actions";

export const metadata: Metadata = { title: "Group chat" };

// Group chat: members only (bodies are kept in the private lockbox). Report on every message from someone else.
export default async function GroupChatPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ before?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const backTo = isSlug(slug) ? `/groups/${slug}` : "/groups";
  const back = <Link href={backTo} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Back to the group</Link>;
  if (!isSlug(slug)) return <div className="mx-auto max-w-[760px]">{back}<NotHere /></div>;
  const page = await getGroup(slug);
  const g = page.rows[0];
  if (page.state === "error") return <div className="mx-auto max-w-[760px]">{back}<LoadFailed what="this group" href={`/groups/${slug}/chat`} /></div>;
  if (!g) return <div className="mx-auto max-w-[760px]">{back}<NotHere notOn={page.state === "missing"} /></div>;
  if (g.my_status !== "active") {
    return (
      <div className="mx-auto grid max-w-[760px] gap-3">{back}
        <EmptyState icon="lock" title="The group chat is for members" body={`Join ${g.name} to read and write in its chat.`} action={{ label: "See the group", href: `/groups/${slug}` }} />
      </div>
    );
  }
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;
  const [msgs, isMuted] = await Promise.all([chatMessages(g.id, before), myMutes()]);
  if (!before) await markChatRead(g.id);
  const now = new Date();
  const first = msgs.rows[0];
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <div>{back}</div>
      <header className="rounded-[16px] border border-line bg-card p-3 md:p-4">
        <h1 className="text-[21px] long-text md:text-[24px]">{g.name}: group chat</h1>
        <p className="text-[14.5px] text-muted">{g.member_count} {g.member_count === 1 ? "member" : "members"} can read this. Be kind; report anything that isn&rsquo;t.</p>
      </header>
      <section aria-label="Messages" className="grid gap-2">
        {msgs.state === "error" ? <LoadFailed what="the messages" href={`/groups/${slug}/chat`} /> : (
          <>
            {msgs.rows.length >= CHAT_PAGE && first && (
              <Link href={`/groups/${slug}/chat?before=${encodeURIComponent(first.created_at)}`} className="inline-flex min-h-12 items-center justify-self-center font-semibold">Show older messages</Link>
            )}
            {before && <Link href={`/groups/${slug}/chat`} className="inline-flex min-h-12 items-center justify-self-center font-semibold">Back to the newest</Link>}
            {msgs.rows.length === 0 ? (
              <p className="py-8 text-center text-muted">No messages yet. Say hello to the group.</p>
            ) : (
              <ol className="grid gap-3">
                {msgs.rows.map((m) => (
                  <li key={m.id} className={cx("flex", m.mine ? "justify-end" : "justify-start")}>
                    <MutedFold on={isMuted("member", m.sender)} name={m.sender_name}>
                    <div className={cx("grid max-w-[85%] gap-1 md:max-w-[70%]", m.mine && "justify-items-end")}>
                      {!m.mine && <p className="px-1 text-[14px] font-semibold">{m.sender_name}</p>}
                      <p className={cx("whitespace-pre-line rounded-[18px] border px-4 py-2.5 text-[16.5px] long-text",
                        m.mine ? "rounded-br-[6px] border-line bg-side" : "rounded-bl-[6px] border-line bg-card")}>
                        <span className="sr-only">{m.mine ? "You: " : `${m.sender_name}: `}</span>{m.body}
                      </p>
                      <div className="flex flex-wrap items-start gap-1 px-1 text-[13.5px] text-muted">
                        <time dateTime={m.created_at} className="inline-flex min-h-11 items-center">{timeAgo(m.created_at, now)}</time>
                        {m.mine ? (
                          <form action={deleteChatAction}>
                            <input type="hidden" name="message" value={m.id} /><input type="hidden" name="slug" value={slug} />
                            <ConfirmButton label="Delete" confirmLabel="Tap again to delete" className={buttonClass("ghost", "sm", "min-h-11 px-2 text-[13.5px]")} />
                          </form>
                        ) : (
                          <>
                            <ReportButton kind="group_message" id={m.id} what={`this message from ${m.sender_name}`} compact />
                            <MuteButton kind="member" id={m.sender} muted={isMuted("member", m.sender)} back={`/groups/${slug}/chat`} />
                            <BlockButton userId={m.sender} back={`/groups/${slug}/chat`} label="Block" />
                          </>
                        )}
                      </div>
                    </div>
                    </MutedFold>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </section>
      <ChatForm groupId={g.id} slug={slug} />
    </div>
  );
}

function NotHere({ notOn }: { notOn?: boolean }) {
  return notOn
    ? <EmptyState icon="chat" title="Group chat isn't switched on yet" body="Nothing was lost. Try again later." action={{ label: "Back to groups", href: "/groups" }} />
    : <EmptyState icon="chat" title="This group isn't here" body="It may have been removed, or you're not in it." action={{ label: "Find groups", href: "/groups?show=find" }} />;
}
