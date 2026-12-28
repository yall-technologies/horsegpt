import Link from "next/link";
import { Button } from "@core/ui/button";
import { Field, Select, TextInput } from "@/components/care/fields";
import { TEXT } from "../config/limits";
import type { BoardQuery } from "./board-rows";

const SHOWING = { "1": "Showing only animals ready today.", rest: "Showing only animals that need a rest.", hold: "Showing only animals on a medicine hold." } as const;
type Props = { query: BoardQuery; herds: { id: string; name: string }[]; kinds: string[]; statuses: string[] };

/** Search and filters as a plain form, so it works without scripts. */
export function BoardFilters({ query, herds, kinds, statuses }: Props) {
  const filtered = query.q || query.herd || query.kind || query.status || query.ready;
  const pick = (name: "herd" | "kind" | "status", label: string, all: string, rows: { value: string; label: string }[]) => (
    <Field label={label} htmlFor={`stock-${name}`}>
      <Select id={`stock-${name}`} name={name} defaultValue={query[name]}><option value="">{all}</option>{rows.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</Select>
    </Field>
  );
  const words = (list: string[]) => list.map((w) => ({ value: w, label: w }));
  return (
    <div className="mb-4 grid gap-2">
      <form key={`${query.q}|${query.herd}|${query.kind}|${query.status}`} method="get" action="/stock" role="search" className="grid grid-cols-2 items-end gap-3 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]">
        <Field label="Find an animal" htmlFor="stock-q" className="col-span-2 lg:col-span-1"><TextInput id="stock-q" name="q" type="search" defaultValue={query.q} maxLength={TEXT.line} autoComplete="off" placeholder="Tag, name or color" /></Field>
        {herds.length > 0 && pick("herd", "Herd", "All herds", herds.map((h) => ({ value: h.id, label: h.name })))}
        {pick("kind", "Kind", "All kinds", words(kinds))}
        {pick("status", "Status", "Any status", words(statuses))}
        {query.ready && <input type="hidden" name="ready" value={query.ready} />}
        {query.all && <input type="hidden" name="show" value="all" />}
        <Button type="submit">Search</Button>
      </form>
      {filtered && (
        <p className="flex flex-wrap items-center gap-x-3">
          {query.ready && <span>{SHOWING[query.ready]}</span>}
          <Link href="/stock" className="inline-flex min-h-11 items-center underline">Show all animals</Link>
        </p>
      )}
    </div>
  );
}
