"use client";
import { useState } from "react";
import { DAY_SHORT, ZONES, zoneName, type OpenTime } from "@/lib/booking-core";
import { saveHours } from "../actions/save-hours";
import { BizForm } from "./biz-form";
import { PickField, TextField } from "./fields";

const [NOTE_MAX, FROM, TO] = [200, "08:00", "17:00"];
/** Each day with its own hours. Ticking the first day fills in the usual hours; the next copies the day above. */
export function HoursForm({ page, hours, tz, note }: { page: string; hours: OpenTime[]; tz: string; note: string | null }) {
  const [days, setDays] = useState(() => DAY_SHORT.map((_, d) => hours.find((h) => h.dow === d) ?? null));
  const zones = ZONES.includes(tz) ? ZONES : [tz, ...ZONES];
  const tick = (d: number) => setDays((all) => {
    const like = all.slice(0, d).reverse().find(Boolean) ?? all.find(Boolean);
    return all.map((x, i) => (i !== d ? x : x ? null : { dow: d, start: like?.start ?? FROM, end: like?.end ?? TO }));
  });
  return (
    <BizForm action={saveHours} submit="Save hours" hidden={{ page }}>
      <fieldset className="grid min-w-0 gap-2"><legend className="mb-1 font-semibold">Days you&rsquo;re open</legend>
        {DAY_SHORT.map((name, d) => {
          const t = days[d];
          return (
            <div key={name} className="grid min-h-12 grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2">
              <label className="flex min-h-12 cursor-pointer items-center gap-2 font-semibold"><input type="checkbox" name={`day_${d}`} checked={!!t} onChange={() => tick(d)} className="h-6 w-6 accent-teal" />{name}</label>
              {t ? <><input aria-label={`${name} from`} name={`start_${d}`} type="time" className="input min-w-0 max-sm:px-2" defaultValue={t.start} required /><input aria-label={`${name} until`} name={`end_${d}`} type="time" className="input min-w-0 max-sm:px-2" defaultValue={t.end} required /></> : <span className="col-span-2 text-muted">Closed</span>}
            </div>
          );
        })}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2"><PickField label="Time zone" name="tz" options={zones.map((z) => [z, zoneName(z)] as const)} defaultValue={tz} /><TextField label="Note about hours" optional name="hours_note" maxLength={NOTE_MAX} defaultValue={note ?? ""} placeholder="By appointment only" /></div>
    </BizForm>
  );
}
