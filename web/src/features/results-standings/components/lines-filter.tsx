import Link from "next/link";
import { Field, Select } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { SHOWS, SORTS, isFiltered, type LineView } from "../domain/line-view";

type Choice = { value: string; label: string };
const words = (all: Record<string, string>): Choice[] => Object.entries(all).map(([value, label]) => ({ value, label }));

function Pick({ name, label, value, choices, any }: { name: string; label: string; value: string | null; choices: Choice[]; any?: string }) {
  const id = `lf-${name}`;
  return (
    <Field label={label} htmlFor={id}>
      <Select id={id} name={name} defaultValue={value ?? ""}>
        {any && <option value="">{any}</option>}
        {choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
      </Select>
    </Field>
  );
}

/** Filters and order for a list of results. A plain form, so it works before the page's scripts load. */
export function LinesFilter({ view, choices, base }: { view: LineView; choices: { sports: string[]; years: string[] }; base: string }) {
  const oneSport = view.sport !== null || choices.sports.length === 1;
  const sorts = words(SORTS).filter((s) => s.value !== "fastest" || oneSport);
  const plain = (v: string) => ({ value: v, label: v });
  return (
    <form method="get" action={`${base}#all-h`} aria-label="Filter these results" className="grid grid-cols-2 items-end gap-3 rounded-[16px] border border-line bg-card p-4 md:grid-cols-5">
      {choices.sports.length > 1 && <Pick name="sport" label="Sport" value={view.sport} any="Every sport" choices={choices.sports.map(plain)} />}
      {choices.years.length > 1 && <Pick name="year" label="Year" value={view.year} any="Every year" choices={choices.years.map(plain)} />}
      <Pick name="show" label="Show" value={view.show} choices={words(SHOWS)} />
      <Pick name="sort" label="Order" value={view.sort} choices={sorts} />
      <div className="col-span-2 flex flex-wrap items-center gap-3 md:col-span-1">
        <Button type="submit" variant="primary">Update list</Button>
        {isFiltered(view) && <Link href={`${base}#all-h`} className="inline-flex min-h-12 items-center font-semibold underline">Clear filters</Link>}
      </div>
    </form>
  );
}
