import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { Tabs } from "@core/ui/tabs";
import { moreSwitches } from "../data/more-switches";
import { FeedFrame } from "./feed-frame";
import { PostResults } from "./post-results";

const TABS = [
  { key: "live", label: "Live now", title: "Nobody is live right now", body: "Start one, or see what is coming up." },
  { key: "soon", label: "Coming up", title: "Nothing planned yet", body: "Plan a live and people can ask to be reminded." },
  { key: "ended", label: "Watch again", title: "No replays yet", body: "Lives that are over show here." },
] as const;

/** Lives: what's on, what's coming, and what can be watched again. */
export async function LivesPage({ searchParams }: { searchParams: Promise<{ show?: string; before?: string }> }) {
  const q = await searchParams, on = await moreSwitches(), tab = TABS.find((t) => t.key === q.show) ?? TABS[0];
  if (!on.live) return <FeedFrame title="Lives"><EmptyState icon="video" title="Lives are switched off right now" action={{ label: "Back to the feed", href: "/feed" }} /></FeedFrame>;
  const at = (key: string) => (key === "live" ? "/feed/lives" : `/feed/lives?show=${key}`);
  return (
    <FeedFrame title="Lives" sub="Runs, lessons and talks as they happen.">
      <div className="flex flex-wrap gap-2"><ButtonLink href="/feed/new?as=live" variant="primary" icon="video">Start or plan a live</ButtonLink><ButtonLink href="/feed/new?as=live&kind=together" icon="play">Watch something together</ButtonLink></div>
      <Tabs label="Which lives" current={tab.key} items={TABS.map((t) => ({ key: t.key, label: t.label, href: at(t.key) }))} />
      <PostResults ask={{ tab: "lives", key: tab.key }} base={at(tab.key)} q={q} what="the lives" empty={<EmptyState icon="video" title={tab.title} body={tab.body} />} />
    </FeedFrame>
  );
}
