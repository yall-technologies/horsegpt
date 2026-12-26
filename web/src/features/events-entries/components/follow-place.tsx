import { readLiveFlag } from "@core/policy/live-flag";
import { EventForm } from "@/components/events/event-form";
import { followPlaceAction } from "../actions/follow-place";
import { eventFollow } from "../data/follows";

/** Follow this event's arena, or this show every year. */
export async function FollowPlace({ event, arena }: { event: { id: string; slug: string; name: string }; arena: boolean }) {
  const [mine, on] = await Promise.all([eventFollow(event.id), readLiveFlag("event_alerts")]);
  if (!mine) return null;
  const button = (kind: "place" | "series", following: boolean, words: string) => (
    <EventForm key={`${kind}-${following}`} action={followPlaceAction} hidden={{ slug: event.slug, event: event.id, kind, on: following ? "0" : "1" }} inline size="sm" variant={following ? "primary" : "secondary"} submit={words} />
  );
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-start gap-2">
        {arena && button("place", mine.place, mine.place ? "Following this arena" : "Follow this arena")}
        {button("series", mine.series, mine.series ? "Following this show every year" : "Follow this show every year")}
      </div>
      {!on && <p className="text-[14.5px] text-muted">Notices aren&apos;t on yet. Your follows are kept for when they are.</p>}
    </div>
  );
}
