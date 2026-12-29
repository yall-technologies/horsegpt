import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { longDate, timeIn, ymdIn } from "@/lib/care-dates";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { openClass } from "../actions/open-class";
import type { ShowClass } from "../data/shows";
import { disciplineName } from "../domain/race";

/** One show with the classes members can pick in. */
export function ShowCard({ classes, tz }: { classes: ShowClass[]; tz: string }) {
  const show = classes[0];
  if (!show) return null;
  return (
    <Card className="grid gap-3">
      <div>
        <h2 className="text-[19px] long-text"><Link href={`/events/${show.slug}`} className="inline-flex min-h-12 items-center underline">{show.event_name}</Link></h2>
        <p className="text-[15px] text-muted">{["Starts " + longDate(show.starts_on), [show.city, show.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</p>
      </div>
      <ul className="grid gap-3">
        {classes.map((c) => (
          <li key={c.class_id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <div className="min-w-0 flex-1 basis-56">
              <h3 className="text-[17px] long-text">{c.class_name}</h3>
              <p className="text-[15px] text-muted num">
                {[disciplineName(c.discipline), c.starts_at && `${longDate(ymdIn(c.starts_at, tz))}, ${timeIn(c.starts_at, tz)}`, `${c.entries} entered`].filter(Boolean).join(" · ")}
              </p>
            </div>
            {c.card_id ? <ButtonLink href={`/race-picks/${c.card_id}`} variant="primary">Make my picks</ButtonLink>
              : <ActionForm action={openClass} submit="Open picks" hidden={{ class: c.class_id }} />}
          </li>
        ))}
      </ul>
    </Card>
  );
}
