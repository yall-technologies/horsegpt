import Link from "next/link";
import { getMe } from "@core/supabase/server";
import { LoadFailed } from "@/components/social/states";
import type { SetKind } from "@/lib/social-more";
import { EmptyState } from "@core/ui/empty-state";
import { Tabs } from "@core/ui/tabs";
import { moreSwitches } from "../data/more-switches";
import { setCards } from "../data/sets";
import { FeedFrame } from "./feed-frame";
import { SetForm } from "./set-form";

const TABS: { key: SetKind; label: string; empty: string }[] = [
  { key: "podcast", label: "Podcasts", empty: "Make a podcast, then add posts with a voice note or sound to it." }, { key: "series", label: "Series", empty: "A series keeps posts about one thing together, such as a colt's first year." },
  { key: "folder", label: "Shared folders", empty: "Save posts together with people you pick. Nobody else sees the folder." },
];

/** Podcasts and series from everybody, and the folders I share. */
export async function SetsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const [q, on, me] = await Promise.all([searchParams, moreSwitches(), getMe()]), tabs = TABS.filter((t) => on.sets || t.key === "folder");
  const tab = tabs.find((t) => t.key === q.show) ?? tabs[0];
  if (!tab || !me) return null;
  const list = await setCards(tab.key, tab.key === "folder" ? me.userId : undefined), href = (k: SetKind) => `/feed/sets?show=${k}`;
  return (
    <FeedFrame title={on.sets ? "Podcasts, series and folders" : "Shared folders"}>
      {tabs.length > 1 && <Tabs label="Which kind" current={tab.key} items={tabs.map((t) => ({ key: t.key, label: t.label, href: href(t.key) }))} />}
      <details className="rounded-[14px] border border-line bg-card px-4"><summary className="flex min-h-12 cursor-pointer items-center font-semibold">Make a new one</summary><div className="pb-4"><SetForm key={tab.key} kinds={[tab.key]} /></div></details>
      {list.state !== "ok" ? <LoadFailed what="the list" href={href(tab.key)} /> : list.rows.length === 0 ? <EmptyState icon={tab.key === "podcast" ? "mic" : "book"} title="Nothing here yet" body={tab.empty} /> : (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">{list.rows.map((s) => (
          <li key={s.id}><Link href={`/feed/sets/${s.id}`} className="grid min-h-14 gap-0.5 px-4 py-3 text-ink no-underline hover:bg-soft hover:text-ink"><span className="long-text font-semibold">{s.name}</span>
            <span className="text-[14.5px] text-muted">{s.asked ? <>{s.owner_name} asks you back.</> : <>{s.mine ? "Mine" : s.owner_name} · <span className="num">{s.posts}</span> {s.posts === 1 ? "post" : "posts"}</>}</span></Link></li>))}</ul>
      )}
    </FeedFrame>
  );
}
