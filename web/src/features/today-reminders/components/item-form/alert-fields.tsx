"use client";
import { useState } from "react";
import { Select } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { alertChoices } from "../../domain/alert-choices";
import type { StartValues } from "./start-values";

const DAY = 1440;
type Line = { key: number; minutes: number };

const Tick = ({ name, value, on, children }: { name: string; value: string; on: boolean; children: string }) => (
  <label className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" name={name} value={value} defaultChecked={on} className="h-6 w-6 shrink-0 accent-[var(--color-teal)]" /><span>{children}</span></label>
);

/** As many alerts as Admin allows, in the app, by email or both. */
export function AlertFields({ v, id, allDay, max, people }: { v: StartValues; id: string; allDay: boolean; max: number; people: number }) {
  const [lines, setLines] = useState<Line[]>(v.alerts.map((minutes, key) => ({ key, minutes })));
  const choices = alertChoices(allDay, v.alerts);
  const set = (key: number, minutes: number) => setLines((x) => x.map((l) => (l.key === key ? { key, minutes } : l)));
  const add = () => setLines((x) => {
    const free = choices.find((c) => c.minutes >= DAY && !x.some((l) => l.minutes === c.minutes)) ?? choices.find((c) => !x.some((l) => l.minutes === c.minutes));
    return free ? [...x, { key: Math.max(-1, ...x.map((l) => l.key)) + 1, minutes: free.minutes }] : x;
  });
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 font-semibold">Alerts</legend>
      {!lines.length && <p className="text-muted">No alert. It still shows on Today.</p>}
      {lines.map((l, i) => (
        <div key={l.key} className="flex items-center gap-2">
          <Select id={`${id}-alert-${l.key}`} name="alert" aria-label={`Alert ${i + 1}`} value={l.minutes} onChange={(e) => set(l.key, Number(e.target.value))} className="min-w-0 flex-1">
            {choices.map((c) => <option key={c.minutes} value={c.minutes}>{c.words}</option>)}
          </Select>
          <Button size="icon" variant="ghost" icon="close" aria-label={`Take off alert ${i + 1}`} onClick={() => setLines((x) => x.filter((y) => y.key !== l.key))} />
        </div>
      ))}
      {lines.length < max && <div><Button size="sm" variant="ghost" icon="plus" onClick={add}>{lines.length ? "Add another alert" : "Add an alert"}</Button></div>}
      {lines.length > 0 && (
        <div className="grid gap-1 sm:grid-cols-2">
          <Tick name="channel" value="app" on={v.app}>In the app</Tick>
          <Tick name="channel" value="email" on={v.email}>By email</Tick>
          <Tick name="until_done" value="1" on={v.untilDone}>Keep reminding me until it&apos;s done</Tick>
          {people > 0 && <Tick name="alert_people" value="1" on>Alert the people doing it too</Tick>}
        </div>
      )}
    </fieldset>
  );
}
