import Link from "next/link";
import type { Metadata } from "next";
import { listVideos, priceTags } from "@/lib/data/learn";
import { TOPICS, isTopic, providerLabel, topicLabel } from "@/lib/learn-core";
import { ButtonLink, EmptyState, PageHeader, cx } from "@/components/ui";
import { LoadFailed } from "@/components/social/states";
import { LearnTabs, NotOnYet, StatusBadge } from "@/components/learn/parts";
import { PriceChip } from "@/components/learn/pay";
import { LearnIcon } from "@/components/learn/icons";

export const metadata: Metadata = { title: "Videos" };

export default async function VideosPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const sp = await searchParams;
  const topic = isTopic(sp.topic) ? sp.topic : null;
  const [list, prices] = await Promise.all([listVideos(topic), priceTags()]);
  const inUse = new Set(list.rows.map((v) => v.topic));
  return (
    <div className="mx-auto max-w-[880px]">
      <PageHeader title="Videos" sub="Training videos from YouTube, Vimeo and members. They play without tracking cookies."
        action={<ButtonLink href="/learn/new?kind=video" variant="primary" icon="plus" className="max-md:hidden">Add a video</ButtonLink>} />
      <LearnTabs current="videos" />
      <ButtonLink href="/learn/new?kind=video" variant="primary" icon="plus" className="mb-4 w-full md:hidden">Add a video</ButtonLink>
      {list.rows.length > 0 || topic ? (
        <nav aria-label="Video topics" className="-mx-1 mb-4 overflow-x-auto pb-1">
          <ul className="flex min-w-max gap-2 px-1">
            <li><Pill href="/learn/videos" on={!topic}>All</Pill></li>
            {TOPICS.filter(([k]) => inUse.has(k) || k === topic).map(([k, l]) => <li key={k}><Pill href={`/learn/videos?topic=${k}`} on={topic === k}>{l}</Pill></li>)}
          </ul>
        </nav>
      ) : null}
      {list.state === "missing" ? <NotOnYet what="The video library" />
        : list.state === "error" ? <LoadFailed what="videos" href="/learn/videos" />
        : list.rows.length === 0 ? (
          <EmptyState title={topic ? `No ${topicLabel(topic).toLowerCase()} videos yet` : "No videos yet"}
            body="Add a YouTube or Vimeo link, or upload your own video. A HorseGPT editor checks videos before everyone can see them."
            action={{ label: "Add a video", href: "/learn/new?kind=video" }} />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {list.rows.map((v) => (
              <li key={v.id}>
                <Link href={`/learn/videos/${v.id}`} className="grid h-full grid-cols-[4.5rem_1fr] gap-3 rounded-[16px] border border-line bg-card p-3 text-ink no-underline hover:bg-side hover:text-ink">
                  <span aria-hidden="true" className="grid aspect-square place-items-center rounded-[12px] bg-ink text-white"><LearnIcon name="play" size={28} /></span>
                  <span className="grid min-w-0 content-start gap-1">
                    <span className="font-bold leading-snug long-text">{v.title}</span>
                    <span className="text-[14px] text-muted">{topicLabel(v.topic)} · {providerLabel(v.provider)} · by {v.mine ? "you" : v.author_name}</span>
                    {v.status !== "published" && <span><StatusBadge status={v.status} /></span>}
                    {prices.get(`video:${v.id}`) && <span><PriceChip access={prices.get(`video:${v.id}`)?.access} cents={prices.get(`video:${v.id}`)?.price_cents} locked={!v.mine && v.provider !== "file" && !v.video_key} /></span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}

function Pill({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} aria-current={on ? "page" : undefined}
      className={cx("inline-flex min-h-11 items-center rounded-full border-[1.5px] px-4 text-[15px] font-semibold no-underline",
        on ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink")}>
      {children}
    </Link>
  );
}
