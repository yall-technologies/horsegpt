import Link from "next/link";
import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { socialLimits } from "../../config/limits";
import { socialSwitch } from "../../config/switches";
import { LoadFailed } from "../../posts/states";
import { listHubs, myTags, trending } from "../hashtag-data";

export const hubsMetadata: Metadata = { title: "Hubs and tags" };

// W34: discipline hubs (the Admin's list), trending tags and the tags I follow.
export async function HubsScreen() {
  const L = await socialLimits();
  const [hubsOn, tagsOn] = await Promise.all([socialSwitch("social_hubs"), socialSwitch("social_hashtags")]);
  const [hubs, trend, mine] = await Promise.all([hubsOn ? listHubs() : null, tagsOn ? trending(L.social_trend_days, L.social_trend_count) : null, tagsOn ? myTags() : []]);
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <PageHeader title="Hubs and tags" sub="Every discipline in one place. Follow a hub or a #tag and its posts show in your Tags feed." />
      {mine.length > 0 && <Section title="Tags you follow"><Chips tags={mine} /><Link href="/feed?show=tags" className="font-semibold underline">Read your Tags feed</Link></Section>}
      {trend && <Section title="Trending">{trend.state === "error" ? <LoadFailed what="trending tags" href="/hubs" /> : trend.rows.length === 0 ? <p className="text-muted">Nothing trending yet.</p> : <Chips tags={trend.rows.map((t) => t.tag)} />}</Section>}
      {hubs && (
        <Section title="Disciplines">
          {hubs.state === "error" ? <LoadFailed what="the hubs" href="/hubs" /> : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {hubs.rows.map((h) => (
                <li key={h.id}><Link href={`/hubs/${h.slug}`} className="flex min-h-14 items-center justify-between rounded-[14px] border border-line bg-card px-4 font-semibold">
                  {h.name}{h.following && <span className="text-[14px] font-normal text-muted">Following</span>}
                </Link></li>
              ))}
            </ul>
          )}
        </Section>
      )}
    </div>
  );
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="grid gap-2"><h2>{title}</h2>{children}</section>;
}
function Chips({ tags }: { tags: string[] }) {
  return <ul className="flex flex-wrap gap-2">{tags.map((t) => <li key={t}><Link href={`/tags/${t}`} className="inline-flex min-h-12 items-center rounded-full border border-line px-4 font-semibold">#{t}</Link></li>)}</ul>;
}
