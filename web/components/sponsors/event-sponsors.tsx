import { eventSponsors } from "@/lib/data/services";
import { hostOf } from "@/lib/news-core";

// Thank-you list of an event's sponsors (horsegpt.event_sponsors). Shows nothing when there are none, when the
// table isn't there yet, or for anyone under 13. Drop into an event page: <EventSponsors eventId={event.id} />
export async function EventSponsors({ eventId }: { eventId: string }) {
  const r = await eventSponsors(eventId);
  if (r.state !== "ok" || r.rows.length === 0) return null;
  return (
    <section aria-labelledby={`es-${eventId}`} className="grid gap-3 rounded-[16px] border border-line bg-side p-4 md:p-5">
      <h2 id={`es-${eventId}`} className="text-[18px]">Thank you to our sponsors</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {r.rows.map((s) => (
          <li key={s.id} className="grid gap-0.5 rounded-[12px] border border-line bg-card px-4 py-3">
            <span className="flex flex-wrap items-baseline gap-2">
              {s.website
                ? <a href={s.website} target="_blank" rel="noopener noreferrer sponsored" className="font-semibold">{s.name}<span className="sr-only"> (opens {hostOf(s.website)} in a new tab)</span></a>
                : <span className="font-semibold">{s.name}</span>}
              {s.level && <span className="text-[14px] text-muted">{s.level}</span>}
            </span>
            {s.thanks_text && <span className="text-[14.5px] text-muted long-text">{s.thanks_text}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
