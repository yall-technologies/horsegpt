import { zonedToUtc } from "@/lib/care-dates";
import { DAY_NAMES } from "@/lib/barn-shared";
import type { Shift } from "@/lib/barn-hours";
import { claimAction } from "@/app/(app)/barn/team/actions";
import { fillWeek } from "../actions/fill-week";
import { peopleNames } from "../data/people";
import { shiftDesk, type Swap } from "../data/shifts";
import { clock, count, dayWords, dots, whenWords } from "../domain/say";
import { FormButton } from "./form-button";
import { Part, Row, Rows } from "./panel";
import { RunButton, TapButton } from "./tap-button";

type Props = { barn: string; week: string; me: string | null; edit: boolean; manage: boolean; today: string; tz: string };
const when = (s: Shift, today: string) => `${dayWords(s.date, today)}, ${clock(s.start)}${s.end ? ` to ${clock(s.end)}` : ""}`;

function SwapRow({ s, names, me, manage, today, tz }: { s: Swap; names: Map<string, string>; me: string | null; manage: boolean; today: string; tz: string }) {
  const at = whenWords(s.occurs_at, tz, today), args = { swap: s.id };
  return (
    <Row title={`${names.get(s.from_user) ?? "A teammate"}: ${at}`} more={dots(s.state === "taken" ? `${names.get(s.to_user ?? "") ?? "A teammate"} can take it` : "Needs somebody", s.note)}
      side={<>
        {s.state === "open" && s.from_user !== me && <TapButton act="swapTake" args={args} label="I can take it" variant="primary" aria={`Take the shift on ${at}`} />}
        {s.from_user === me && <TapButton act="swapDrop" args={args} label="I'll keep it" aria={`Keep your shift on ${at}`} />}
        {manage && s.state === "taken" && <><TapButton act="swapYes" args={args} label="Say yes" variant="primary" aria={`Say yes to the swap on ${at}`} /><TapButton act="swapNo" args={args} label="Say no" aria={`Say no to the swap on ${at}`} /></>}
      </>} />
  );
}

/** Open shifts, swaps and saved shifts, under the week. */
export async function ShiftExtras({ barn, week, me, edit, manage, today, tz }: Props) {
  const [{ shifts, templates, swaps }, names] = await Promise.all([shiftDesk(barn, week), peopleNames(barn, me)]);
  const ahead = shifts.filter((s) => s.date >= today);
  const open = ahead.filter((s) => !s.userIds.length), mine = ahead.filter((s) => me && s.userIds.includes(me));
  return (
    <div className="grid gap-6">
      {open.length > 0 && <Part title="Open shifts" about="Nobody has these yet."><Rows label="Open shifts">{open.map((s) => <Row key={s.eventId} title={when(s, today)} more={s.title} side={<RunButton go={claimAction.bind(null, s.eventId, true)} label="Take it" variant="primary" aria={`Take the shift on ${when(s, today)}`} />} />)}</Rows></Part>}
      {swaps.length > 0 && <Part title="Swaps"><Rows label="Swaps">{swaps.map((s) => <SwapRow key={s.id} s={s} names={names} me={me} manage={manage} today={today} tz={tz} />)}</Rows></Part>}
      {mine.length > 0 && <Part title="Your shifts" about="Can't make one? Ask the team. It stays yours until a manager says yes."><Rows label="Your shifts">{mine.map((s) => <Row key={`${s.eventId}${s.date}`} title={when(s, today)} more={s.title} side={!swaps.some((x) => x.event_id === s.eventId) && <FormButton form="swapAsk" barn={barn} carry={{ event: s.eventId, occurs_at: zonedToUtc(s.date, s.start, tz) }} label="Ask for a swap" aria={`Ask for a swap: ${when(s, today)}`} />} />)}</Rows></Part>}
      {edit && (
        <Part title="Saved shifts" about="Save the shifts that come back, then fill a week in one tap." action={<FormButton form="shiftTemplate" barn={barn} label="Save a shift" icon="plus" />}>
          {templates.length > 0 && <Rows label="Saved shifts">{templates.map((t) => <Row key={t.id} title={t.name} more={dots(`${clock(t.starts)} to ${clock(t.ends)}`, t.days.map((d) => DAY_NAMES[d]).join(" "), count(t.people, "person", "people"))} side={<><RunButton go={fillWeek.bind(null, barn, t.id, week)} label="Fill this week" aria={`Fill this week with ${t.name}`} /><FormButton form="shiftTemplate" barn={barn} values={t} label="Change" variant="ghost" aria={`Change ${t.name}`} /></>} />)}</Rows>}
        </Part>
      )}
    </div>
  );
}
