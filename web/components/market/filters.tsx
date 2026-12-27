import type { ReactNode } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { buttonClass, Icon } from "@core/ui";
import { US_STATES } from "@core/config/states";
import {
  activeFilterCount, CONDITIONS, DEFAULT_MILES, HORSE_KINDS, MAX_HEIGHT_HANDS, MILES_CHOICES, MIN_HEIGHT_HANDS, SECTION_LABEL, SECTIONS, SEXES,
  filtersToQuery, SORTS, type Filters,
} from "@/lib/market/core";

function Tick({ id, name, label, on }: { id: string; name: string; label: string; on: boolean }) {
  return (
    <label htmlFor={id} className="flex min-h-11 items-center gap-3">
      <input id={id} type="checkbox" name={name} value="1" defaultChecked={on} className="h-5 w-5 shrink-0" />
      <span>{label}</span>
    </label>
  );
}

function Pair({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="grid grid-cols-2 gap-2">
      <legend className="mb-1 font-semibold">{legend}</legend>
      {children}
    </fieldset>
  );
}

// A typed value from a saved search or a sentence may not be on Admin's list: keep it as a choice.
const withPicked = (list: readonly string[], picked: string) => (picked && !list.includes(picked) ? [picked, ...list] : list);

// The filter form. A plain GET form: every filter lands in the address, so Back and sharing work with no script.
// Phones get it folded under one "Filters" button; laptops see it open in the left column.
export function FilterForm({ f, idp, breeds, disciplines, soldOn, ship = "" }: {
  f: Filters; idp: string; breeds: readonly string[]; disciplines: readonly string[]; soldOn: boolean; ship?: string;
}) {
  const stud = f.kind === "stallion_service";
  const horse = !f.kind || (HORSE_KINDS as readonly string[]).includes(f.kind);
  const id = (k: string) => `${idp}-${k}`;
  const more = Boolean(f.color || f.sire || f.condition || f.minHeight != null || f.maxHeight != null || f.video || f.records || f.dropped || f.following || f.sold);
  const number = (name: string, label: string, value: number | null, hint: string) => (
    <Field label={label} htmlFor={id(name)}><TextInput id={id(name)} name={name} inputMode="decimal" defaultValue={value ?? ""} placeholder={hint} /></Field>
  );
  // A new address means a new form, so the boxes always show the filters that are on, also after a tap on a tab.
  return (
    <form key={filtersToQuery(f)} method="get" action="/market" role="search" aria-label="Filter ads" className="grid gap-3">
      {f.group && <input type="hidden" name="group" value={f.group} />}
      <Field label="Search" htmlFor={id("q")}><TextInput id={id("q")} name="q" defaultValue={f.q} placeholder="Name, sire, saddle maker…" autoComplete="off" /></Field>
      <Field label="Section" htmlFor={id("kind")}>
        <Select id={id("kind")} name="kind" defaultValue={f.kind ?? ""}><option value="">All ads</option>{SECTIONS.map((k) => <option key={k} value={k}>{SECTION_LABEL[k]}</option>)}</Select>
      </Field>
      {horse && (
        <>
          <Field label="Breed" htmlFor={id("breed")}>
            <Select id={id("breed")} name="breed" defaultValue={f.breed}><option value="">Any breed</option>{withPicked(breeds, f.breed).map((b) => <option key={b} value={b}>{b}</option>)}</Select>
          </Field>
          <Field label="Sex" htmlFor={id("sex")}>
            <Select id={id("sex")} name="sex" defaultValue={f.sex}><option value="">Any</option>{SEXES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
          </Field>
          <Field label="Discipline" htmlFor={id("discipline")}>
            <Select id={id("discipline")} name="discipline" defaultValue={f.discipline}><option value="">Any</option>{withPicked(disciplines, f.discipline).map((d) => <option key={d} value={d}>{d}</option>)}</Select>
          </Field>
        </>
      )}
      <Field label="State" htmlFor={id("state")}>
        <Select id={id("state")} name="state" defaultValue={f.state}><option value="">Anywhere</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select>
      </Field>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Field label="Town or ZIP" htmlFor={id("near")}><TextInput id={id("near")} name="near" defaultValue={f.near} autoComplete="postal-code" /></Field>
        <Field label="Miles" htmlFor={id("miles")}>
          <Select id={id("miles")} name="miles" defaultValue={f.miles ?? DEFAULT_MILES}>{MILES_CHOICES.map((m) => <option key={m} value={m}>{m}</option>)}</Select>
        </Field>
      </div>
      {stud && (
        <Field label="How he's bred" htmlFor={id("ship")}>
          <Select id={id("ship")} name="ship" defaultValue={ship}>
            <option value="">Any way</option><option value="fresh_cooled">Cooled, shipped</option><option value="frozen">Frozen</option>
            <option value="live_cover">Live cover</option><option value="ai_on_farm">AI on the farm</option>
          </Select>
        </Field>
      )}
      <Pair legend={stud ? "Stud fee in dollars" : "Price in dollars"}>
        {number("min", "From", f.minPrice, "0")}
        {number("max", "To", f.maxPrice, "Any")}
      </Pair>
      {horse && (
        <Pair legend="Age in years">
          {number("min_age", "From", f.minAge, "0")}
          {number("max_age", "To", f.maxAge, "Any")}
        </Pair>
      )}
      <details open={more} className="rounded-[12px] border border-line bg-card">
        <summary className="flex min-h-12 cursor-pointer items-center px-3 font-semibold">More filters</summary>
        <div className="grid gap-3 border-t border-line p-3">
          {horse && (
            <>
              <Field label="Color" htmlFor={id("color")}><TextInput id={id("color")} name="color" defaultValue={f.color} autoComplete="off" /></Field>
              <Field label="Sire or dam" htmlFor={id("sire")}><TextInput id={id("sire")} name="sire" defaultValue={f.sire} autoComplete="off" /></Field>
              <Pair legend="Height in hands">
                {number("min_h", "From", f.minHeight, String(MIN_HEIGHT_HANDS))}
                {number("max_h", "To", f.maxHeight, String(MAX_HEIGHT_HANDS))}
              </Pair>
            </>
          )}
          <Field label="Condition" htmlFor={id("cond")}>
            <Select id={id("cond")} name="cond" defaultValue={f.condition}><option value="">Any</option>{CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}</Select>
          </Field>
          <div className="grid">
            <Tick id={id("video")} name="video" label="Has a video" on={f.video} />
            <Tick id={id("records")} name="records" label="Records shared" on={f.records} />
            <Tick id={id("dropped")} name="dropped" label="Price dropped" on={f.dropped} />
            <Tick id={id("following")} name="following" label="From people you follow" on={f.following} />
            {soldOn && <Tick id={id("sold")} name="sold" label="Sold ads and their prices" on={f.sold} />}
          </div>
        </div>
      </details>
      <Field label="Sort" htmlFor={id("sort")}>
        <Select id={id("sort")} name="sort" defaultValue={f.sort}>{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
      </Field>
      <button type="submit" className={buttonClass("primary", "md", "w-full")}><Icon name="search" />Show ads</button>
      {activeFilterCount(f) > 0 && <a href={f.kind ? `/market?kind=${f.kind}` : "/market"} className="inline-flex min-h-12 items-center justify-center font-semibold">Clear filters</a>}
    </form>
  );
}
