"use client";
import { HorseOptions } from "@/components/horses/horse-options";
import { useActionState, useState } from "react";
import Link from "next/link";
import { requestBooking, type BookState } from "@/app/(app)/book/actions";
import { Button, Card, Icon } from "@core/ui";

import { need } from "@core/data/need";
type Day = { day: string; label: string; slots: { starts_at: string; label: string; spots_left: number }[] };

type Rules = { yesAtOnce: boolean; needsAddress: boolean; passLeft: number };
const ASKS: Rules = { yesAtOnce: false, needsAddress: false, passLeft: 0 };

// Pick a day, pick a time, optional horse + note, one tap. The owner confirms, unless they said every booking is a yes.
// With `moving`, the same days and times move a booking that's already made.
export function BookForm({ offerId, days, rules = ASKS, horses = [], moving }: { offerId: string; days: Day[]; rules?: Rules; horses?: { id: string; name: string }[]; moving?: { id: string; back: string } }) {
  const [s, run, pending] = useActionState<BookState, FormData>(requestBooking, {});
  const [day, setDay] = useState(days[0]?.day ?? "");
  const [slot, setSlot] = useState("");
  if (s.done) {
    return (
      <Card tone="cream" className="grid gap-2" role="status">
        <h2 className="flex items-center gap-2 text-[19px]"><Icon name="check" className="text-teal" />{moving ? "Moved" : rules.yesAtOnce ? "You're booked" : "Request sent"}</h2>
        <p>{s.note ?? (rules.yesAtOnce ? "It's on both calendars. You'll get a reminder the day before." : "They'll confirm or say it doesn't work. You'll get an alert either way, and a reminder the day before.")}</p>
        <Link href={moving?.back ?? "/book"} className="inline-flex min-h-12 items-center font-semibold">See your bookings</Link>
      </Card>
    );
  }
  if (days.length === 0) return <Card tone="cream"><p>No open times right now. Pick a day below to hear if one opens up.</p></Card>;
  const current = days.find((d) => d.day === day) ?? need(days[0], "booking day");
  return (
    <form action={run} className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <input type="hidden" name="offer" value={offerId} />
      <input type="hidden" name="slot" value={slot} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-[18px] font-semibold">Pick a day</legend>
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Days">
          {days.map((d) => (
            <button key={d.day} type="button" aria-pressed={d.day === current.day} onClick={() => { setDay(d.day); setSlot(""); }}
              className={`min-h-14 shrink-0 rounded-[14px] border-[1.5px] px-4 font-semibold ${d.day === current.day ? "border-teal bg-teal text-white" : "border-line bg-card text-ink"}`}>
              {d.label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-[18px] font-semibold">Pick a time</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Times">
          {current.slots.map((t) => (
            <button key={t.starts_at} type="button" aria-pressed={slot === t.starts_at} onClick={() => setSlot(t.starts_at)}
              className={`grid min-h-14 place-items-center rounded-[14px] border-[1.5px] px-3 font-semibold ${slot === t.starts_at ? "border-teal bg-teal text-white" : "border-line bg-card text-ink"}`}>
              <span>{t.label}</span>{t.spots_left > 1 && <span className="text-[13.5px] font-normal">{t.spots_left} spots</span>}
            </button>
          ))}
        </div>
      </fieldset>
      {moving ? <input type="hidden" name="moving" value={moving.id} /> : (
        <>
          {horses.length > 0 && <div className="field"><label htmlFor="b-animal">Which horse</label>
            <select id="b-animal" name="animal" className="input" defaultValue={s.fields?.animal ?? ""}><option value="">Another horse, or none</option><HorseOptions horses={horses} /></select></div>}
          <div className="field"><label htmlFor="b-horse">{horses.length ? "Another horse" : "Horse"} <span className="font-normal text-muted">(optional)</span></label>
            <input id="b-horse" name="horse" className="input" maxLength={120} defaultValue={s.fields?.horse} /></div>
          {rules.needsAddress && <div className="field"><label htmlFor="b-address">Address they should come to</label>
            <input id="b-address" name="address" className="input" required maxLength={300} autoComplete="street-address" defaultValue={s.fields?.address} /></div>}
          <div className="field"><label htmlFor="b-note">Note for them <span className="font-normal text-muted">(optional)</span></label>
            <textarea id="b-note" name="note" className="input" rows={2} maxLength={1000} defaultValue={s.fields?.note} placeholder="What you want to work on, stall nights, anything they should know" /></div>
          {rules.passLeft > 0 && <p className="font-semibold">This uses 1 of the {rules.passLeft} visits left in your pack.</p>}
        </>
      )}
      <p className="text-[14.5px] text-muted">Reminders come as alerts in HorseGPT. Text reminders and confirm-by-text are waiting on texting being switched on.</p>
      <Button type="submit" variant="primary" icon="calendar" disabled={pending || !slot} className="sm:justify-self-start">
        {pending ? "Sending…" : !slot ? "Pick a time first" : moving ? "Move it to this time" : rules.yesAtOnce ? "Book this time" : "Ask for this time"}
      </Button>
    </form>
  );
}
