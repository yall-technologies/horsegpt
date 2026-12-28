import { Field, Select, TextInput } from "@/components/care/fields";
import { Disclosure } from "@/components/breeding/bits";
import { METHODS } from "@/lib/incentives";
import { buttonClass } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { CENTS } from "../config/limits";
import { SORTS, US_STATES, directoryYears, type DirectoryQuery } from "../domain/directory-query";

export function PublicDirectoryFilters({ f, programs }: { f: DirectoryQuery; programs: { program_slug: string; program: string }[] }) {
  const more = Boolean(f.method || f.state || f.breed || f.maxFeeCents || f.open);
  return (
    <form method="get" role="search" aria-label="Find a stallion" className="grid grid-cols-2 gap-3 rounded-[16px] border border-line bg-side p-3.5 lg:grid-cols-[2fr_2fr_1fr_1fr]">
      {f.mare && <input type="hidden" name="mare" value={f.mare} />}
      <Field label="Stallion name" htmlFor="st-q" className="col-span-2 min-w-0 lg:col-span-1"><TextInput id="st-q" name="q" defaultValue={f.q} autoComplete="off" placeholder="Registered name" /></Field>
      <Field label="Incentive program" htmlFor="st-p" className="col-span-2 min-w-0 lg:col-span-1">
        <Select id="st-p" name="program" defaultValue={f.program}>
          <option value="">Any program</option>
          {programs.map((p) => <option key={p.program_slug} value={p.program}>{p.program}</option>)}
        </Select>
      </Field>
      <Field label="Year" htmlFor="st-y" className="min-w-0">
        <Select id="st-y" name="year" defaultValue={f.year ? String(f.year) : ""}>
          <option value="">Any year</option>
          {directoryYears().map((y) => <option key={y} value={y}>{y}</option>)}
        </Select>
      </Field>
      <Field label="Sort by" htmlFor="st-o" className="min-w-0">
        <Select id="st-o" name="sort" defaultValue={f.sort}>
          {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
      </Field>
      <div className="col-span-full min-w-0">
        <Disclosure summary="More filters" id="st-more" open={more}>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Breeding method" htmlFor="st-m">
              <Select id="st-m" name="method" defaultValue={f.method}>
                <option value="">Any method</option>
                {Object.entries(METHODS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </Field>
            <Field label="State" htmlFor="st-s">
              <Select id="st-s" name="state" defaultValue={f.state}>
                <option value="">Any state</option>
                {US_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </Select>
            </Field>
            <Field label="Breed" htmlFor="st-b"><TextInput id="st-b" name="breed" defaultValue={f.breed} autoComplete="off" placeholder="Whole breed name" /></Field>
            <Field label="Highest fee (dollars)" htmlFor="st-f" hint="Leaves out stallions with no fee listed."><TextInput id="st-f" aria-describedby="st-f-hint" name="fee" inputMode="numeric" defaultValue={f.maxFeeCents ? String(f.maxFeeCents / CENTS) : ""} autoComplete="off" /></Field>
            <label htmlFor="st-open" className="flex min-h-12 items-center gap-3 font-semibold"><input id="st-open" type="checkbox" name="open" value="1" defaultChecked={f.open} className="h-6 w-6" />Taking bookings</label>
          </div>
        </Disclosure>
      </div>
      <button type="submit" className={buttonClass("primary", "md", "col-span-full w-full lg:w-auto lg:justify-self-start")}><Icon name="search" size={20} />Find</button>
    </form>
  );
}
