import Link from "next/link";
import { notFound } from "next/navigation";
import { myTeens } from "../services/my-teens";
import { EVERYTHING_MAX, NEWEST_OF_EACH } from "../config/teen-activity";
import { teenActivity, type TeenActivity } from "../services/teen-activity";
import { teenThreads } from "../services/teen-threads";
import { getTz } from "@core/config/tz";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const whenIn = (timeZone: string) => (s: string) => new Date(s).toLocaleString("en-US", { timeZone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const KIND: Record<TeenActivity["kind"], string> = {
  follows: "Follows", followed_by: "Followed by", post: "Post", group_message: "Group message sent", group_message_received: "Group message received", comment: "Comment written", comment_received: "Comment on their post", direct_message: "Message sent", direct_message_received: "Message received",
  money_request: "Asked for money", money_request_received: "Was asked for money", money_sent: "Sent money", money_received: "Got money",
  trip_share: "Shared a trip", trip_share_received: "Was asked on a trip", trip_checkin: "Trip check-in", trip_checkin_received: "Trip check-in they can see", haul_request: "Haul request sent", haul_request_received: "Haul request received",
  haul_post: "Hauling board post", haul_review: "Haul review written", haul_review_received: "Haul review about them", stop_review: "Stop review written",
};
const TABS = [["all", "Everything"], ["follows", "Follows"], ["followed_by", "Followers"], ["post", "Posts"], ["comment", "Comments"], ["group_message", "Group messages"], ["money", "Money"], ["travel", "Travel"]] as const;

export async function MyTeenPage({ params, searchParams }: { params: Promise<{ teen: string }>; searchParams: Promise<{ show?: string }> }) {
  const { teen } = await params;
  const { show = "all" } = await searchParams;
  const when = whenIn(await getTz());
  if (!UUID.test(teen)) notFound();
  const teens = await myTeens();
  const t = teens.rows.find((x) => x.user_id === teen);
  if (!t) notFound();
  const [threads, activity] = await Promise.all([teenThreads(teen), teenActivity(teen)]);
  const wanted = activity.rows.filter((a) => show === "all" || a.kind === show || a.kind === `${show}_received` || (show === "money" && a.kind.startsWith("money_")) || (show === "travel" && /^(trip|haul|stop)_/.test(a.kind)));
  const rows = show === "all" ? wanted.slice(0, EVERYTHING_MAX) : wanted;
  const more = rows.length < wanted.length || Object.keys(KIND).some((k) => rows.filter((a) => a.kind === k).length >= NEWEST_OF_EACH);
  return (
    <div className="max-w-3xl">
      <p className="mb-2"><Link href="/parent" className="inline-flex min-h-11 items-center">Back to my kids</Link></p>
      <PageHeader title={t.display_name} sub="Messages, follows, followers, posts, comments, group messages, money and travel. This look is recorded." />

      <section aria-labelledby="msgs" className="mb-6 grid gap-3">
        <h2 id="msgs">Messages</h2>
        {threads.state === "error" ? <ErrorState title="Messages didn't load" body="Reload the page to try again." />
          : threads.rows.length === 0 ? <EmptyState icon="chat" title="No messages yet" />
          : (
            <ul className="grid gap-2">
              {threads.rows.map((m) => (
                <li key={m.thread_id}>
                  <Link href={`/parent/${teen}/messages/${m.thread_id}`} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-3 hover:bg-soft">
                    <span className="min-w-0 flex-1 font-semibold">With {m.other_name || "a member"}</span>
                    <span className="text-[14px] text-muted tabular-nums">{m.messages} messages{m.last_message_at ? ` · last ${when(m.last_message_at)}` : ""}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
      </section>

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
