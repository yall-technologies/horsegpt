"use client";
import { useActionState, useId } from "react";
import { saveNomination, type NominateState } from "@/app/(app)/incentives/check/actions";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";

// 1.32: "Bear is in Royal Crown, so show Royal Crown inside Bear." The horse page lists the incentive programs this
// horse is nominated to, and the owner adds one here in one step (type the program; suggestions only, any name works).
export type HorseProgram = { id: string; name: string; year: number | null; paid: string };
const PAID_LABEL: Record<string, string> = { paid: "Paid", unpaid: "Not paid yet", partial: "Part paid", not_needed: "No fee" };

export function HorsePrograms({ animalId, horse, rows, canAdd, suggestions }: { animalId: string; horse: string; rows: HorseProgram[]; canAdd: boolean; suggestions: string[] }) {
  const [s, action, pending] = useActionState<NominateState, FormData>(saveNomination, {});
  const id = useId();
  return (
    <div className="grid gap-3">
      {rows.length === 0 ? (
        <p className="text-muted">No incentive programs saved for {horse} yet.</p>
      ) : (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.id} className="flex min-h-14 items-center justify-between gap-3 rounded-[14px] border border-line bg-card px-3.5 py-2">
              <span className="font-semibold long-text">{r.name}{r.year ? ` ${r.year}` : ""}</span>
              <span className="text-[15px] text-muted">{PAID_LABEL[r.paid] ?? r.paid}</span>
            </li>
          ))}
        </ul>
      )}
      {canAdd && (
        <details className="rounded-[12px] border border-line bg-side" open={rows.length === 0 ? undefined : false}>
          <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-3.5 font-semibold text-teal-dark"><Icon name="plus" size={18} />Add a program {horse} is in</summary>
          <form action={action} className="grid gap-3 px-3.5 pb-3.5 pt-1">
            <input type="hidden" name="animal_id" value={animalId} />
            {s.error && <p role="alert" className="error-box">{s.error}</p>}
            {s.ok && <p role="status" className="text-ok">{s.message}</p>}
            <div className="field">
              <label htmlFor={`${id}-p`}>Program</label>
              <input id={`${id}-p`} name="program_name" list={`${id}-list`} required minLength={2} maxLength={120} autoComplete="off"
                placeholder="For example: Royal Crown" className="input min-h-14 md:min-h-12" />
              <datalist id={`${id}-list`}>{suggestions.map((x) => <option key={x} value={x} />)}</datalist>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="field">
                <label htmlFor={`${id}-y`}>Year</label>
                <input id={`${id}-y`} name="year" inputMode="numeric" pattern="[0-9]{4}" required defaultValue={new Date().getFullYear()} className="input min-h-14 md:min-h-12" />
              </div>
              <div className="field">
                <label htmlFor={`${id}-pd`}>Paid?</label>
                <select id={`${id}-pd`} name="paid_status" defaultValue="paid" className="input min-h-14 md:min-h-12">
                  {Object.entries(PAID_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
            </div>
            <p className="text-[14px] text-muted">This is your record on {horse}. It doesn&rsquo;t enter or pay anything with the program.</p>
            <Button type="submit" variant="primary" disabled={pending} className="w-full sm:w-auto">{pending ? "Saving…" : "Save program"}</Button>
          </form>
        </details>
      )}
    </div>
  );
}
