import { dayShort, timeIn, ymdIn } from "@/lib/care-dates";
import { Field, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { facts } from "@core/forms/show";
import { Badge } from "@core/ui/badge";
import { MoreBox } from "@core/ui/more-box";
import { fixHours } from "../actions/fix-hours";
import { undoHours } from "../actions/undo-hours";
import { clockIn } from "../domain/meet";
import type { HourRow } from "../services/rows";
import { hoursWords } from "./bits";
import { OK_FORM } from "./ok-form";
import { TapForm } from "./tap-form";

function FixForm({ h, end, tz }: { h: HourRow; end: string; tz: string }) {
  const at = h.entry_id;
  return (
    <ActionForm action={fixHours} submit="Save the times" variant="secondary" hidden={{ id: at }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Day they started" htmlFor={`in-day-${at}`}><TextInput id={`in-day-${at}`} type="date" name="in_day" required defaultValue={ymdIn(h.clock_in, tz)} /></Field>
        <Field label="Time they started" htmlFor={`in-${at}`}><TextInput id={`in-${at}`} type="time" name="in_time" required defaultValue={clockIn(h.clock_in, tz)} /></Field>
        <Field label="Day they stopped" htmlFor={`out-day-${at}`}><TextInput id={`out-day-${at}`} type="date" name="out_day" required defaultValue={ymdIn(end, tz)} /></Field>
        <Field label="Time they stopped" htmlFor={`out-${at}`}><TextInput id={`out-${at}`} type="time" name="out_time" required defaultValue={h.clock_out ? clockIn(h.clock_out, tz) : ""} /></Field>
      </div>
      <p className="text-[15px] text-muted">They are told the old times and the new ones, and the old ones are kept.</p>
    </ActionForm>
  );
}
/** One stretch on the barn clock: tick it, fix it, or take the yes back. */
export function HourLine({ h, tz }: { h: HourRow; tz: string }) {
  const times = `${timeIn(h.clock_in, tz)} to ${h.clock_out ? timeIn(h.clock_out, tz) : "now"}`, day = dayShort(h.day), said = h.ok_hours !== null, canOk = Boolean(h.crew_id) && h.by_hour && Boolean(h.clock_out) && !said;
  const words = <span className="min-w-0"><span className="font-semibold">{day}</span><span className="block text-[15px] text-muted">{facts(times, h.hours !== null && hoursWords(said ? h.ok_hours ?? 0 : h.hours))}</span></span>;
  return (
    <li className="grid gap-2 border-t border-line pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {canOk ? <label className="flex min-h-12 min-w-0 items-center gap-3"><input type="checkbox" name="entry" value={h.entry_id} form={OK_FORM} defaultChecked className="h-6 w-6 shrink-0 accent-[#095751]" />{words}</label> : words}
        {h.paid ? <Badge tone="ok">Paid</Badge> : said ? <Badge tone="ok">You said yes</Badge> : !h.clock_out && <Badge>On the clock</Badge>}
      </div>
      {h.was_in && <p className="text-[15px] text-muted">Clocked as {dayShort(ymdIn(h.was_in, tz))}, {timeIn(h.was_in, tz)}{h.was_out ? <> to {timeIn(h.was_out, tz)}</> : <>, never clocked out</>}. The times were changed since.</p>}
      {h.note && <p className="text-[15px] long-text" data-no-translate>{h.note}</p>}
      {said && !h.paid && <TapForm action={undoHours} hidden={{ id: h.entry_id }} label="Take back your yes" about={`${h.name}, ${day}`} />}
      {!said && <MoreBox key={`${h.clock_in}${h.clock_out}`} title={h.clock_out ? "Fix the times" : "They forgot to clock out"}><FixForm h={h} end={h.clock_out ?? h.clock_in} tz={tz} /></MoreBox>}
    </li>
  );
}
