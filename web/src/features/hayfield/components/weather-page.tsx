import type { Metadata } from "next";
import { Field as Box, Select } from "@/components/care/fields";
import { dayShort } from "@/lib/care-dates";
import { facts } from "@core/forms/show";
import { AppSwitch } from "@core/ui/app-switch";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { PageHeader } from "@core/ui/page-header";
import { loadSky } from "../services/load-sky";
import { HayTabs } from "./hay-tabs";

export const skyMetadata: Metadata = { title: "Spray and cut days" };
const SPRAY = { ok: "Wind looks right to spray", windy: "Too windy to spray", still: "Too still to spray", rain: "Rain likely, don't spray", unknown: "Spraying: not enough forecast" } as const;
const CUT = { ok: "Dry enough to cut", rain: "Not dry enough to cut", unknown: "Cutting: not enough forecast yet" } as const;
const tone = (s: string) => (s === "ok" ? "ok" : s === "unknown" ? "neutral" : "warn");

async function Body({ field }: { field: string | undefined }) {
  const { spots, at, sky, days, rules } = await loadSky(field);
  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div className="min-w-0"><PageHeader title="Spray and cut days" sub={at ? `The next days at ${at.label}.` : "The next days at your field."} /><HayTabs current="weather" /></div>
      {spots.length > 1 && <form className="flex flex-wrap items-end gap-3"><Box label="Field" htmlFor="sky-field"><Select id="sky-field" name="field" defaultValue={at?.id}>{spots.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Box><button type="submit" className="btn btn-secondary">Show</button></form>}
      {!at ? <EmptyState icon="sun" title="Where are your fields?" body="Draw a field on the map, and its forecast shows here." action={{ label: "Add a field", href: "/hay/fields/new" }} />
        : !sky?.ok ? <p role="alert" className="error-box">{sky?.reason === "not_us" ? "The forecast covers US places only." : "The forecast isn't answering. Try again in a few minutes."}</p>
        : <ul className="grid gap-3">{days.map((d) => (
            <li key={d.date} className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
              <p className="font-semibold">{dayShort(d.date)}</p>
              <p className="text-[15px] text-muted">{facts(d.sky.text, d.sky.highF !== null && `High ${d.sky.highF}°F`, d.sky.windMph != null && `Wind to ${d.sky.windMph} mph`, d.sky.rainPct !== null && `Rain ${d.sky.rainPct}%`)}</p>
              <p className="flex flex-wrap gap-2"><Badge tone={tone(d.spray)}>{SPRAY[d.spray]}</Badge><Badge tone={tone(d.cut)}>{CUT[d.cut]}</Badge></p>
            </li>
          ))}</ul>}
      <p className="text-[15px] text-muted">Spraying looks for wind from {rules.windLow} to {rules.windHigh} mph. Cutting looks for {rules.dryDays} days in a row with rain at {rules.rainPct}% or less. The product label always wins. Forecast from the US National Weather Service.</p>
    </div>
  );
}
export async function WeatherPage({ searchParams }: { searchParams: Promise<{ field?: string }> }) {
  const { field } = await searchParams;
  return <AppSwitch on="app_hayfield" name="HayField">{() => <Body field={field} />}</AppSwitch>;
}
