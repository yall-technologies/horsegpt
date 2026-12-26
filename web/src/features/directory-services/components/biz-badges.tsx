import { Badge } from "@core/ui/badge";
import { ACCEPTING, REPLY } from "../domain/words";
import type { BizCard, BizPage } from "../domain/types";
import { Stars } from "./stars";

type Facts = Pick<BizCard, "accepting" | "comes_to_you" | "open_now" | "stars" | "reviews" | "reply">;
export const factsOf = (p: BizPage): Facts => ({ accepting: p.accepting, comes_to_you: p.comes_to_you, open_now: p.open_now, stars: p.rating.stars, reviews: p.rating.reviews, reply: p.reply });

/** The few facts people pick a pro by, the same on a card and on the page. */
export function BizBadges({ f }: { f: Facts }) {
  const rated = f.stars !== null && f.reviews > 0;
  if (!rated && !f.accepting && !f.comes_to_you && f.open_now === null && !f.reply) return null;
  return (
    <div className="grid gap-1.5">
      {rated && <p className="flex flex-wrap items-center gap-1.5 text-[15px]"><Stars value={f.stars ?? 0} /><strong>{Number(f.stars).toFixed(1)}</strong><span className="text-muted">{f.reviews} {f.reviews === 1 ? "review" : "reviews"} by members</span></p>}
      <p className="flex flex-wrap gap-1.5 empty:hidden">
        {f.accepting && <Badge tone={ACCEPTING[f.accepting].tone}>{ACCEPTING[f.accepting].label}</Badge>}
        {f.comes_to_you && <Badge>Comes to you</Badge>}
        {f.open_now !== null && <Badge tone={f.open_now ? "ok" : "neutral"}>{f.open_now ? "Open now" : "Closed right now"}</Badge>}
        {f.reply && <Badge tone="teal">{REPLY[f.reply]}</Badge>}
      </p>
    </div>
  );
}
