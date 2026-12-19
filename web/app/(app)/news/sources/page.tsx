import Link from "next/link";
import type { Metadata } from "next";
import { listSources, myNewsFollows } from "@/lib/data/news";
import { getMe } from "@core/supabase/server";
import { ago, hostOf, NEWS_TOPICS, TOPIC_LABEL } from "@/lib/news-core";
import { Badge, Button, EmptyState, Icon, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { AddSourceForm } from "@/components/news/add-source-form";
import { adminSourceAction, toggleNewsFollow } from "../actions";

import { need } from "@core/data/need";
export const metadata: Metadata = { title: "News topics and sources" };

const STATUS: Record<string, { label: string; tone: "ok" | "warn" | "danger" | "neutral" }> = {
  ok: { label: "Working", tone: "ok" },
  unchecked: { label: "Not checked yet", tone: "warn" },
  failing: { label: "Not working", tone: "danger" },
  off: { label: "Turned off", tone: "neutral" },
};

function FollowButton({ kind, target, on, name }: { kind: "topic" | "source"; target: string; on: boolean; name: string }) {
  return (
    <form action={toggleNewsFollow}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="target" value={target} />
      <input type="hidden" name="on" value={on ? "0" : "1"} />
      <Button type="submit" size="sm" variant={on ? "secondary" : "primary"} aria-pressed={on} aria-label={`${on ? "Following" : "Follow"} ${name}`} icon={on ? "check" : "plus"}>
        {on ? "Following" : "Follow"}
      </Button>
    </form>
  );
}

export default async function NewsSourcesPage() {
  const [me, sources, follows] = await Promise.all([getMe(), listSources(), myNewsFollows()]);
  const followed = new Set(follows.rows.map((f) => `${f.kind}:${f.target}`));
  const working = sources.rows.filter((s) => s.status === "ok");
  const now = new Date().getTime();
  return (
    <div className="mx-auto grid max-w-[720px] gap-6">
      <div>
        <Link href="/news" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />News</Link>
        <PageHeader title="Topics and sources" sub="Follow what you care about. Your Following tab shows only these." />
      </div>

      <section aria-labelledby="topics-h" className="grid gap-3">
        <h2 id="topics-h">Topics</h2>
        {follows.state === "missing" ? (
          <p className="text-muted">Following topics isn&rsquo;t switched on yet.</p>
        ) : (
          <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
            {NEWS_TOPICS.map(([k, l]) => (
              <li key={k} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <Link href={`/news?topic=${k}`} className="min-w-0 flex-1 font-semibold">{l}</Link>
                <FollowButton kind="topic" target={k} on={followed.has(`topic:${k}`)} name={l} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sources-h" className="grid gap-3">
        <h2 id="sources-h">Magazines and podcasts</h2>
        {sources.state === "missing" ? (
          <EmptyState icon="newsfeed" title="News isn't switched on yet" body="Magazines and podcasts you can follow will be listed here." />
        ) : sources.state === "error" ? (
          <LoadFailed what="the sources" href="/news/sources" />
        ) : working.length === 0 ? (
          <EmptyState icon="newsfeed" title="No sources ready yet" body="We're checking the magazine and podcast feeds. They show here once they work." />
        ) : (
          <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
            {working.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="flex flex-wrap items-center gap-2 font-semibold"><Link href={`/news?source=${s.id}`}>{s.name}</Link>{s.kind === "podcast" && <Badge tone="teal">Podcast</Badge>}</span>
                  <span className="text-[14.5px] text-muted long-text">
                    {[hostOf(s.site_url ?? s.feed_url), s.topics.map((t) => TOPIC_LABEL[t]).filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <FollowButton kind="source" target={s.id} on={followed.has(`source:${s.id}`)} name={s.name} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {me?.isAdmin && sources.state === "ok" && (
        <section aria-labelledby="admin-h" className="grid gap-3">
          <h2 id="admin-h">Manage feeds <span className="text-[15px] font-normal text-muted">(admins only)</span></h2>
          <p className="text-[15px] text-muted">Each feed is read at most every 30 minutes, with a 5 second limit. A new feed stays hidden from members until a read works.</p>
          <ul className="grid gap-2">
            {sources.rows.map((s) => {
              const st = STATUS[s.status] ?? need(STATUS.off, "off status");
              return (
                <li key={s.id} className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
                  <p className="flex flex-wrap items-center gap-2"><span className="font-semibold">{s.name}</span><Badge tone={st.tone}>{st.label}</Badge></p>
                  <p className="text-[14px] text-muted long-text">
                    <a href={s.feed_url} target="_blank" rel="noopener noreferrer">{s.feed_url}</a>
                    {s.last_fetched_at && <> · read {ago(s.last_fetched_at, now)}</>}
                    {s.last_error && <> · {s.last_error}</>}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {s.status !== "off" && (
                      <form action={adminSourceAction}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="what" value="check" />
                        <Button type="submit" size="sm" icon="retry" aria-label={`Check ${s.name} now`}>Check now</Button></form>
                    )}
                    <form action={adminSourceAction}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="what" value={s.status === "off" ? "on" : "off"} />
                      <Button type="submit" size="sm" variant={s.status === "off" ? "secondary" : "ghost"} aria-label={`${s.status === "off" ? "Turn on" : "Turn off"} ${s.name}`}>
                        {s.status === "off" ? "Turn on" : "Turn off"}
                      </Button></form>
                  </div>
                </li>
              );
            })}
          </ul>
          <AddSourceForm />
        </section>
      )}
    </div>
  );
}
