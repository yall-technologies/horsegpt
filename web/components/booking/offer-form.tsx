"use client";
import { useActionState } from "react";
import { saveOffer, type BookState } from "@/app/(app)/book/actions";
import { Button, Card, Icon } from "@/components/ui";
import { DAY_SHORT } from "@/lib/booking-core";

const ZONES = ["America/Denver", "America/Chicago", "America/New_York", "America/Los_Angeles", "America/Phoenix", "America/Anchorage", "Pacific/Honolulu", "America/Edmonton", "America/Toronto"];

// New bookable thing: what, how long, price, which days and hours you're open.
export function OfferForm() {
  const [s, run, pending] = useActionState<BookState, FormData>(saveOffer, {});
  const v = s.fields ?? {};
  return (
    <form action={run} className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5" key={s.done ? "saved" : s.error ?? "fresh"}>
      <h2 className="text-[19px]">Open something to book</h2>
      {s.done && <Card tone="cream" role="status"><p className="flex items-center gap-2"><Icon name="check" className="text-teal" />Saved. Riders can book it now from Book.</p></Card>}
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
      <div className="field"><label htmlFor="o-title">Name</label>
        <input id="o-title" name="title" className="input" required maxLength={120} defaultValue={v.title} placeholder="Private barrel lesson, Overnight stall, Trim and reset" /></div>
      <div className="field"><label htmlFor="o-place">Where <span className="font-normal text-muted">(optional)</span></label>
        <input id="o-place" name="place" className="input" maxLength={200} defaultValue={v.place} placeholder="Barn name and town" /></div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="field"><label htmlFor="o-min">Each booking</label>
          <select id="o-min" name="minutes" className="input" defaultValue={v.minutes || "60"}>
            {[[30, "30 min"], [45, "45 min"], [60, "1 hour"], [90, "1.5 hours"], [120, "2 hours"], [240, "Half day"], [1440, "Overnight / 1 day"]].map(([m, l]) => <option key={m} value={m}>{l}</option>)}
          </select></div>
        <div className="field"><label htmlFor="o-cap">Per time</label>
          <input id="o-cap" name="capacity" type="number" min={1} max={200} className="input" defaultValue={v.capacity || "1"} inputMode="numeric" /></div>
        <div className="field"><label htmlFor="o-price">Price ($) <span className="font-normal text-muted">(optional)</span></label>
          <input id="o-price" name="price" className="input" defaultValue={v.price} inputMode="decimal" placeholder="60" /></div>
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
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="field"><label htmlFor="o-start">From</label><input id="o-start" name="start" type="time" className="input" defaultValue={v.start || "08:00"} required /></div>
        <div className="field"><label htmlFor="o-end">Until</label><input id="o-end" name="end" type="time" className="input" defaultValue={v.end || "17:00"} required /></div>
        <div className="field"><label htmlFor="o-tz">Time zone</label>
          <select id="o-tz" name="tz" className="input" defaultValue={v.tz || "America/Denver"}>{ZONES.map((z) => <option key={z} value={z}>{z.split("/")[1].replace("_", " ")}</option>)}</select></div>
      </div>
      <div className="field"><label htmlFor="o-details">Details for riders <span className="font-normal text-muted">(optional)</span></label>
        <textarea id="o-details" name="details" className="input" rows={2} maxLength={2000} defaultValue={v.details} placeholder="What to bring, levels you teach, how you take payment" /></div>
      <p className="text-[14.5px] text-muted">Riders pay you directly. You get an alert for each request and confirm with one tap.</p>
      <Button type="submit" variant="primary" icon="check" disabled={pending} className="sm:justify-self-start">{pending ? "Saving…" : "Open for booking"}</Button>
    </form>
  );
}
