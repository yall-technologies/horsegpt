import Link from "next/link";
import { Field, Select, TextInput } from "@/components/care/fields";
import type { CareKind } from "@/lib/care-kinds";
import { Button } from "@core/ui/button";
import { isFiltering, type RecordFilter } from "../domain/find-records";

const WORDS_MAX = 80;

/** Search every health record this horse has: any word on it, its kind, and the dates between. */
export function RecordFinder({ basePath, tab, filter, kinds }: { basePath: string; tab: string; filter: RecordFilter; kinds: CareKind[] }) {
  return (
    <form action={basePath} role="search" aria-label="Search this horse's health records" className="mb-4 grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <input type="hidden" name="tab" value={tab} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[200px] flex-1"><Field label="Search all records" htmlFor="find-words"><TextInput id="find-words" name="q" type="search" maxLength={WORDS_MAX} defaultValue={filter.words} placeholder="Vet, medicine, lot number" /></Field></div>
        <Button type="submit" icon="search">Search</Button>
      </div>
      <details open={Boolean(filter.kind || filter.from || filter.to)}>
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Narrow it down</summary>
        <div className="grid gap-3 pt-2 md:grid-cols-3">
          <Field label="Kind" htmlFor="find-kind"><Select id="find-kind" name="kind" defaultValue={filter.kind}><option value="">Every kind</option>{kinds.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}</Select></Field>
          <Field label="From" htmlFor="find-from"><TextInput id="find-from" name="from" type="date" defaultValue={filter.from} /></Field>
          <Field label="To" htmlFor="find-to"><TextInput id="find-to" name="to" type="date" defaultValue={filter.to} /></Field>
        </div>
      </details>
      {isFiltering(filter) && <p><Link href={`${basePath}?tab=${tab}`}>Clear the search</Link></p>}
    </form>
  );
}
