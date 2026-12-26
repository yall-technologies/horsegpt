import { saveClient } from "../actions/work-actions";
import type { Client } from "../domain/types";
import { BizForm } from "./biz-form";
import { AreaField, TextField, TickField } from "./fields";

export function ClientForm({ page, c }: { page: string; c?: Client }) {
  return (
    <BizForm action={saveClient} submit={c ? "Save changes" : "Add client"} hidden={{ page, id: c?.id }} after={c ? "keep" : "clear"}>
      <TextField label="Name" name="name" required maxLength={120} defaultValue={c?.name} />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Phone" optional name="phone" type="tel" defaultValue={c?.phone ?? ""} /><TextField label="Email" optional name="email" type="email" defaultValue={c?.email ?? ""} />
        <TextField label="Where the horses are" optional name="place" maxLength={200} defaultValue={c?.place ?? ""} /><TextField label="Gate, dogs, where to park" optional name="gate_note" maxLength={300} defaultValue={c?.gate_note ?? ""} />
        <TextField label="Comes due every (weeks)" optional name="every_weeks" inputMode="numeric" defaultValue={c?.every_weeks ?? ""} hint="Like 6 for a farrier. They show under Due again." />
      </div>
      <AreaField label="Notes" optional name="note" maxLength={4000} defaultValue={c?.note ?? ""} />
      {c && <TickField name="gone" label="Not a client any more" hint="They leave the list. Their visits stay." defaultChecked={c.gone_at !== null} />}
    </BizForm>
  );
}
