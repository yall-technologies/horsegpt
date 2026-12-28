import Link from "next/link";
import { Card } from "@core/ui/card";
import { longDate } from "@/lib/care-dates";
import type { PublicEvent } from "../../domain/public-site";
import { Section } from "./section";

const when = (e: PublicEvent): string => (e.ends_on && e.ends_on !== e.starts_on ? `${longDate(e.starts_on)} to ${longDate(e.ends_on)}` : longDate(e.starts_on));

export const EventsPart = ({ events, member }: { events: PublicEvent[] | null; member: boolean }) => !events?.length ? null : (
  <Section id="events" title="Coming up">
    <ul className="grid gap-3">
      {events.map((e) => (
        <li key={e.slug}>
          <Card className="grid gap-1">
            <h3 className="long-text">{e.name}</h3>
            <p className="long-text">{[when(e), e.venue, [e.city, e.state].filter(Boolean).join(", ")].filter(Boolean).join(". ")}</p>
            {member && <Link href={`/events/${e.slug}`} className="inline-flex min-h-12 items-center justify-self-start long-text">Open {e.name}</Link>}
          </Card>
        </li>
      ))}
    </ul>
  </Section>
);
