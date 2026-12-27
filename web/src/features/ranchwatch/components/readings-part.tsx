import { Field as Box, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { addReading } from "../actions/add-reading";
import { removeRanchRow } from "../actions/remove";
import { FIELD, KIND, kindOf, STATES } from "../config/limits";
import { amount, whenWords } from "../domain/words";
import type { OneDevice } from "../services/load-device";
import { stateWord } from "./device-words";

function ReadingForm({ d }: Pick<OneDevice, "d">) {
  const by = KIND[kindOf(d.kind)].by;
  return (
    <ActionForm action={addReading} submit="Save reading" hidden={{ device_id: d.id }}>
      {by === "number"
        ? <Box label={d.unit ? `What it reads now, in ${d.unit}` : "What it reads now"} htmlFor="read-value"><TextInput id="read-value" name="value" required /></Box>
        : <Box label="How it is now" htmlFor="read-state"><Select id="read-state" name="state">{STATES[by]?.map((s) => <option key={s} value={s}>{stateWord(s, d.kind)}</option>)}</Select></Box>}
      <Box label="Note" htmlFor="read-note"><TextInput id="read-note" name="note" maxLength={FIELD.reading} /></Box>
    </ActionForm>
  );
}
/** The newest readings. */
export function ReadingsPart({ one }: { one: OneDevice }) {
  const { d, readings, tz, mayEdit } = one;
  return (
    <section className="grid gap-3" aria-labelledby="readings"><h2 id="readings">Readings</h2>
      {d.status === "active" && <MoreBox title="Add a reading"><ReadingForm d={d} /></MoreBox>}
      {readings.length === 0 ? <p className="text-muted">No readings yet.</p> : (
        <ul className="grid gap-2">
          {readings.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-2">
              <div className="grid min-w-0 gap-1">
                <p><span className="font-semibold">{r.value !== null ? amount(r.value, d.unit) : stateWord(r.state ?? "", d.kind)}</span> <span className="text-[15px] text-muted">{whenWords(r.read_at, tz)}</span></p>
                {r.came_from === "gadget" && <p className="text-[15px] text-muted">Sent by the gadget</p>}
                {r.note && <p className="text-[15px] long-text">{r.note}</p>}
              </div>
              {mayEdit && <SureForm action={removeRanchRow} hidden={{ id: r.id, what: "reading" }} label="Remove" sure="Tap again to remove" />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
