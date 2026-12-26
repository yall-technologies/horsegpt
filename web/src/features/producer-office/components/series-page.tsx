import type { Metadata } from "next";
import Link from "next/link";
import { OfficeForm } from "@/components/producer/office-form";
import { myProducerApp } from "@/lib/data/producer";
import { liveNumbers } from "@core/policy/live";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { seriesSaveAction } from "../actions/series-save";
import { mySeries } from "../data/series-read";
import { SeriesFields } from "./series-fields";
import { Line, linkClass } from "./section";

export const seriesListMetadata: Metadata = { title: "Your points series" };

export async function SeriesListPage() {
  const [r, app, n] = await Promise.all([mySeries(), myProducerApp(), liveNumbers(["producer_series_best"])]);
  return (
    <div className="mx-auto grid max-w-[820px] gap-5">
      <p><Link href="/producer" className="underline">Back to Producer</Link></p>
      <PageHeader title="Your points series" sub="A run of shows where points add up." />
      {r.failed ? <ErrorState title="Your series can't be read right now" body="Nothing is lost. Try again in a minute." />
        : !r.rows.length ? <Line>No series yet.</Line>
        : (
          <ul className="grid gap-2">
            {r.rows.map((s) => (
              <li key={s.id} className="rounded-[14px] border border-line bg-card px-4 py-2">
                <Link href={`/producer/series/${s.id}`} className={`${linkClass} inline-flex min-h-11 items-center long-text`}>{s.name}</Link>
                <p className="text-[15px] text-muted">{s.is_public ? "Members can see it" : "Only you can see it"}</p>
              </li>
            ))}
          </ul>
        )}
      {app.isProducer ? (
        <Card className="grid gap-3">
          <h2>Make a series</h2>
          <OfficeForm action={seriesSaveAction} submit="Make series" reset={false} label="Make a series">
            <SeriesFields bestShows={n.producer_series_best} />
          </OfficeForm>
        </Card>
      ) : <Line>You can make a series once you are an approved producer. <Link href="/producer#apply" className="underline">Apply on the Producer page</Link>.</Line>}
    </div>
  );
}
