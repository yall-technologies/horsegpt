import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eventDates } from "@/lib/producer-core";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { seriesOne, seriesShows, seriesStandings } from "../data/series-read";
import { isUuid } from "../domain/form";
import { AwardsList } from "./award-list";
import { SeriesStandings } from "./series-standings";
import { Line, linkClass, Section } from "./section";

export const seriesPublicMetadata: Metadata = { title: "Series standings" };

export async function SeriesPublicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { series: s, failed } = await seriesOne(id);
  if (failed) return <ErrorState title="This series can't be read right now" body="Try again in a minute." />;
  if (!s) notFound();
  const [shows, standings] = await Promise.all([seriesShows(id), seriesStandings(id)]);
  const seen = shows.rows.filter((x) => x.events);
  return (
    <div className="mx-auto grid max-w-[1000px] gap-6">
      <PageHeader title={s.name} sub={s.about} />
      <Section id="shows" title="Shows">
        {shows.failed ? <ErrorState title="The shows can't be read right now" body="Try again in a minute." />
          : !seen.length ? <Line>No shows listed yet.</Line>
          : (
            <ul className="grid gap-2">
              {seen.map((x) => x.events && (
                <li key={x.event_id} className="rounded-[14px] border border-line bg-card px-4 py-2">
                  <Link href={`/events/${x.events.slug}`} className={`${linkClass} inline-flex min-h-11 items-center long-text`}>{x.events.name}</Link>
                  <p className="text-[15px] text-muted">{eventDates(x.events.starts_on, null)}{Number(x.times) !== 1 && <> · <span>Points times</span> <span className="num">{Number(x.times)}</span></>}</p>
                </li>
              ))}
            </ul>
          )}
      </Section>
      <Section id="standings" title="Standings"><SeriesStandings standings={standings} /></Section>
      <AwardsList seriesId={s.id} />
    </div>
  );
}
