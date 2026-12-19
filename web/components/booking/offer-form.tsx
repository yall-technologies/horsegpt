"use client";
import { useActionState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveOffer, type BookState } from "@/app/(app)/book/actions";
import { Button, Card, Icon } from "@core/ui";
import { DAY_SHORT } from "@/lib/booking-core";

const ZONES = ["America/Denver", "America/Chicago", "America/New_York", "America/Los_Angeles", "America/Phoenix", "America/Anchorage", "Pacific/Honolulu", "America/Edmonton", "America/Toronto"];

// New bookable thing (no initial) or edit one of mine (initial = offerToFields(offer)):
// what, how long, price, which days and hours you're open.
export function OfferForm({ initial, onDone }: { initial?: { fields: Record<string, string>; sameHours: boolean }; onDone?: () => void } = {}) {
  const [s, run, pending] = useActionState<BookState, FormData>(saveOffer, {});
  const router = useRouter();
  const [, startRefresh] = useTransition();
  // Saved: show it at once, then bring the list up to date without holding the button.
  useEffect(() => { if (s.done) startRefresh(() => router.refresh()); }, [s, router]);
  const editing = !!initial;
  const v = s.fields ?? (s.done && editing ? initial.fields : s.done ? {} : initial?.fields ?? {});
  const perDay = editing && !initial.sameHours;
  const idp = editing ? `e-${initial.fields.id}-` : "o-";
  return (
    <form action={run} className={editing ? "grid gap-4" : "grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5"} key={s.done ? "saved" : s.error ?? "fresh"}>
      {editing ? <input type="hidden" name="id" value={initial.fields.id} /> : <h2 className="text-[19px]">Open something to book</h2>}
      {editing && <input type="hidden" name="active" value={initial.fields.active === "off" ? "off" : "on"} />}
      {s.done && <Card tone="cream" role="status"><p className="flex items-center gap-2"><Icon name="check" className="text-teal" />{editing ? "Changes saved. Bookings already made keep their times." : "Saved. Riders can book it now from Book."}</p></Card>}
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <fieldset className="grid gap-2"><legend className="mb-1 font-semibold">What is it?</legend>
        <div className="flex flex-wrap gap-2">
          {(["lesson", "stall", "service"] as const).map((k) => (
            <label key={k} className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[14px] border-[1.5px] border-line px-4 font-semibold has-[:checked]:border-teal has-[:checked]:bg-teal has-[:checked]:text-white">
              <input type="radio" name="kind" value={k} defaultChecked={(v.kind || "lesson") === k} className="sr-only" />
              {k === "lesson" ? "Lesson" : k === "stall" ? "Stall" : "Service"}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field"><label htmlFor={`${idp}title`}>Name</label>
        <input id={`${idp}title`} name="title" className="input" required maxLength={120} defaultValue={v.title} placeholder="Private barrel lesson, Overnight stall, Trim and reset" /></div>
      <div className="field"><label htmlFor={`${idp}place`}>Where <span className="font-normal text-muted">(optional)</span></label>
        <input id={`${idp}place`} name="place" className="input" maxLength={200} defaultValue={v.place} placeholder="Barn name and town" /></div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="field"><label htmlFor={`${idp}min`}>Each booking</label>
          <select id={`${idp}min`} name="minutes" className="input" defaultValue={v.minutes || "60"}>
            {[[30, "30 min"], [45, "45 min"], [60, "1 hour"], [90, "1.5 hours"], [120, "2 hours"], [240, "Half day"], [1440, "Overnight / 1 day"]].map(([m, l]) => <option key={m} value={m}>{l}</option>)}
          </select></div>
        <div className="field"><label htmlFor={`${idp}cap`}>Per time</label>
          <input id={`${idp}cap`} name="capacity" type="number" min={1} max={200} className="input" defaultValue={v.capacity || "1"} inputMode="numeric" /></div>
        <div className="field"><label htmlFor={`${idp}price`}>Price ($) <span className="font-normal text-muted">(optional)</span></label>
          <input id={`${idp}price`} name="price" className="input" defaultValue={v.price} inputMode="decimal" placeholder="60" /></div>
      </div>
      <fieldset className="grid gap-2"><legend className="mb-1 font-semibold">Days you&rsquo;re open</legend>
        <div className="flex flex-wrap gap-2">
          {DAY_SHORT.map((d, i) => (
            <label key={d} className="inline-flex min-h-12 min-w-14 cursor-pointer items-center justify-center rounded-[14px] border-[1.5px] border-line px-3 font-semibold has-[:checked]:border-teal has-[:checked]:bg-teal has-[:checked]:text-white">
              <input type="checkbox" name={`day_${i}`} defaultChecked={v[`day_${i}`] === "on"} className="sr-only" />{d}
            </label>
          ))}
        </div>
      </fieldset>
      {perDay && (
        <div className="grid gap-2">
          <p className="text-[14.5px] text-muted">Hours for each open day. A day you just ticked uses the first day&rsquo;s hours.</p>
          {DAY_SHORT.map((d, i) => initial.fields[`day_${i}`] === "on" && (
            <div key={d} className="grid grid-cols-[3.5rem_1fr_1fr] items-center gap-2">
              <span className="font-semibold">{d}</span>
              <input aria-label={`${d} from`} name={`start_${i}`} type="time" className="input" defaultValue={v[`start_${i}`]} required />
              <input aria-label={`${d} until`} name={`end_${i}`} type="time" className="input" defaultValue={v[`end_${i}`]} required />
            </div>
          ))}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="field"><label htmlFor={`${idp}start`}>{perDay ? "Other days from" : "From"}</label><input id={`${idp}start`} name="start" type="time" className="input" defaultValue={v.start || "08:00"} required /></div>
        <div className="field"><label htmlFor={`${idp}end`}>{perDay ? "Other days until" : "Until"}</label><input id={`${idp}end`} name="end" type="time" className="input" defaultValue={v.end || "17:00"} required /></div>
        <div className="field"><label htmlFor={`${idp}tz`}>Time zone</label>
          <select id={`${idp}tz`} name="tz" className="input" defaultValue={v.tz || "America/Denver"}>{ZONES.map((z) => <option key={z} value={z}>{(z.split("/")[1] ?? "").replace("_", " ")}</option>)}</select></div>
      </div>
      <div className="field"><label htmlFor={`${idp}details`}>Details for riders <span className="font-normal text-muted">(optional)</span></label>
        <textarea id={`${idp}details`} name="details" className="input" rows={2} maxLength={2000} defaultValue={v.details} placeholder="What to bring, levels you teach, how you take payment" /></div>
      {!editing && <p className="text-[14.5px] text-muted">Riders pay you directly. You get an alert for each request and confirm with one tap.</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving…" : editing ? "Save changes" : "Open for booking"}</Button>
        {s.done && !pending && <p role="status" className="inline-flex min-h-12 items-center gap-1.5 font-semibold text-teal"><Icon name="check" size={18} />Saved</p>}
        {editing && onDone && <button type="button" onClick={onDone} className="inline-flex min-h-12 items-center rounded-[12px] border border-line px-4 font-semibold">Done</button>}
      </div>
    </form>
  );
}
