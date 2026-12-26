import { waitForDay } from "../../actions/booking-actions";
import { dayText, today } from "../../domain/words";
import { BizForm } from "../biz-form";
import { TextField } from "../fields";
import { Fold, Row } from "../frame";

/** "Tell me if a time opens up": for a day that's full. */
export function WaitPart({ offer, waiting, open }: { offer: string; waiting: string[]; open: boolean }) {
  return (
    <Fold title="Waiting for a full day?" open={open || waiting.length > 0}>
      {waiting.length > 0 && <ul className="grid gap-2" aria-label="Days I'm waiting for">{waiting.map((d) => <Row key={d} className="grid-cols-[1fr_auto] items-center"><span className="font-semibold">{dayText(d)}</span><BizForm action={waitForDay} submit="Stop waiting" label={`Stop waiting for ${dayText(d)}`} hidden={{ offer, day: d, on: "no" }} variant="ghost" size="sm" after="done" /></Row>)}</ul>}
      <BizForm action={waitForDay} submit="Tell me if a time opens" hidden={{ offer }} variant="secondary" after="clear"><TextField label="Which day" name="day" type="date" min={today()} required hint="A few people are told at once. First to book gets it." /></BizForm>
    </Fold>
  );
}
