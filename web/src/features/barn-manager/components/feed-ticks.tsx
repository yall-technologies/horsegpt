import { TIME_LABEL, type BoardRow } from "@/lib/barn-shared";
import { feedLineWords } from "@/lib/feed-deep";
import { TickBox } from "./tick-box";

/** What one horse eats today, each feeding with its own box. */
export function FeedTicks({ feeds, barn }: { feeds: readonly BoardRow[]; barn: string }) {
  if (!feeds.length) return <p className="text-muted">No feed plan yet.</p>;
  return <div className="grid gap-2">{feeds.map((f) => <TickBox key={f.planId} what="feed" barn={barn} id={f.planId} on={f.ticked} label={TIME_LABEL[f.time] ?? f.time} more={f.items.map(feedLineWords).join(", ") || "Nothing"} />)}</div>;
}
