import Link from "next/link";
import { Button } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { reviewStopAction, removeStopAction } from "@/app/(app)/travel/actions";
import type { TravelStop } from "@/lib/data/travel";

/** Under each stop on the list: its stars and the way in, or taking back one that's still waiting. */
export function StopLine({ stop: s, rating, kept, trip }: { stop: TravelStop; rating?: { stars: number; reviews: number }; kept: boolean; trip?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-2">
      <Link href={`/travel/stops/${s.id}${trip ? `?trip=${trip}` : ""}`} className="inline-flex min-h-11 items-center font-semibold">{trip ? "Open and add to trip" : "Reviews and details"}<span className="sr-only"> for {s.name}</span></Link>
      <span className="text-[15px] text-muted">{[rating ? `${rating.stars} ${Number(rating.stars) === 1 ? "star" : "stars"} from ${rating.reviews} ${rating.reviews === 1 ? "review" : "reviews"}` : "No reviews yet", kept ? "Saved" : null].filter(Boolean).join(" · ")}</span>
      {s.mine && s.status === "pending" && (
        <form action={removeStopAction}><input type="hidden" name="stop" value={s.id} /><ConfirmButton label="Remove my stop" confirmLabel="Tap again to remove it" className="btn btn-ghost min-h-11" /></form>
      )}
    </div>
  );
}

export function StopReviewButtons({ stop: s }: { stop: TravelStop }) {
  return (
    <form action={reviewStopAction} className="flex flex-wrap gap-2">
      <input type="hidden" name="stop" value={s.id} />
      {s.status !== "listed" && <Button type="submit" name="to" value="listed" size="sm" variant="primary" icon="check">List it</Button>}
      {s.status !== "hidden" && <Button type="submit" name="to" value="hidden" size="sm" variant="danger" icon="eyeOff">Hide it</Button>}
    </form>
  );
}
