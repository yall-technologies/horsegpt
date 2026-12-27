import Link from "next/link";
import { US_STATES } from "@core/config/states";
import { buttonClass } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { EVENT_KINDS } from "@/lib/events-core";
import { Field, Select, TextInput } from "@/components/care/fields";
import { NearMe } from "@/components/events/near-me";
import { ADDED_MONEY, RADII_MILES, SORTS, WHO, type View } from "../config/finder";
import { isNarrowed, type Filters } from "../domain/filters";
import { kindLabel } from "./event-card";

const FORM = "event-search";

function Ticks({ legend, name, options, on }: { legend: string; name: string; options: { value: string; label: string }[]; on: string[] }) {
  return (
    <fieldset className="grid gap-1 md:col-span-3">
      <legend className="mb-1 font-semibold">{legend}</legend>
      <div className="grid grid-cols-2 gap-x-3 md:grid-cols-4">
        {options.map((o) => (
          <label key={o.value} className="flex min-h-11 items-center gap-2.5 text-[15.5px]">
            <input type="checkbox" name={name} value={o.value} defaultChecked={on.includes(o.value)} className="h-5 w-5 shrink-0 accent-teal" />{o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The search box of the finder: three fields first, everything else one tap away. Works without scripts. */
type Props = { f: Filters; view: View; year: number | null; disciplines: string[]; covers: string[]; grounds: string[]; groups: string[]; milesUsual: number };
export function FinderForm({ f, view, year, disciplines, covers, grounds, groups, milesUsual }: Props) {
  const past = view === "past";
  const near = f.lat !== undefined && f.lng !== undefined;
  const more = [f.disciplines, f.added, f.open, f.who, f.sort, f.from, f.to, f.cover, f.ground, f.group, (f.kinds?.length ?? 0) > 1, (f.states?.length ?? 0) > 1].some(Boolean);
  const radii = [...new Set([...RADII_MILES, milesUsual])].sort((a, b) => a - b);
  const picks = [
    { name: "cover", label: "Indoor or outdoor", choices: covers, value: f.cover },
    { name: "ground", label: "Ground", choices: grounds, value: f.ground },
    { name: "group", label: "Association", choices: groups, value: f.group },
  ];
  return (
    <form id={FORM} action="/events" method="get" role="search" aria-label="Find events" className="mb-6 grid gap-3 rounded-[16px] border border-line bg-card p-4 md:grid-cols-[2fr_1fr_1fr] md:items-end">
      {view !== "list" && <input type="hidden" name="view" value={view} />}
      <Field label="Event, venue or town" htmlFor="ev-q"><TextInput id="ev-q" name="q" defaultValue={f.q} placeholder="For example: Winter Series" autoComplete="off" /></Field>
      <Field label="State" htmlFor="ev-state">
        <Select id="ev-state" name="state" defaultValue={f.states?.[0] ?? ""}>
          <option value="">Any state</option>
          {US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </Select>
      </Field>
      {past ? <Field label="Year" htmlFor="ev-year"><TextInput id="ev-year" name="year" inputMode="numeric" pattern="\d{4}" defaultValue={year ?? ""} placeholder="Any year" /></Field> : (
        <>
          <Field label="Kind" htmlFor="ev-kind">
            <Select id="ev-kind" name="kind" defaultValue={f.kinds?.[0] ?? ""}>
              <option value="">Any kind</option>
              {EVENT_KINDS.map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}
            </Select>
          </Field>
          <input type="hidden" name="lat" defaultValue={f.lat ?? ""} />
          <input type="hidden" name="lng" defaultValue={f.lng ?? ""} />
          <details open={more || undefined} className="group md:col-span-3">
            <summary className="inline-flex min-h-12 cursor-pointer items-center gap-2 font-semibold text-teal-dark underline underline-offset-4"><Icon name="filter" />More filters</summary>
            <div className="mt-2 grid gap-3 md:grid-cols-3">
              <Field label="From" htmlFor="ev-from"><TextInput id="ev-from" name="from" type="date" defaultValue={f.from} /></Field>
              <Field label="To" htmlFor="ev-to"><TextInput id="ev-to" name="to" type="date" defaultValue={f.to} /></Field>
              <Field label="Within" htmlFor="ev-r" hint={near ? undefined : "Tap Near me to use this."}>
                <Select id="ev-r" name="r" defaultValue={String(f.miles ?? (near ? "" : milesUsual))}>
                  <option value="">Any distance</option>
                  {radii.map((m) => <option key={m} value={m}>{m} miles of me</option>)}
                </Select>
              </Field>
              <Field label="Added money" htmlFor="ev-added">
                <Select id="ev-added" name="added" defaultValue={f.added ?? ""}>
                  <option value="">Any</option>
                  {ADDED_MONEY.map((n) => <option key={n} value={n}>${n.toLocaleString("en-US")} or more</option>)}
                </Select>
              </Field>
              <Field label="Show" htmlFor="ev-who"><Select id="ev-who" name="who" defaultValue={f.who ?? ""}>{WHO.map((w) => <option key={w.key} value={w.key}>{w.label}</option>)}</Select></Field>
              <Field label="Sort by" htmlFor="ev-sort"><Select id="ev-sort" name="sort" defaultValue={f.sort ?? "date"}>{SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</Select></Field>
              {picks.map((x) => (
                <Field key={x.name} label={x.label} htmlFor={`ev-${x.name}`}>
                  <Select id={`ev-${x.name}`} name={x.name} defaultValue={x.value ?? ""}>
                    <option value="">Any</option>
                    {x.choices.map((c) => <option key={c} value={c}>{c}</option>)}
                  </Select>
                </Field>
              ))}
              <label className="flex min-h-11 items-center gap-2.5 text-[15.5px] md:col-span-3">
                <input type="checkbox" name="open" value="1" defaultChecked={f.open} className="h-5 w-5 accent-teal" />Only events taking entries on HorseGPT now
              </label>
              <Ticks legend="Sports" name="sport" options={disciplines.map((d) => ({ value: d, label: d }))} on={f.disciplines ?? []} />
              <details className="md:col-span-3">
                <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal-dark underline underline-offset-4">More than one state</summary>
                <Ticks legend="Also in" name="state" options={US_STATES.map(([value, label]) => ({ value, label }))} on={f.states?.slice(1) ?? []} />
              </details>
            </div>
          </details>
        </>
      )}
      <div className="flex flex-wrap items-start gap-2 md:col-span-3">
        <button type="submit" className={buttonClass("primary", "md")}><span aria-hidden="true"><Icon name="search" /></span>Find events</button>
        {!past && <NearMe formId={FORM} on={near} />}
        {(isNarrowed(f) || year) && <Link href={view === "list" ? "/events" : `/events?view=${view}`} className={buttonClass("ghost", "sm")}>Clear</Link>}
      </div>
      {near && !past && <p className="text-[15px] text-muted md:col-span-3">{f.miles ? `Showing events within ${f.miles} miles of where you are.` : "Showing how far each event is from where you are."}</p>}
    </form>
  );
}
