import { Field as Box, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { Day, Due } from "@/components/land/day-words";
import { Facts } from "@/components/land/facts";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { careDone } from "../actions/care-done";
import { removePetRow } from "../actions/remove";
import { saveCare } from "../actions/save-care";
import { sitterNote } from "../actions/sitter-note";
import { CARE, FIELD, wordOf } from "../config/limits";
import type { OnePet } from "../services/load-pet";
import type { Care } from "../services/rows";

const Kinds = ({ id }: { id: string }) => <Box label="What kind" htmlFor={id}><Select id={id} name="kind">{Object.entries(CARE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>;
function CareForm({ one }: { one: OnePet }) {
  return (
    <ActionForm action={saveCare} submit="Save care" hidden={{ pet_id: one.p.id }} className="gap-4">
      <Kinds id="care-kind" />
      <Box label="What it was" htmlFor="care-title" hint="Like rabies, or the name of the medicine."><TextInput id="care-title" name="title" maxLength={FIELD.title} /></Box>
      <div className="grid gap-4 sm:grid-cols-2">
        <Box label="Day it was done" htmlFor="care-done" hint="Clear it if it hasn't been done yet."><TextInput id="care-done" type="date" name="done_on" defaultValue={one.today} /></Box>
        <Box label="Next due" htmlFor="care-next"><TextInput id="care-next" type="date" name="next_due_on" /></Box>
        <Box label="Or again every so many days" htmlFor="care-every" hint="365 is once a year."><TextInput id="care-every" name="every_days" inputMode="numeric" /></Box>
        <Box label="How much was given" htmlFor="care-dose"><TextInput id="care-dose" name="dose" maxLength={FIELD.dose} /></Box>
        <Box label="Weight in pounds" htmlFor="care-weight"><TextInput id="care-weight" name="weight_lb" inputMode="decimal" /></Box>
        <Box label="Clinic or groomer" htmlFor="care-clinic"><TextInput id="care-clinic" name="clinic" maxLength={FIELD.clinic} /></Box>
      </div>
      <Box label="Notes" htmlFor="care-notes"><TextArea id="care-notes" name="notes" maxLength={FIELD.note} /></Box>
    </ActionForm>
  );
}
const NoteForm = ({ one }: { one: OnePet }) => (
  <ActionForm action={sitterNote} submit="Write it down" hidden={{ pet_id: one.p.id }} className="gap-4">
    <Kinds id="note-kind" />
    <Box label="What you did" htmlFor="note-title"><TextInput id="note-title" name="title" maxLength={FIELD.title} /></Box>
    <Box label="Notes" htmlFor="note-notes"><TextArea id="note-notes" name="notes" maxLength={FIELD.note} /></Box>
  </ActionForm>
);
const Remove = ({ c }: { c: Care }) => <SureForm action={removePetRow} hidden={{ id: c.id, what: "care" }} label="Remove" sure="Tap again to remove" />;
function Line({ c, one }: { c: Care; one: OnePet }) {
  const kind = wordOf(CARE, c.kind);
  return (
    <>
      <p className="font-semibold long-text">{c.title}</p>
      <p className="text-[15px] text-muted long-text"><Facts parts={[kind !== c.title && kind, c.weight_lb !== null && <><span>{Number(c.weight_lb)}</span> <span>pounds</span></>, c.dose, c.clinic]} /></p>
      {c.notes && <p className="text-[15px] long-text">{c.notes}</p>}
      {c.logged_by && c.logged_by !== one.me && <p className="text-[15px] text-muted"><span>Written down by</span> <span className="font-semibold">{one.names.get(c.logged_by)}</span></p>}
    </>
  );
}
/** What is due, and what has been done. Only the pet's people and a sitter during the sit get here. */
export function CarePart({ one }: { one: OnePet }) {
  const { due, history, today, mayEdit } = one;
  return (
    <section className="grid gap-3" aria-labelledby="care"><h2 id="care">Care</h2>
      <MoreBox title={mayEdit ? "Add care" : "Write down what you did"}>{mayEdit ? <CareForm one={one} /> : <NoteForm one={one} />}</MoreBox>
      {due.length > 0 && <ul className="grid gap-3" aria-label="Due">
        {due.map((c) => (
          <li key={c.id} className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
            <Line c={c} one={one} />
            {c.next_due_on && <p className="font-semibold"><Due on={c.next_due_on} today={today} /></p>}
            <ActionForm action={careDone} submit="Done today" variant="secondary" hidden={{ id: c.id }} />
            {mayEdit && <Remove c={c} />}
          </li>
        ))}
      </ul>}
      {due.length + history.length === 0 && <p className="text-muted">No care written down yet.</p>}
      {history.length > 0 && <MoreBox title="Care so far" count={history.length}>
        <ul className="grid gap-3">
          {history.map((c) => <li key={c.id} className="grid gap-1 border-b border-line pb-3 last:border-0"><p className="text-[15px] text-muted">{c.done_on && <Day on={c.done_on} today={today} />}</p><Line c={c} one={one} />{mayEdit && <Remove c={c} />}</li>)}
        </ul>
      </MoreBox>}
    </section>
  );
}
