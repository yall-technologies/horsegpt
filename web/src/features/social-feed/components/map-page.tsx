import { EmptyState } from "@core/ui/empty-state";
import { Tabs } from "@core/ui/tabs";
import { moreSwitches } from "../data/more-switches";
import { myPlaces } from "../data/places";
import { FeedFrame } from "./feed-frame";
import { LocalDay } from "./local-day";
import { SpotMap } from "./spot-map";

const LISTED = 30;

/** Where members checked in and where shows are, or everywhere I have been. */
export async function MapPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const [q, on] = await Promise.all([searchParams, moreSwitches()]), mine = q.show === "mine";
  if (!on.map) return <FeedFrame title="Map"><EmptyState icon="map" title="The map is switched off right now" action={{ label: "Back to the feed", href: "/feed" }} /></FeedFrame>;
  const places = mine ? (await myPlaces()).rows : [];
  return (
    <FeedFrame title="Map" sub={mine ? "Places you checked in and shows you ran at. Only you see this." : "Public check-ins from the last weeks, and shows coming up."}>
      <Tabs label="Which places" current={mine ? "mine" : "all"} items={[{ key: "all", label: "Everybody", href: "/feed/map" }, { key: "mine", label: "My places", href: "/feed/map?show=mine" }]} />
      <SpotMap key={mine ? "mine" : "all"} mine={mine} />
      {mine && (places.length ? <ul aria-label="My places" className="divide-y divide-line rounded-[16px] border border-line bg-card">{places.slice(0, LISTED).map((p) => <li key={`${p.kind}-${p.id}`} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2"><span className="long-text font-semibold">{p.name}</span><span className="shrink-0 text-[14.5px] text-muted"><LocalDay day={p.on_day} /></span></li>)}</ul>
        : <EmptyState icon="pin" title="No places yet" body="Check in on a post, or add a result from a show with a place." action={{ label: "Add a check-in", href: "/feed/new" }} />)}
    </FeedFrame>
  );
}
