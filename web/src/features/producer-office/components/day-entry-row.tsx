"use client";
import { ENTRY_STATUS, entryCode, money } from "@/lib/producer-core";
import type { Entry } from "@/lib/data/producer";
import { Badge } from "@core/ui/badge";
import { Field, Select, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { updateEntryAction } from "@/app/(app)/producer/office-actions-run";
import { scratchEntryAction } from "../actions/day-scratch";
import { summaryClass } from "./section";

export function DayEntryRow({ e, eventId, canRun, canStaff, why, reasons }: { e: Entry; eventId: string; canRun: boolean; canStaff: boolean; why?: string; reasons: string[] }) {
  const out = e.status === "scratched" || e.status === "cancelled";
  return (
    <li className="grid gap-2 rounded-[14px] border border-line bg-card p-3 md:grid-cols-[1fr_auto] md:items-center">
      <div className="min-w-0">
        <p className="font-semibold long-text">{e.draw_position ? <span className="num">#{e.draw_position} · </span> : null}{e.rider_name ?? "Rider"} on {e.horse_name ?? "horse"}</p>
        <p className="flex flex-wrap items-center gap-2 text-[15px] text-muted">
          <span>Code <span className="num font-semibold text-ink">{entryCode(e.id)}</span></span>
          {e.back_number && <span>Back <span className="num font-semibold text-ink">{e.back_number}</span></span>}
          <span>{money(e.fee_cents)}</span>
          {e.rider_age != null && <span>Rider&apos;s age <span className="num font-semibold text-ink">{e.rider_age}</span></span>}
          {e.horse_reg_number && <span className="long-text">Registration number <span className="num font-semibold text-ink">{e.horse_reg_number}</span></span>}
          <Badge tone={e.status === "checked_in" ? "ok" : e.status === "scratched" ? "danger" : "neutral"}>{ENTRY_STATUS[e.status] ?? e.status}</Badge>
          {e.status === "scratched" && why && <span className="long-text">{why}</span>}
        </p>
      </div>
      {canRun && (
        <OfficeForm action={updateEntryAction} hidden={{ event: eventId, entry: e.id }} submit={<>Save<span className="sr-only"> entry for {e.horse_name}</span></>} variant="secondary" size="sm" reset={false} inline label={`Entry ${entryCode(e.id)}`}>
          {/* keyed by the saved value, so a scratch or a new back number shows in the boxes and is not undone by the next save */}
          <Field label="Back no." htmlFor={`b-${e.id}`} className="w-24"><TextInput key={e.back_number ?? ""} id={`b-${e.id}`} name="back" defaultValue={e.back_number ?? ""} maxLength={10} inputMode="numeric" /></Field>
          <Field label="Status" htmlFor={`s-${e.id}`} className="w-40">
            <Select key={e.status} id={`s-${e.id}`} name="status" defaultValue={e.status}>
              {["pending", "entered", "paid", "checked_in", "scratched"].map((s) => <option key={s} value={s}>{ENTRY_STATUS[s]}</option>)}
            </Select>
          </Field>
        </OfficeForm>
      )}
      {canStaff && !out && (
        <details className="md:col-span-2">
          <summary className={summaryClass}>Scratch<span className="sr-only"> {e.rider_name} on {e.horse_name}</span></summary>
          <OfficeForm action={scratchEntryAction} hidden={{ event: eventId, entry: e.id }} submit={<>Scratch entry<span className="sr-only"> for {e.horse_name}</span></>} variant="danger" size="sm" reset={false} label={`Scratch entry ${entryCode(e.id)}`}>
            {reasons.length > 0 && (
              <fieldset className="flex flex-wrap gap-2">
                <legend className="mb-1 font-semibold">Why</legend>
                {reasons.map((r) => (
                  <label key={r} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[12px] border-[1.5px] border-line bg-card px-3 has-checked:border-teal has-checked:bg-teal-soft">
                    <input type="radio" name="reason" value={r} className="h-5 w-5" />{r}
                  </label>
                ))}
              </fieldset>
            )}
            <Field label="Or type the reason" htmlFor={`sr-${e.id}`}><TextInput id={`sr-${e.id}`} name="typed" maxLength={120} /></Field>
          </OfficeForm>
        </details>
      )}
    </li>
  );
}
