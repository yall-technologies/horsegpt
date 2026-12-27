import { Field as Box, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { Day } from "@/components/land/day-words";
import { Facts } from "@/components/land/facts";
import { dollars } from "@core/forms/show";
import { MoreBox } from "@core/ui/more-box";
import { saveNote } from "../actions/save-note";
import { FIELD, NOTE, wordOf } from "../config/limits";
import type { OneHorse } from "../services/load-horse";
import { CARD, PickWord, Remove } from "./bits";

const SHOWN = 5;
const Line = ({ n, one }: { n: OneHorse["notes"][number]; one: OneHorse }) => (
  <li className={CARD}>
    <p className="text-[15px] text-muted"><Facts parts={[<Day key="day" on={n.on_date} today={one.today} />, wordOf(NOTE, n.kind), n.cost_cents !== null && dollars(n.cost_cents)]} /></p>
    <p className="whitespace-pre-line long-text">{n.body}</p>
    {n.owner_id !== one.me && <p className="text-[15px] text-muted"><span>Written down by</span> <span className="font-semibold">{one.names.get(n.owner_id)}</span></p>}
    {one.mayEdit && <Remove id={n.id} what="note" />}
  </li>
);
/** What was done for a horse and what it cost, the newest first. */
export function HorseNotes({ one }: { one: OneHorse }) {
  const { notes } = one, spent = notes.reduce((t, n) => t + Number(n.cost_cents ?? 0), 0), older = notes.slice(SHOWN);
  return (
    <section className="grid gap-3" aria-labelledby="notes"><h2 id="notes">Care and costs</h2>
      {spent > 0 && <p><span className="text-muted">Spent so far:</span> <span className="font-semibold">{dollars(spent)}</span></p>}
      {one.mayEdit && <MoreBox title="Write down care or a cost">
        <ActionForm action={saveNote} submit="Write it down" hidden={{ case_id: one.h.id }} className="gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <PickWord id="note-kind" name="kind" label="What kind" list={NOTE} value="vet" />
            <Box label="Day" htmlFor="note-on"><TextInput id="note-on" type="date" name="on_date" required defaultValue={one.today} /></Box>
            <Box label="What it cost" htmlFor="note-cost"><TextInput id="note-cost" name="cost" inputMode="decimal" /></Box>
          </div>
          <Box label="What was done" htmlFor="note-body"><TextArea id="note-body" name="body" required maxLength={FIELD.note} /></Box>
        </ActionForm>
      </MoreBox>}
      {notes.length === 0 ? <p className="text-muted">Nothing written down yet.</p> : <ul className="grid gap-3">{notes.slice(0, SHOWN).map((n) => <Line key={n.id} n={n} one={one} />)}</ul>}
      {older.length > 0 && <MoreBox title="Older notes" count={older.length}><ul className="grid gap-3">{older.map((n) => <Line key={n.id} n={n} one={one} />)}</ul></MoreBox>}
    </section>
  );
}
