"use client";
import { ActButton } from "@features/money";
import { paperDropAction } from "../actions/paper-drop-action";
import { paperTickAction } from "../actions/paper-tick-action";
import type { PaperItem } from "../domain/application";

/** The papers one application needs, ticked off one by one. */
export function PaperList({ papers }: { papers: PaperItem[] }) {
  if (!papers.length) return <p>No papers on the list yet.</p>;
  return (
    <ul className="grid">
      {papers.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line py-3 first:border-t-0">
          <div className="min-w-0"><p className="long-text font-semibold">{p.label}</p><p className="text-muted">{p.done ? "Ready" : "Still needed"}</p>{p.part && <p className="text-muted">HorseGPT can put this in your packet from your records.</p>}</div>
          <div className="flex flex-wrap gap-2">
            <ActButton key={String(p.done)} action={paperTickAction} fields={{ id: p.id, done: p.done ? "" : "1" }} label={p.done ? "Not ready yet" : "Mark ready"} about={p.label} variant={p.done ? "ghost" : "secondary"} />
            <ActButton action={paperDropAction} fields={{ id: p.id }} label="Take off" sure="Tap again to take it off" about={p.label} variant="ghost" />
          </div>
        </li>
      ))}
    </ul>
  );
}
