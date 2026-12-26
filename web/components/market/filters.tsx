import { Field, Select, TextInput } from "@/components/care/fields";
import { buttonClass, Icon } from "@core/ui";
import { US_STATES } from "@core/config/states";
import { activeFilterCount, BREEDS, DISCIPLINES, HORSE_KINDS, SEXES, SORTS, type Filters } from "@/lib/market/core";

// The filter form. A plain GET form: every filter lands in the address, so Back and sharing work with no script.
// Phones get it folded under one "Filters" button; laptops see it open in the left column.
export function FilterForm({ f, idp, ship = "" }: { f: Filters; idp: string; ship?: string }) {
  const stud = f.kind === "stallion_service";
  const horse = !f.kind || (HORSE_KINDS as readonly string[]).includes(f.kind);
  const id = (k: string) => `${idp}-${k}`;
  return (
    <form method="get" action="/market" role="search" aria-label="Filter ads" className="grid gap-3">
      {f.kind && <input type="hidden" name="kind" value={f.kind} />}
      <Field label="Search" htmlFor={id("q")}><TextInput id={id("q")} name="q" defaultValue={f.q} placeholder="Name, sire, saddle maker…" autoComplete="off" /></Field>
      {horse && (
        <>
          <Field label="Breed" htmlFor={id("breed")}>
            <Select id={id("breed")} name="breed" defaultValue={f.breed}><option value="">Any breed</option>{BREEDS.map((b) => <option key={b} value={b}>{b}</option>)}</Select>
          </Field>
          <Field label="Sex" htmlFor={id("sex")}>
            <Select id={id("sex")} name="sex" defaultValue={f.sex}><option value="">Any</option>{SEXES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
          </Field>
          <Field label="Discipline" htmlFor={id("discipline")}>
            <Select id={id("discipline")} name="discipline" defaultValue={f.discipline}><option value="">Any</option>{DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}</Select>
          </Field>
        </>
      )}
      <Field label="State" htmlFor={id("state")}>
        <Select id={id("state")} name="state" defaultValue={f.state}><option value="">Anywhere</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select>
      </Field>
      {stud && (
        <Field label="How he's bred" htmlFor={id("ship")}>
          <Select id={id("ship")} name="ship" defaultValue={ship}>
            <option value="">Any way</option><option value="fresh_cooled">Cooled, shipped</option><option value="frozen">Frozen</option>
            <option value="live_cover">Live cover</option><option value="ai_on_farm">AI on the farm</option>
          </Select>
        </Field>
      )}
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="mb-1 font-semibold">{stud ? "Stud fee in dollars" : "Price in dollars"}</legend>
        <Field label="From" htmlFor={id("min")}><TextInput id={id("min")} name="min" inputMode="numeric" defaultValue={f.minPrice ?? ""} placeholder="0" /></Field>
        <Field label="To" htmlFor={id("max")}><TextInput id={id("max")} name="max" inputMode="numeric" defaultValue={f.maxPrice ?? ""} placeholder="Any" /></Field>
      </fieldset>
      {horse && (
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="mb-1 font-semibold">Age in years</legend>
          <Field label="From" htmlFor={id("min_age")}><TextInput id={id("min_age")} name="min_age" inputMode="numeric" defaultValue={f.minAge ?? ""} placeholder="0" /></Field>
          <Field label="To" htmlFor={id("max_age")}><TextInput id={id("max_age")} name="max_age" inputMode="numeric" defaultValue={f.maxAge ?? ""} placeholder="Any" /></Field>
        </fieldset>
      )}
      <Field label="Sort" htmlFor={id("sort")}>
        <Select id={id("sort")} name="sort" defaultValue={f.sort}>{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
      </Field>
      <button type="submit" className={buttonClass("primary", "md", "w-full")}><Icon name="search" />Show ads</button>
      {activeFilterCount(f) > 0 && <a href={f.kind ? `/market?kind=${f.kind}` : "/market"} className="inline-flex min-h-12 items-center justify-center font-semibold">Clear filters</a>}
    </form>
  );
}
