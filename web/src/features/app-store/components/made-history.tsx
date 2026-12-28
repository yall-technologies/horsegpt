"use client";
import { Button } from "@core/ui/button";
import type { Block, Entry } from "../domain/blocks";
import { csvColumns } from "../domain/made-csv";
import { answerText } from "../domain/made-entry";
import { SureButton } from "./sure-button";

/** What this member saved here, newest first. Only they can see it. */
export function MadeHistory({ blocks, entries, busy, onChange, onDelete }: {
  blocks: readonly Block[]; entries: readonly Entry[]; busy: boolean; onChange: (e: Entry) => void; onDelete: (e: Entry) => void;
}) {
  const columns = csvColumns(blocks, entries);
  return (
    <section aria-label="Saved entries" className="grid gap-3">
      <h2>Saved entries</h2>
      {entries.length === 0 ? <p className="text-muted">Nothing saved yet. Fill in the boxes and press Save.</p> : (
        <ul className="grid gap-3">
          {entries.map((e) => (
            <li key={e.id} data-entry className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
              <dl className="grid gap-1.5">
                {columns.filter((c) => e.data[c.key] !== undefined).map((c) => (
                  <div key={c.key} className="long-text"><dt className="text-[14px] text-muted">{c.label}</dt><dd className="whitespace-pre-wrap">{answerText(e.data[c.key]!)}</dd></div>
                ))}
              </dl>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={busy} onClick={() => onChange(e)}>Change</Button>
                <SureButton label="Delete" sure="Tap again to delete" busy={busy} onSure={() => onDelete(e)} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
