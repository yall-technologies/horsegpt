import type { Metadata } from "next";
import { checkFeedAction, deleteFeedAction, toggleFeedAction } from "@/app/(app)/learn/actions";
import { ActionButton } from "@/components/learn/action-button";
import { FeedForm } from "@/components/learn/feed-form";
import { Crumb, LoadFailed, NotOnYet } from "@/components/learn/parts";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { listFeeds } from "@/lib/data/learn";
import { getMe } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "News sources" };

// Admins pick the public RSS/Atom feeds (news, magazines, podcasts) whose headlines members see.
export default async function NewsSourcesPage() {
  const me = await getMe();
  if (!me?.isAdmin) {
    return <><Crumb href="/learn/news" label="News and podcasts" /><EmptyState icon="lock" title="Only admins pick news sources" body="If you know a good horse news site or podcast, tell us at support@horsegpt.com." action={{ label: "Back to the news", href: "/learn/news" }} /></>;
  }
  const feeds = await listFeeds(true);
  return (
    <>
      <Crumb href="/learn/news" label="News and podcasts" />
      <PageHeader title="News sources" sub="Public RSS or Atom feeds only. Members see each headline, its date and a link to the source; we never copy articles." />
      <Card className="mb-5"><h2 className="mb-3 text-[18px]">Add a source</h2><FeedForm /></Card>
      {feeds.state === "missing" ? <NotOnYet what="News" /> : feeds.state === "error" ? <LoadFailed what="News sources" /> : feeds.rows.length === 0 ? (
        <EmptyState icon="globe" title="No sources yet" body="Add the first feed above. Most news sites have one at /feed or /rss; podcasts list theirs as the RSS feed." />
      ) : (
        <ul className="grid gap-3">
          {feeds.rows.map((f) => (
            <li key={f.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[17px]">{f.title}</h3>
                <Badge>{f.kind === "news" ? "News" : f.kind === "magazine" ? "Magazine" : "Podcast"}</Badge>
                {f.discipline && <Badge>{f.discipline}</Badge>}
                <Badge tone={f.active ? "ok" : "warn"}>{f.active ? "On" : "Paused"}</Badge>
              </div>
              <p className="break-all text-[14px] text-muted">{f.url}</p>
              {f.lastStatus && <p className="text-[14px]">Last check: {f.lastStatus}{f.lastCheckedAt ? ` (${new Date(f.lastCheckedAt).toISOString().slice(0, 16).replace("T", " ")} UTC)` : ""}</p>}
              <div className="flex flex-wrap gap-2">
                <ActionButton run={checkFeedAction.bind(null, f.id)} label="Check now" busyLabel="Checking…" icon="retry" />
                <ActionButton run={toggleFeedAction.bind(null, f.id, !f.active)} label={f.active ? "Pause" : "Turn on"} />
                <ActionButton run={deleteFeedAction.bind(null, f.id)} label="Remove" icon="trash" confirm="Tap again to remove" variant="danger" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
