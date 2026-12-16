import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { StreamCard } from "@/components/events-extra/stream-card";
import { liveAcrossEvents } from "@/lib/data/events-extra";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Live now" };
export const dynamic = "force-dynamic";

// Every event stream that is live now, across events, and what starts in the next day.
export default async function LivePage() {
  const now = new Date();
  const [r, tz] = await Promise.all([liveAcrossEvents(now), getTz()]);
  const header = <PageHeader title="Live now" sub="Streams from events on HorseGPT. Video plays from the producer's provider." />;
  if (r.state === "missing") return <>{header}<EmptyState icon="video" title="Event video isn't switched on yet" body="Nothing is lost. Check back soon." /></>;
  if (r.state === "error") return <>{header}<ErrorState title="Live video can't be read right now" body="Check your signal and try again in a minute." /></>;
  if (!r.live.length && !r.soon.length) {
    return <>{header}<EmptyState icon="video" title="Nothing live right now" body="When a producer goes live or posts a stream for today, it shows here." action={{ label: "Browse events", href: "/events" }} /></>;
  }
  return (
    <>
      {header}
      <div className="grid gap-7">
        {r.live.length > 0 && (
          <section aria-labelledby="live-h" className="grid gap-3">
            <h2 id="live-h">Live now ({r.live.length})</h2>
            <ul className="grid gap-4 md:grid-cols-2">
              {r.live.map((s) => (
                <li key={s.id} className="grid content-start gap-1">
                  <StreamCard s={s} now={now} tz={tz} eventName={s.event_name} />
                  <Link href={`/events/${s.event_id}?tab=watch`} className="inline-flex min-h-12 items-center px-1 font-semibold">Event page<span className="sr-only">: {s.event_name}</span></Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {r.soon.length > 0 && (
          <section aria-labelledby="soon-h" className="grid gap-3">
            <h2 id="soon-h">Starting in the next day</h2>
            <ul className="grid gap-4 md:grid-cols-2">
              {r.soon.map((s) => <li key={s.id}><StreamCard s={s} now={now} tz={tz} eventName={s.event_name} embed={false} /></li>)}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
