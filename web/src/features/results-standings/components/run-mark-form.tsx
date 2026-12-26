import { ActionForm } from "@/components/community/action-form";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { saveMark } from "../actions/save-mark";
import type { Mark } from "../data/members";

const CENTS = 100;
const DECIMALS = 2;
const NOTE_MAX = 500;

/** My own notes on a run: which of my horses it was, what it cost to enter, and a note. */
export function RunMarkForm({ token, label, date, mark, horses }: { token: string; label: string; date: string | null; mark: Mark | null; horses: { id: string; name: string }[] }) {
  return (
    <section aria-labelledby="mine-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <h2 id="mine-h" className="text-[19px]">My notes on this run</h2>
      <p className="text-[15px] text-muted">Only you see these. Entry fees go into your season recap.</p>
      <ActionForm action={saveMark} submit="Save my notes" hidden={{ run: token, label, date: date ?? "" }}>
        {horses.length > 0 && (
          <Field label="My horse" htmlFor="mark-animal">
            <Select id="mark-animal" name="animal" defaultValue={mark?.animal_id ?? ""}>
              <option value="">Not one of my horses</option>
              <HorseOptions horses={horses} />
            </Select>
          </Field>
        )}
        <Field label="Entry fee in dollars" htmlFor="mark-fee"><TextInput id="mark-fee" name="fee" inputMode="decimal" autoComplete="off" defaultValue={mark?.entry_fee_cents != null ? (mark.entry_fee_cents / CENTS).toFixed(mark.entry_fee_cents % CENTS ? DECIMALS : 0) : ""} /></Field>
        <Field label="Note" htmlFor="mark-note"><TextArea id="mark-note" name="note" maxLength={NOTE_MAX} defaultValue={mark?.note ?? ""} /></Field>
      </ActionForm>
    </section>
  );
}
