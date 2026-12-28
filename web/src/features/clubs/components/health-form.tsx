import { DeskForm } from "@core/desk/desk-form";
import { LongField, TextField, TickField } from "@core/desk/fields";
import { saveHealth } from "../actions/save-health";
import type { Health } from "../data/care";

const LONG_MAX = 1000, CALL_MAX = 200;

export function HealthForm({ rider, health }: { rider: string; health?: Health }) {
  return (
    <DeskForm action={saveHealth} submit="Save the health form" hidden={{ rider }} keep>
      <TextField name="call_first" label="Who to call first" hint="Name and phone number." max={CALL_MAX} required value={health?.call_first} />
      <TextField name="call_next" label="Who to call next" max={CALL_MAX} value={health?.call_next} />
      <LongField name="allergies" label="Allergies" max={LONG_MAX} value={health?.allergies} />
      <LongField name="medicines" label="Medicines" max={LONG_MAX} value={health?.medicines} />
      <LongField name="conditions" label="Health conditions" max={LONG_MAX} value={health?.conditions} />
      <TextField name="doctor" label="Doctor" max={CALL_MAX} value={health?.doctor} />
      <TickField name="care_ok" label="Leaders may get medical care for this rider if nobody can be reached" on={health?.care_ok} />
    </DeskForm>
  );
}
