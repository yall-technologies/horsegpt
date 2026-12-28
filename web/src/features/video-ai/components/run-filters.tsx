import Link from "next/link";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { longDate } from "@/lib/care-dates";
import { addressOf, hasFilters, NO_FILTERS, type FilterKey, type Filters } from "../domain/run-filter";

export type Choice = { value: string; label: string };
/** A list left out of the choices is not offered on that screen. */
export type FilterChoices = { horses?: Choice[]; arenas?: Choice[]; patterns: Choice[]; tags: string[]; ground: string[] };
type Props = { path: string; filters: Filters; choices: FilterChoices; keep?: Record<string, string>; dates?: boolean };

const plain = (list: string[]): Choice[] => list.map((v) => ({ value: v, label: v }));

function Pick({ name, label, any, value, choices }: { name: string; label: string; any: string; value: string; choices: Choice[] }) {
  return (
    <Field label={label} htmlFor={`rf-${name}`}>
      <Select id={`rf-${name}`} name={name} defaultValue={value}>
        <option value="">{any}</option>
        {choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
      </Select>
    </Field>
  );
}

/** A plain form that writes the filters into the address, so it works without JavaScript. */
export function RunFilters({ path, filters: f, choices, keep = {}, dates = false }: Props) {
  const all: Partial<Record<FilterKey, Choice[]>> = { horse: choices.horses, arena: choices.arenas, pattern: choices.patterns };
  const words = (k: FilterKey) => {
    if (k === "q") return `Search: ${f.q}`;
    if (k === "from") return `From ${longDate(f.from)}`;
    if (k === "to") return `To ${longDate(f.to)}`;
    return all[k]?.find((c) => c.value === f[k])?.label ?? f[k];
  };
  const chips = (["q", "horse", "arena", "pattern", "tag", "ground", "from", "to"] as const).filter((k) => f[k]);
  // The lists start folded so the runs are what a phone shows first.
  const narrowed = chips.some((k) => k !== "q") || f.sort !== "new";
  return (
    <div className="mb-5 grid gap-3">
      <form key={addressOf(path, f, keep)} method="get" action={path} role="search" aria-label="Filter runs" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
        {Object.entries(keep).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
        <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Field label="Search" htmlFor="rf-q"><TextInput id="rf-q" name="q" type="search" defaultValue={f.q} maxLength={80} placeholder="Arena, event, horse or tag" /></Field>
          <Button type="submit" variant="primary">Show runs</Button>
        </div>
        <details open={narrowed}>
          <summary className="min-h-11 cursor-pointer content-center font-semibold">Filters and order</summary>
          <div className="grid items-end gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-4">
            {choices.horses && <Pick name="horse" label="Horse" any="Every horse" value={f.horse} choices={choices.horses} />}
            {choices.arenas && <Pick name="arena" label="Arena" any="Every arena" value={f.arena} choices={choices.arenas} />}
            <Pick name="pattern" label="Pattern" any="Every pattern" value={f.pattern} choices={choices.patterns} />
            <Pick name="tag" label="Run tag" any="Any tag" value={f.tag} choices={plain(choices.tags)} />
            <Pick name="ground" label="Ground" any="Any ground" value={f.ground} choices={plain(choices.ground)} />
            {dates && <Field label="From day" htmlFor="rf-from"><TextInput id="rf-from" name="from" type="date" defaultValue={f.from} /></Field>}
            {dates && <Field label="To day" htmlFor="rf-to"><TextInput id="rf-to" name="to" type="date" defaultValue={f.to} /></Field>}
            <Field label="Order" htmlFor="rf-sort">
              <Select id="rf-sort" name="sort" defaultValue={f.sort}>
                <option value="new">Newest first</option>
                <option value="fast">Fastest first</option>
              </Select>
            </Field>
          </div>
        </details>
      </form>
      {hasFilters(f) && (
        <ul aria-label="Filters in use" className="flex flex-wrap gap-2">
          {chips.map((k) => (
            <li key={k} className="min-w-0 max-w-full">
              <Link href={addressOf(path, { ...f, [k]: "", page: 1 }, keep)} className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-[12px] border border-line bg-soft px-3 text-[15px] text-ink no-underline hover:text-ink">
                <span className="long-text">{words(k)}</span>
                <span className="sr-only">(remove)</span>
                <Icon name="close" size={16} className="shrink-0" />
              </Link>
            </li>
          ))}
          <li><Link href={addressOf(path, NO_FILTERS, keep)} className="inline-flex min-h-11 items-center px-2 text-[15px] underline">Clear all</Link></li>
        </ul>
      )}
    </div>
  );
}
