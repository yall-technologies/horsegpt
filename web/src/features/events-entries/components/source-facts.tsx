import Link from "next/link";
import { dateRange } from "@/lib/events-core";
import { Icon } from "@core/ui/icons";
import { DAY_MS } from "../config/finder";
import type { EventMore } from "../data/event-more";
import { Line, linkClass, Section } from "./section";

/** Where an outside event was listed, everything that listing says, and how to enter it there. */
export function SourceFacts({ more, name, now }: { more: EventMore; name: string; now: Date }) {
  const f = more.facts;
  if (!f) return null;
  const quiet = f.source_seen_at ? Math.floor((now.getTime() - Date.parse(f.source_seen_at)) / DAY_MS) : 0;
  const rows = (f.facts ?? []).filter((x) => Array.isArray(x) && x[0] && x[1]);
  const shown = f.source_key || rows.length || f.enter_how || f.producer_name || f.address || f.event_venues || f.cover || f.ground;
  if (!shown) return null;
  return (
    <Section id="facts" title="The details" sub={more.source ? `Listed by ${more.source.name}${f.source_seen_at ? `, last checked ${dateRange(f.source_seen_at.slice(0, "2027-01-09".length), null)}` : ""}.` : undefined}>
      {f.source_key && quiet > more.numbers.events_quiet_days && (
        <p role="status" className="flex gap-2 rounded-[12px] border border-gold-line bg-gold-soft px-4 py-3"><Icon name="alert" className="mt-0.5 shrink-0 text-gold-ink" />{more.source?.name ?? "The source"} hasn&apos;t shown this event for {quiet} days. Check with the organizer before you haul.</p>
      )}
      {(f.enter_how || f.source_url) && (
        <Line><strong>How to enter: </strong>{f.enter_how ?? `Entries go through ${more.source?.name ?? "the organizer"}, not HorseGPT.`}{" "}
          {f.source_url && <a href={f.source_url} target="_blank" rel="noopener noreferrer" className={linkClass}>Open the original listing<span className="sr-only"> for {name} (opens a new tab)</span></a>}</Line>
      )}
      <dl className="grid gap-2 md:grid-cols-2">
        {f.producer_name && <Fact k="Put on by" v={<Link href={`/events?q=${encodeURIComponent(f.producer_name)}`} className={linkClass}>{f.producer_name}</Link>} />}
        {f.address && <Fact k="Address" v={f.address} />}
        {f.event_venues && <Fact k="Arena" v={<Link href={`/events/venues/${f.event_venues.slug}`} className={linkClass}>{f.event_venues.name}: every event and reviews</Link>} />}
        {f.cover && <Fact k="Arena type" v={f.cover} />}
        {f.ground && <Fact k="Ground" v={f.ground} />}
        {rows.map(([k, v], i) => <Fact key={`${k}-${i}`} k={k} v={v} />)}
      </dl>
    </Section>
  );
}
const Fact = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="rounded-[12px] bg-side px-3 py-2"><dt className="text-[14px] text-muted">{k}</dt><dd className="whitespace-pre-line long-text">{v}</dd></div>;
