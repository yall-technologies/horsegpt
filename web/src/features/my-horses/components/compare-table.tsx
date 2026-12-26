import Link from "next/link";
import { titleCase } from "@/components/horses/horse-card";
import { fmtDay } from "@/lib/care-dates";
import { formatHeight, type HeightUnit } from "@/lib/units";
import { SEXES, wordFor } from "../domain/horse-words";
import type { Compared } from "../services/load-compared";

const DOLLAR = 100;
const money = (cents: number) => (cents ? (cents / DOLLAR).toLocaleString("en-US", { style: "currency", currency: "USD" }) : null);

/** Horses side by side, one line for each fact. A blank says so. */
export function CompareTable({ horses, unit }: { horses: Compared[]; unit: HeightUnit }) {
  const lines: [string, (h: Compared) => string | number | null][] = [
    ["Sex", (h) => (h.sex ? wordFor(SEXES, h.sex.toLowerCase()) ?? h.sex : null)], ["Breed", (h) => h.breed && titleCase(h.breed)], ["Color", (h) => h.color && titleCase(h.color)], ["Foaled", (h) => h.foaled && fmtDay(h.foaled)],
    ["Height", (h) => (h.inches ? formatHeight(h.inches, unit) : null)], ["Sire", (h) => h.sire], ["Dam", (h) => h.dam], ["Dam’s sire", (h) => h.damSire],
    ["Runs saved", (h) => h.runs || null], ["Wins", (h) => (h.runs ? h.wins : null)], ["Top 3", (h) => (h.runs ? h.placed : null)], ["Prize money saved", (h) => money(h.cents)],
    ["Best year", (h) => (h.best ? `${h.best.year}, ${money(h.best.cents)}` : null)],
  ];
  return (
    <div className="overflow-x-auto rounded-[16px] border border-line bg-card" role="group" aria-label="Horses side by side" tabIndex={0} data-testid="compare">
      <table className="w-full text-left">
        <thead><tr className="border-b border-line"><th scope="col" className="px-3 py-3"><span className="sr-only">Fact</span></th>
          {horses.map((h) => <th key={h.ref} scope="col" className="min-w-[130px] px-3 py-3"><Link href={`/horses/${encodeURIComponent(h.ref)}?name=${encodeURIComponent(h.name)}`} className="underline long-text">{h.callName || h.name}</Link></th>)}</tr></thead>
        <tbody>
          {lines.map(([label, read]) => (
            <tr key={label} className="border-b border-line last:border-0"><th scope="row" className="px-3 py-3 font-semibold">{label}</th>
              {horses.map((h) => <td key={h.ref} className="px-3 py-3 tabular-nums long-text">{read(h) ?? <span className="text-muted">Not on file</span>}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
