import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@core/ui/button";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate, shortDate, todayIn, ymdIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { MS_PER_MINUTE } from "@core/config/units";
import { HorseTap } from "../components/places/horse-tap";
import { SwitchedOff } from "../components/places/switched-off";
import { loadRideRules } from "../data/load-rules";
import { listLogs } from "../data/rides";
import { listTracks } from "../data/tracks";
import { getUnits } from "../data/units";
import { KIND_LABEL, distWords, minutesWords } from "../domain/ride-core";

const TRAY_SHOWN = 30;

export const dayMetadata: Metadata = { title: "My day" };

export async function DayPage() {
  const rules = await loadRideRules();
  if (!rules.on.allDay) return <SwitchedOff title="My day" />;
  const [tracks, loose, horses, units, tz] = await Promise.all([listTracks(), listLogs({ noHorse: true, limit: TRAY_SHOWN }), listHorses(), getUnits(), getTz()]);
  const today = todayIn(tz);
  const list = horses.rows.map((h) => ({ id: h.id, name: callName(h) }));
  return (
    <>
      <PageHeader title="My day" sub="Track the whole day once, then sort it into rides."
        action={<ButtonLink href="/ride/track?day=1" variant="primary" icon="pin">Track my whole day</ButtonLink>} />
      <section aria-labelledby="tracks-h" className="grid gap-3">
        <h2 id="tracks-h">Your tracks</h2>
        {tracks.failed ? (
          <ErrorState title="Your tracks didn't load." body="It may be a weak signal. Reload the page to try again." />
        ) : !tracks.rows.length ? (
          <EmptyState icon="pin" title="No whole-day tracks yet" body="Start one in the morning and leave it running. Later you cut it into rides here." action={{ label: "Track my whole day", href: "/ride/track?day=1" }} />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2" aria-label="Whole-day tracks">
            {tracks.rows.map((t) => {
              const minutes = t.ended_at ? (Date.parse(t.ended_at) - Date.parse(t.started_at)) / MS_PER_MINUTE : null;
              return (
                <li key={t.id}>
                  <Link href={`/ride/day/${t.id}`} className="grid min-h-14 gap-1 rounded-[16px] border border-line bg-card p-3 text-ink no-underline hover:bg-side hover:text-ink">
                    <span className="font-semibold long-text">{t.label ?? longDate(ymdIn(new Date(t.started_at), tz))}</span>
                    <span className="text-muted">{[t.tracker === "horse" ? "Tracked on a horse" : "Tracked on you", minutes ? minutesWords(minutes) : null].filter(Boolean).join(" · ")}</span>
                    <span><Badge tone={t.done ? "ok" : "gold"}>{t.done ? "Sorted" : "Still to sort"}</Badge></span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section aria-labelledby="loose-h" className="mt-6 grid gap-3">
        <h2 id="loose-h">Rides with no horse</h2>
        {loose.failed ? (
          <ErrorState title="These rides didn't load." body="Reload the page to try again." />
        ) : !loose.rows.length ? (
          <p className="text-muted">None. Every ride has its horse.</p>
        ) : !list.length ? (
          <p className="text-muted">Add a horse first, then tap its name here to put it on a ride.</p>
        ) : (
          <ul className="grid gap-3" aria-label="Rides with no horse">
            {loose.rows.map((r) => {
              const title = [KIND_LABEL[r.kind] ?? "Ride", shortDate(r.on_date, today), r.distance_m ? distWords(r.distance_m, units) : null, r.minutes ? minutesWords(r.minutes) : null].filter(Boolean).join(" · ");
              return (
                <li key={r.id}>
                  <Card className="grid gap-2">
                    <Link href={`/ride/${r.id}`} className="font-semibold">{title}</Link>
                    <HorseTap logId={r.id} ride={title} horses={list} />
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
