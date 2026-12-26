"use client";
import { useActionState, useId, type ReactNode } from "react";
import { saveNomination, type NominateState } from "@/app/(app)/incentives/check/actions";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { PAID_LABEL } from "../domain/incentive-dates";

export type HorseProgram = { id: string; name: string; year: number | null; paid: string };
export type ProgramListProps = { animalId: string; horse: string; rows: HorseProgram[]; canAdd: boolean; suggestions: string[] };

/** The programs a horse is in, its next deadline under each, and the one-step form to add one. */
export function IncentiveProgramList({ animalId, horse, rows, canAdd, suggestions, next, children }: ProgramListProps & { next?: Record<string, string>; children?: ReactNode }) {
  const [s, action, pending] = useActionState<NominateState, FormData>(saveNomination, {});
  const id = useId();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {rows.length === 0 ? (
        <p className="text-muted">No incentive programs saved for {horse} yet.</p>
      ) : (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.id} className="grid min-h-14 gap-1 rounded-[14px] border border-line bg-card px-3.5 py-2">
              <span className="flex flex-wrap items-center justify-between gap-x-3">
                <span className="font-semibold long-text">{r.name}{r.year ? ` ${r.year}` : ""}</span>
                <span className="text-[15px] text-muted">{PAID_LABEL[r.paid] ?? r.paid}</span>
              </span>
              {next?.[r.id] && <span className="text-[15px] long-text">{next[r.id]}</span>}
            </li>
          ))}
        </ul>
      )}
      {children}
      {canAdd && (
        <details className="rounded-[12px] border border-line bg-side">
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
