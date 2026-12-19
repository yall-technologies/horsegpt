import type { Metadata } from "next";
import Link from "next/link";
import { TzCookie } from "@/components/care/tz-cookie";
import { CsvImport, GpxImport, TemplateLink } from "./connect/imports";
import { RouteSketch } from "./connect/route-sketch";
import { Card, Icon, PageHeader } from "@core/ui";
import { longDate, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { recentImports } from "../services/recent-imports";
import { METERS_PER_MILE } from "@/lib/travel/gpx";
import { getTz } from "@core/config/tz";
import { LIST } from "../config/limits";

export const importMetadata: Metadata = { title: "Import" };

export async function ImportPage() {
  const tz = await getTz();
  const [horses, recent] = await Promise.all([listHorses(), recentImports(LIST.recentImports)]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  return (
    <div className="mx-auto grid max-w-[960px] gap-6">
      <TzCookie current={tz} />
      <div><Link href="/connect" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Connections</Link></div>
      <PageHeader title="Import" sub="Bring in rides from your watch or riding app, and horses and health records from a spreadsheet. You see every row before anything is saved." />

      <section aria-labelledby="gpx-h" className="grid gap-3">
        <h2 id="gpx-h" className="text-[20px]">Rides from a watch or app (GPX)</h2>
        <Card className="grid gap-3">
          <p className="text-[15px] text-muted">In Equilab, Strava, Garmin Connect and most watch apps, open a ride and look for Export or Download GPX. Save the file, then pick it here.</p>
          <GpxImport today={todayIn(tz)} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} />
        </Card>
      </section>

      <section aria-labelledby="recent-h" className="grid gap-3">
        <h2 id="recent-h" className="text-[20px]">Recent imported rides</h2>
        {recent.rows.length === 0 ? <p className="text-muted">{recent.failed ? "Your rides didn't load. Reload the page." : "No imported rides yet."}</p> : (
          <ul className="grid gap-2 md:grid-cols-2">
            {recent.rows.map((r) => (
              <li key={r.id} className="flex gap-3 rounded-[14px] border border-line bg-card p-3">
                {r.route.length > 1 ? <RouteSketch coords={r.route} label={`Route of the ride on ${longDate(r.onDate)}`} className="h-20 w-20 shrink-0 rounded-[10px] border border-line bg-side" /> : null}
                <span className="grid min-w-0 content-start gap-0.5">
                  <span className="font-semibold long-text">{r.what ?? "Ride"}</span>
                  <span className="text-[15px] text-muted">{longDate(r.onDate)}{r.animalId && names.get(r.animalId) ? ` · ${names.get(r.animalId)}` : ""}</span>
                  <span className="text-[15px]">{[r.distanceM !== null ? `${(r.distanceM / METERS_PER_MILE).toFixed(2)} miles` : null, r.minutes !== null ? `${r.minutes} minutes` : null].filter(Boolean).join(" · ")}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="csv-rides-h" className="grid gap-3">
        <h2 id="csv-rides-h" className="text-[20px]">Rides from a spreadsheet (CSV)</h2>
        <Card className="grid gap-2">
          <p className="text-[15px] text-muted">Columns: date, minutes, distance_miles, horse, notes. Save your spreadsheet as CSV.</p>
          <TemplateLink kind="rides" />
          <CsvImport kind="rides" what="rides" />
        </Card>
      </section>

      <section aria-labelledby="csv-horses-h" className="grid gap-3">
        <h2 id="csv-horses-h" className="text-[20px]">Horses (CSV)</h2>
        <Card className="grid gap-2">
          <p className="text-[15px] text-muted">Columns: name (what you call the horse), registered_name, breed, sex (mare, stallion, gelding, filly, colt), color, foal_year.</p>
          <TemplateLink kind="horses" />
          <CsvImport kind="horses" what="horses" />
        </Card>
      </section>

      <section aria-labelledby="csv-health-h" className="grid gap-3">
        <h2 id="csv-health-h" className="text-[20px]">Health records (CSV)</h2>
        <Card className="grid gap-2">
          <p className="text-[15px] text-muted">Columns: date, horse (as it&rsquo;s named in HorseGPT), kind (for example Vaccine, Coggins test, Deworming, Farrier visit, Vet visit), details. Add the horses first.</p>
          <TemplateLink kind="health" />
          <CsvImport kind="health" what="health records" />
        </Card>
      </section>
    </div>
  );
}
