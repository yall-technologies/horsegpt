import type { Metadata } from "next";
import Link from "next/link";
import { getHorse, getHorsePedigree, getHorseResults } from "@/lib/data/horses";
import { EmptyState, PageHeader } from "@core/ui";
import { pickerRows } from "../services/picker-rows";
import { HorsePicker } from "./horse-picker";

export const compareMetadata: Metadata = { title: "Compare horses" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SIDES = 2;
const PED = [["S", "Sire"], ["D", "Dam"], ["SS", "Sire's sire"], ["SD", "Sire's dam"], ["DS", "Dam's sire"], ["DD", "Dam's dam"]] as const;

async function column(id: string) {
  const { horse } = await getHorse(`a-${id}`);
  if (!horse) return { id, gone: true as const };
  const [ped, res] = await Promise.all([getHorsePedigree(horse), getHorseResults(`a-${id}`)]);
  const placed = res.rows.filter((r) => r.placing && /^\d+$/.test(r.placing)).map((r) => Number(r.placing));
  return { id, gone: false as const, horse, ped, results: res.state === "error" ? null : { runs: res.rows.length, wins: placed.filter((p) => p === 1).length, best: placed.length ? Math.min(...placed) : null } };
}

// S20 /horses/compare: two horses side by side (identity, three generations of pedigree, results), picked with S02.
export async function ComparePage({ searchParams }: { searchParams: Promise<{ h?: string | string[] }> }) {
  const q = await searchParams;
  const ids = (Array.isArray(q.h) ? q.h : q.h ? [q.h] : []).filter((x) => UUID.test(x)).slice(0, SIDES);
  const [rows, cols] = await Promise.all([pickerRows(), Promise.all(ids.map(column))]);
  const line = (label: string, vals: (string | null | undefined)[]) => (
    <tr key={label} className="border-t border-line"><th scope="row" className="p-3 text-left font-semibold">{label}</th>{vals.map((v, i) => <td key={i} className="p-3">{v || "Not on file"}</td>)}</tr>
  );
  return (
    <div className="mx-auto grid max-w-[952px] gap-4">
      <PageHeader title="Compare horses" sub="Two horses side by side: who they are, their family, and their results." />
      <form method="get" className="flex flex-wrap items-end gap-3">
        <HorsePicker rows={rows} name="h" label="Pick horses" multiple most={SIDES} initial={ids} />
        <button type="submit" className="btn btn-primary min-h-12">Compare</button>
      </form>
      {cols.length < SIDES ? <EmptyState icon="horse" title="Pick two horses to compare." body="Use Pick horses, then Compare." /> : (
        <div className="overflow-x-auto rounded-[12px] border border-line bg-card">
          <table className="w-full text-[15px]">
            <caption className="sr-only">Two horses side by side</caption>
            <thead><tr><td className="p-3" />{cols.map((c) => <th key={c.id} scope="col" className="p-3 text-left text-[17px]">{c.gone ? "Not shared with you" : <Link href={`/horses/a-${c.id}`}>{c.horse.callName || c.horse.name}</Link>}</th>)}</tr></thead>
            <tbody>
              {cols.some((c) => c.gone) && <tr><td colSpan={SIDES + 1} className="p-3"><p role="status" className="notice">A horse here is no longer shared with you, so its column is empty.</p></td></tr>}
              {line("Registered name", cols.map((c) => (c.gone ? null : c.horse.name)))}
              {line("Breed", cols.map((c) => (c.gone ? null : c.horse.breed)))}
              {line("Sex", cols.map((c) => (c.gone ? null : c.horse.sex)))}
              {line("Color", cols.map((c) => (c.gone ? null : c.horse.color)))}
              {line("Foaled", cols.map((c) => (c.gone ? null : c.horse.foaled)))}
              {PED.map(([p, label]) => line(label, cols.map((c) => (c.gone ? null : c.ped.byPath.get(p)?.ancestor_name))))}
              {line("Results", cols.map((c) => (c.gone ? null : c.results === null ? "Results can't load right now" : c.results.runs === 0 ? "No results yet"
                : `${c.results.runs} runs · ${c.results.wins} wins${c.results.best ? ` · best ${c.results.best}` : ""}`)))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
