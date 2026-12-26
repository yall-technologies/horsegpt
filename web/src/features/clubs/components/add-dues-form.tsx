import { DeskForm } from "@core/desk/desk-form";
import { PickField, TextField } from "@core/desk/fields";
import { addDues } from "../actions/add-dues";
import type { Rider } from "../data/roster";

export function AddDuesForm({ group, riders }: { group: string; riders: Rider[] }) {
  return (
    <DeskForm action={addDues} submit="Add dues" hidden={{ group }}>
      <PickField name="rider" label="For" none="Every rider in the club" choices={riders.filter((r) => r.status === "in").map((r) => ({ code: r.id, name: r.name }))} />
      <TextField name="what" label="What it's for" max={80} required placeholder="Season dues" />
      <TextField name="amount" label="Dollars each" money required />
      <TextField name="due" label="Due day" type="date" required />
    </DeskForm>
  );
}
