import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { myOrgEvents } from "@/lib/data/producer";
import { eventDates } from "@/lib/producer-core";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { seriesDropAction } from "../actions/series-drop";
import { seriesSaveAction } from "../actions/series-save";
import { seriesShowAction } from "../actions/series-show";
import { seriesOne, seriesShows, seriesStandings } from "../data/series-read";
import { isUuid } from "../domain/form";
import { AwardsPanel } from "./award-panel";
import { canCopy } from "./copy-form";
import { SeriesFields } from "./series-fields";
import { SeriesStandings } from "./series-standings";
import { Line, linkClass, Section, summaryClass } from "./section";

export const seriesOneMetadata: Metadata = { title: "Your series" };

export async function SeriesOnePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { series: s, mine, failed } = await seriesOne(id);
  if (failed) return <ErrorState title="This series can't be read right now" body="Nothing is lost. Try again in a minute." />;
  if (!s || !mine) notFound();
  const [org, shows, standings] = await Promise.all([myOrgEvents(), seriesShows(id), seriesStandings(id)]);
  // The database asks for the same jobs to add a show as to copy one.
  const events = org.rows.filter(canCopy);
  const counted = new Map(shows.rows.map((x) => [x.event_id, Number(x.times)]));
  return (
    <div className="mx-auto grid max-w-[1000px] gap-6">
      <p><Link href="/producer/series" className="underline">Back to your series</Link></p>
      <PageHeader title={s.name} sub={s.is_public ? <Link href={`/series/${s.id}`} className={linkClass}>See the page members see</Link> : "Only you can see this series."} />
      <Section id="shows" title="Shows that count" sub="Tick a show and save it. Times 2 means double points.">
        {org.state === "error" || shows.failed ? <ErrorState title="Your events can't be read right now" body="Try again in a minute." />
          : !events.length ? <Line>No events yet. <Link href="/producer/events/new" className="underline">Create an event</Link>.</Line>
          : (
            <ul className="grid gap-2">
              {events.map((e) => (
                <li key={e.id} className="rounded-[14px] border border-line bg-card p-4">
                  <p className="font-semibold long-text">{e.name}</p>
                  <p className="text-[15px] text-muted">{eventDates(e.starts_on, e.ends_on)}</p>
                  <OfficeForm action={seriesShowAction} hidden={{ series: s.id, event: e.id }} inline reset={false} variant="secondary" size="sm" label={e.name}
                    submit={<>Save<span className="sr-only">: {e.name}</span></>}>
                    <label className="flex min-h-12 items-center gap-2"><input type="checkbox" name="counts" defaultChecked={counted.has(e.id)} className="h-5 w-5" /><span>Counts</span></label>
                    <label htmlFor={`times-${e.id}`} className="grid gap-1 text-[14px]"><span>Times the points</span>
                      <TextInput id={`times-${e.id}`} name="times" inputMode="decimal" defaultValue={counted.get(e.id) ?? 1} className="max-w-[7rem]" />
                    </label>
                  </OfficeForm>
                </li>
              ))}
            </ul>
          )}
      </Section>
      <Section id="standings" title="Standings so far"><SeriesStandings standings={standings} /></Section>
      <AwardsPanel seriesId={s.id} />
      <Card className="grid gap-3">
        <h2>Series settings</h2>
        <OfficeForm action={seriesSaveAction} hidden={{ series: s.id }} submit="Save series" reset={false} label="Series settings">
          <SeriesFields s={s} />
        </OfficeForm>
      </Card>
      <details>
        <summary className={summaryClass}>Delete this series</summary>
        <div className="grid gap-2 py-2">
          <p>This removes the series, its standings and its series awards. Your events and results stay.</p>
          <OfficeForm action={seriesDropAction} hidden={{ series: s.id }} variant="danger" submit="Yes, delete the series" label="Delete this series" />
        </div>
      </details>
    </div>
  );
}
