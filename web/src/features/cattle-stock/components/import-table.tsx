"use client";
import { Button } from "@core/ui/button";
import { TextInput } from "@/components/care/fields";
import { TEXT } from "../config/limits";
import type { CheckedRow, SheetRecord } from "../domain/sheet";

export type ImportLine = { key: number; record: SheetRecord };
const EDIT = [["tag", "Tag", TEXT.tag], ["kind", "Kind", TEXT.word], ["sex", "Sex", TEXT.word], ["weight", "Weight (lb)", TEXT.tag]] as const;

// What was read, one line per animal, to check and fix before adding.
export function ImportTable({ lines, checked, onEdit, onRemove }: { lines: ImportLine[]; checked: CheckedRow[]; onEdit: (key: number, record: SheetRecord) => void; onRemove: (key: number) => void }) {
  return (
    <div className="overflow-x-auto rounded-[12px] border border-line bg-card">
      <table className="w-full min-w-[640px] border-collapse text-left">
        <caption className="sr-only">Animals that were read</caption>
        <thead><tr>{EDIT.map(([k, label]) => <th key={k} scope="col" className="p-2">{label}</th>)}<th scope="col" className="p-2">Also read</th><th scope="col" className="p-2"><span className="sr-only">Remove</span></th></tr></thead>
        <tbody>
          {lines.map((line, i) => {
            const c = checked[i];
            if (!c) return null;
            const rest = [c.row.name, c.row.color, c.row.breed, c.row.born_on && `born ${c.row.born_on}`, c.row.official_id, c.row.notes].filter(Boolean).join(" · ");
            return (
              <tr key={line.key} className="border-t border-line align-top">
                {EDIT.map(([k, label, max]) => (
                  <td key={k} className="p-2"><TextInput aria-label={`${label}, line ${i + 1}`} value={line.record[k] ?? ""} placeholder={k === "kind" ? "Cattle" : undefined} maxLength={max} autoComplete="off" className="w-full min-w-20" onChange={(e) => onEdit(line.key, { ...line.record, [k]: e.target.value })} /></td>
                ))}
                <td className="min-w-40 p-2 text-[14.5px]">
                  <span className="block text-muted long-text">{rest}</span>
                  {c.problems.map((p) => <span key={p} className="block font-semibold text-gold-ink">{p}</span>)}
                </td>
                <td className="p-2"><Button size="sm" variant="ghost" onClick={() => onRemove(line.key)} aria-label={`Remove line ${i + 1}`}>Remove</Button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
