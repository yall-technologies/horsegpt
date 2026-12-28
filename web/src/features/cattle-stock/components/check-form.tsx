"use client";
import { useId, useState } from "react";
import { Button } from "@core/ui/button";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { logCheckAction } from "../actions/log-check";
import { TEXT } from "../config/limits";
import { StockForm } from "./stock-form";

type Row = { id: string; tag: string; line: string };
const flip = (set: ReadonlySet<string>, id: string, on: boolean) => { const next = new Set(set); if (on) next.add(id); else next.delete(id); return next; };

/** A head check: tick who was seen, and write what is wrong with any that have a problem. Anyone not ticked is missing. */
export function CheckForm({ herd, today, rows, offline }: { herd: string; today: string; rows: Row[]; offline: boolean }) {
  const id = useId();
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set()), [bad, setBad] = useState<ReadonlySet<string>>(new Set());
  const counted = rows.filter((r) => seen.has(r.id) || bad.has(r.id)).length;
  return (
    <StockForm action={logCheckAction} submit="Save check" icon="check" variant="secondary" keepAs={offline ? "check" : undefined} onDone={() => { setSeen(new Set()); setBad(new Set()); }}
      hidden={{ herd, seen: [...seen].join(","), problem: [...bad].join(",") }}>
      <Field label="Day" htmlFor={`${id}-day`}><TextInput id={`${id}-day`} name="day" type="date" required defaultValue={today} max={today} /></Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" onClick={() => setSeen(new Set(rows.map((r) => r.id)))}>Everyone seen</Button>
        <p className="num" role="status">{counted} of {rows.length} seen</p>
      </div>
      <ul className="grid gap-2">
        {rows.map((r) => (
          <li key={r.id} className="grid gap-2 rounded-[12px] border border-line bg-card px-3 py-2">
            <div className="flex flex-wrap items-center gap-x-4">
              <span className="min-w-0 flex-1 basis-32"><span className="font-semibold">Tag {r.tag}</span>{r.line && <span className="block text-[14.5px] text-muted long-text">{r.line}</span>}</span>
              <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={seen.has(r.id)} onChange={(e) => setSeen(flip(seen, r.id, e.target.checked))} className="h-6 w-6 accent-teal" />Seen<span className="sr-only"> tag {r.tag}</span></label>
              <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={bad.has(r.id)} onChange={(e) => setBad(flip(bad, r.id, e.target.checked))} className="h-6 w-6 accent-teal" />Problem<span className="sr-only"> with tag {r.tag}</span></label>
            </div>
            {bad.has(r.id) && <Field label={`What is wrong with tag ${r.tag}`} htmlFor={`${id}-${r.id}`}><TextInput id={`${id}-${r.id}`} name={`note-${r.id}`} maxLength={TEXT.body} autoComplete="off" /></Field>}
          </li>
        ))}
      </ul>
      <Field label="Notes (optional)" htmlFor={`${id}-notes`}><TextArea id={`${id}-notes`} name="notes" maxLength={TEXT.body} /></Field>
    </StockForm>
  );
}
