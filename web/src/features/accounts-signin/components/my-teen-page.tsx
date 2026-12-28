import type { ComponentType } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { myTeens } from "../services/my-teens";
import { EVERYTHING_MAX, NEWEST_OF_EACH } from "../config/teen-activity";
import { teenActivity, type TeenActivity } from "../services/teen-activity";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const when = (s: string) => new Date(s).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const KIND: Record<TeenActivity["kind"], string> = {
  follows: "Follows", followed_by: "Followed by", post: "Post", group_message: "Group message sent", group_message_received: "Group message received", comment: "Comment written", comment_received: "Comment on their post", direct_message: "Message sent", direct_message_received: "Message received",
  money_request: "Asked for money", money_request_received: "Was asked for money", money_sent: "Sent money", money_received: "Got money",
  friend_request: "Asked to be friends", friend_request_received: "Friend request", folder: "Shared a folder", folder_received: "Folder shared with them", part: "Asked somebody", part_received: "Was asked", note: "Note they added to a post", note_received: "Note on their post",
};
const TABS = [["all", "Everything"], ["follows", "Follows"], ["followed_by", "Followers"], ["post", "Posts"], ["comment", "Comments"], ["group_message", "Group messages"], ["friend_request", "Friend requests"], ["folder", "Shared folders"], ["part", "Lives"], ["note", "Notes"], ["money", "Money"]] as const;

type Props = { params: Promise<{ teen: string }>; searchParams: Promise<{ show?: string }>; Chats: ComponentType<{ teen: string; name: string }> };

/** Chats is handed in by the address, so this app never reaches into Messages, which reads the list of kids from here. */
export async function MyTeenPage({ params, searchParams, Chats }: Props) {
  const { teen } = await params;
  const { show = "all" } = await searchParams;
  if (!UUID.test(teen)) notFound();
  const teens = await myTeens();
  const t = teens.rows.find((x) => x.user_id === teen);
  if (!t) notFound();
  const activity = await teenActivity(teen);
  const wanted = activity.rows.filter((a) => show === "all" || a.kind === show || a.kind === `${show}_received` || (show === "money" && a.kind.startsWith("money_")));
  const rows = show === "all" ? wanted.slice(0, EVERYTHING_MAX) : wanted;
  const more = rows.length < wanted.length || Object.keys(KIND).some((k) => rows.filter((a) => a.kind === k).length >= NEWEST_OF_EACH);
  return (
    <div className="max-w-3xl">
      <p className="mb-2"><Link href="/parent" className="inline-flex min-h-11 items-center">Back to my kids</Link></p>
      <PageHeader title={t.display_name} sub="Messages, follows, friend requests, posts, comments, group messages, shared folders, lives, notes and money. This look is recorded." />

      <Chats teen={teen} name={t.display_name} />

      <section aria-labelledby="act" className="grid gap-3">
        <h2 id="act">Activity</h2>
        <nav aria-label="Show" className="flex flex-wrap gap-2">
          {TABS.map(([k, l]) => (
            <Link key={k} href={k === "all" ? `/parent/${teen}` : `/parent/${teen}?show=${k}`} aria-current={show === k ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full border px-4 text-[15px] font-semibold ${show === k ? "border-ink bg-ink text-white" : "border-line bg-card"}`}>{l}</Link>
          ))}
        </nav>
        {activity.state === "error" ? <ErrorState title="Activity didn't load" body="Reload the page to try again." />
          : rows.length === 0 ? <EmptyState icon="newsfeed" title="Nothing here yet" />
          : (
            <ul className="grid gap-2">
              {rows.map((a, i) => (
                <li key={`${a.kind}-${a.ref}-${i}`} className="grid gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
                  <span className="flex flex-wrap items-center gap-x-3"><span className="font-semibold">{KIND[a.kind] ?? a.kind}</span><span className="text-[14px] text-muted">{when(a.at)}</span></span>
                  {a.detail && <span className="whitespace-pre-wrap break-words">{a.detail}</span>}
                </li>
              ))}
            </ul>
          )}
        {more && <p className="text-[15px] text-muted">Only the newest ones show here.</p>}
      </section>
    </div>
  );
}
