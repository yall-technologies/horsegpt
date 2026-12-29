import { Field, Select, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import type { Entry, Klass } from "@/lib/data/producer";
import { moveDrawAction } from "../actions/draw-move";
import { tellDrawAction } from "../actions/draw-tell";
import { rideTimesAction } from "../actions/draw-times";
import { DrawFriends } from "./draw-friends";
import { summaryClass } from "./section";

const who = (e: Entry) => `${e.rider_name ?? "Rider"} · ${e.horse_name ?? "Horse"}`;

/** Changes after the draw: tell riders, ride times, move a rider, late entries, friends together. */
export function DrawTools({ eventId, k, entries, buddyMax, canTell }: { eventId: string; k: Klass; entries: Entry[]; buddyMax: number; canTell: boolean }) {
  const live = entries.filter((e) => !["scratched", "cancelled"].includes(e.status));
  const drawn = ["drawn", "running"].includes(k.status);
  const inDraw = live.filter((e) => e.draw_position != null).sort((a, b) => (a.draw_position ?? 0) - (b.draw_position ?? 0));
  const late = drawn ? live.filter((e) => e.draw_position == null) : [];
  const hidden = { event: eventId, class: k.id };
  return (
    <div className="grid gap-3">
      {drawn && inDraw.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {canTell && <OfficeForm action={tellDrawAction} hidden={hidden} variant="secondary" size="sm" reset={false} label={`Tell riders the draw is up: ${k.name}`} submit={<>Tell riders the draw is up<span className="sr-only">: {k.name}</span></>} />}
          {k.pace_seconds != null && <OfficeForm action={rideTimesAction} hidden={hidden} variant="secondary" size="sm" reset={false} label={`Work out ride times from now: ${k.name}`} submit={<>Work out ride times from now<span className="sr-only">: {k.name}</span></>} />}
        </div>
      )}
      {late.length > 0 && (
        <div className="grid gap-2">
          <h3 className="text-[17px]">Late entries without a spot</h3>
          <ul className="grid gap-2">
            {late.map((e) => (
              <li key={e.id} className="grid gap-2 rounded-[12px] bg-side p-3">
                <p className="font-semibold">{who(e)}</p>
                <OfficeForm action={moveDrawAction} hidden={{ event: eventId, entry: e.id }} variant="secondary" size="sm" inline label={`Slot in ${who(e)}`} submit={<>Slot in<span className="sr-only">: {who(e)}</span></>}>
                  <Field label="Spot (empty = at the end)" htmlFor={`slot-${e.id}`}><TextInput id={`slot-${e.id}`} name="to" inputMode="numeric" /></Field>
                </OfficeForm>
              </li>
            ))}
          </ul>
        </div>
      )}
      {drawn && inDraw.length > 1 && (
        <details className="rounded-[12px] border border-line px-3 py-1">
          <summary className={summaryClass}>Move a rider<span className="sr-only">: {k.name}</span></summary>
          <OfficeForm action={moveDrawAction} hidden={{ event: eventId }} variant="secondary" className="py-2" label={`Move a rider in ${k.name}`} submit={<>Move<span className="sr-only">: {k.name}</span></>}>
            <div className="grid gap-3 md:grid-cols-[2fr_1fr_2fr]">
              <Field label="Rider" htmlFor={`mv-${k.id}`}>
                <Select id={`mv-${k.id}`} name="entry" required defaultValue="">
                  <option value="">Pick a rider</option>
                  {inDraw.map((e) => <option key={e.id} value={e.id}>{e.draw_position}. {who(e)}</option>)}
                </Select>
              </Field>
              <Field label="New spot" htmlFor={`to-${k.id}`}><TextInput id={`to-${k.id}`} name="to" inputMode="numeric" required /></Field>
              <Field label="Why" htmlFor={`why-${k.id}`}><TextInput id={`why-${k.id}`} name="why" required maxLength={120} /></Field>
            </div>
          </OfficeForm>
        </details>
      )}
      {k.rides_as !== "short_go" && ["open", "closed", "drawn"].includes(k.status) && live.length > 1 && <DrawFriends eventId={eventId} k={k} live={live} max={buddyMax} />}
    </div>
  );
}
