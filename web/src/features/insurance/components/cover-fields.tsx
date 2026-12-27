"use client";
import { useId, useState } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { MoreBox } from "@core/ui/more-box";
import { boxAmount } from "@features/money";
import { BOXES } from "../config/cover-limits";
import type { Choice, CoverLine } from "../domain/policy";

function CoverRow({ cover, line }: { cover: Choice; line: CoverLine | undefined }) {
  const id = useId();
  const [on, setOn] = useState(Boolean(line));
  return (
    <div className="grid gap-2 border-t border-line py-2 first:border-t-0">
      <label className="flex min-h-12 items-center gap-3 font-semibold"><input type="checkbox" name="cover" value={cover.key} checked={on} onChange={(e) => setOn(e.target.checked)} className="h-6 w-6 shrink-0" /><span>{cover.name}</span></label>
      {on && (
        <div role="group" aria-label={cover.name} className="grid gap-3 sm:grid-cols-2">
          <Field label="Limit ($)" htmlFor={`${id}-limit`}><TextInput id={`${id}-limit`} name={`cover_limit_${cover.key}`} inputMode="decimal" autoComplete="off" defaultValue={boxAmount(line?.limitCents)} /></Field>
          <Field label="Note" htmlFor={`${id}-note`}><TextInput id={`${id}-note`} name={`cover_note_${cover.key}`} maxLength={BOXES.coverNote} autoComplete="off" defaultValue={line?.note ?? ""} /></Field>
        </div>
      )}
    </div>
  );
}

/** Extra cover, each with its own limit. */
export function CoverFields({ covers, has }: { covers: Choice[]; has: CoverLine[] }) {
  if (!covers.length) return null;
  return <MoreBox title="Extra cover" count={has.length} keep>{covers.map((c) => <CoverRow key={c.key} cover={c} line={has.find((h) => h.key === c.key)} />)}</MoreBox>;
}
