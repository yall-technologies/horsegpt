import Link from "next/link";
import { shortDate } from "@/lib/care-dates";
import { ErrorState } from "@core/ui/error-state";
import type { Loaded } from "@core/data/safe";
import type { NearEvent } from "../services/load-offspring";
import type { ParentWords } from "./offspring-words";

export function OffspringEvents({ events, today, words }: { events: Loaded<NearEvent>; today: string; words: ParentWords }) {
  return (
    <div className="grid gap-2">
      <h3 className="text-[19px]">Events near {words.their} offspring</h3>
      {events.state === "error" ? <ErrorState title="Events can't be read right now" body="Try again in a minute." />
        : !events.rows.length ? <p className="text-muted">None coming up. An event shows here when it is near the farm where one of {words.their} foals lives, so set where each foal lives on its page.</p>
        : (
          <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
            {events.rows.map((e) => (
              <li key={e.event_id} className="grid gap-0.5 px-4 py-3">
                <Link href={`/events/${e.slug}`} className="inline-flex min-h-12 items-center font-semibold long-text">{e.name}</Link>
                <p className="text-[15px] text-muted long-text num">{[shortDate(e.starts_on, today), [e.city, e.state].filter(Boolean).join(", "), e.miles === null ? null : `${e.miles} miles`].filter(Boolean).join(" · ")}</p>
                <p className="text-[15px] long-text">Near {e.foals.join(", ")}</p>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
