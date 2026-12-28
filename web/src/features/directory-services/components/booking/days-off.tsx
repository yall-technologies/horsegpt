import { addDayOff } from "../../actions/add-day-off";
import { dropDayOff } from "../../actions/drop-day-off";
import { myDaysOff } from "../../data/booking";
import { dayText, today } from "../../domain/words";
import { BizForm } from "../biz-form";
import { TextField } from "../fields";
import { Fold, Row } from "../frame";

/** Days nobody can book me, for everything I open. */
export async function DaysOff() {
  const days = await myDaysOff();
  return (
    <Fold title={days.length ? `Days off (${days.length})` : "Days off"}>
      {days.length > 0 && <ul className="grid gap-2">{days.map((d) => <Row key={d.id} className="grid-cols-[1fr_auto] items-center"><span className="long-text"><strong>{dayText(d.from_on)}{d.to_on !== d.from_on && ` to ${dayText(d.to_on)}`}</strong>{d.why && <span className="block text-[15px] text-muted">{d.why}</span>}</span><BizForm action={dropDayOff} submit="Open again" label={`Open again: ${dayText(d.from_on)}`} hidden={{ id: d.id }} variant="ghost" size="sm" after="done" /></Row>)}</ul>}
      <BizForm action={addDayOff} submit="Take these days off" variant="secondary" after="clear"><div className="grid gap-3 sm:grid-cols-3"><TextField label="First day" name="from" type="date" min={today()} required /><TextField label="Last day" optional name="to" type="date" min={today()} /><TextField label="Why" optional name="why" maxLength={120} hint="Only you see it." /></div></BizForm>
      <p className="text-[14.5px] text-muted">Bookings already made on those days stay. Cancel them yourself if you have to.</p>
    </Fold>
  );
}
