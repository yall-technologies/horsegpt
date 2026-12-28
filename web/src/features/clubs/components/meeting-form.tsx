import { TzCookie } from "@/components/care/tz-cookie";
import { DeskForm } from "@core/desk/desk-form";
import { LongField, TextField, TickField } from "@core/desk/fields";
import { ZoneField } from "@core/desk/zone-field";
import { ymdIn } from "@/lib/care-dates";
import { saveMeeting } from "../actions/save-meeting";
import type { Meeting } from "../data/meetings";
import { clockIn } from "../domain/when";

const AGENDA_MAX = 4000;

export function MeetingForm({ group, tz, meeting }: { group: string; tz: string; meeting?: Meeting }) {
  return (
    <DeskForm action={saveMeeting} submit={meeting ? "Save changes" : "Add meeting"} hidden={{ group, meeting: meeting?.id }} keep={Boolean(meeting)}>
      <TzCookie current={tz} />
      {/* A saved meeting is shown on the clock it was drawn with, so its times go back on that same clock. */}
      {meeting ? <input type="hidden" name="tz" value={tz} /> : <ZoneField fallback={tz} />}
      <TextField name="title" label="What it is" max={120} required value={meeting?.title} placeholder="Monthly meeting" />
      <TextField name="day" label="Day" type="date" required value={meeting ? ymdIn(meeting.starts_at, tz) : null} />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField name="start" label="Starts" type="time" required value={meeting ? clockIn(meeting.starts_at, tz) : null} />
        <TextField name="end" label="Ends" type="time" value={meeting?.ends_at ? clockIn(meeting.ends_at, tz) : null} />
      </div>
      <TextField name="place" label="Where" max={200} value={meeting?.place} />
      <LongField name="agenda" label="What's on the list" max={AGENDA_MAX} value={meeting?.agenda} />
      {meeting && <TickField name="called_off" label="Call this meeting off" hint="Families are told." on={meeting.called_off} />}
    </DeskForm>
  );
}
