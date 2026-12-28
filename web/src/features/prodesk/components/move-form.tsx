import type { Choice } from "@core/desk/choices";
import { DeskForm } from "@core/desk/desk-form";
import { PickField, TextField } from "@core/desk/fields";
import { moveStock } from "../actions/move-stock";
import { MOVE_NOTE_MAX, NAME_MAX } from "../domain/lengths";
import { WHYS } from "../domain/stock-log";
import type { Stock } from "../domain/types";

/** One line for the log. Its id is made with the form, so sending it twice counts once. */
export const MoveForm = ({ item: s, horses }: { item: Stock; horses: Choice[] }) => (
  <DeskForm action={moveStock} submit="Write it down" hidden={{ stock: s.id, line: crypto.randomUUID() }}>
    <PickField name="why" label="What happened" none="Pick one" choices={WHYS} required />
    <TextField name="qty" label={`How many (${s.unit})`} hint="For a recount, type what is there now." money required />
    <PickField name="horse" label="Horse" hint={s.controlled ? "Needed when it was used or sold." : undefined} none="No horse" choices={horses} />
    {s.controlled && <TextField name="witness" label="Witness" hint="Needed for waste or a recount." max={NAME_MAX} />}
    <TextField name="note" label="Note" max={MOVE_NOTE_MAX} />
  </DeskForm>
);
