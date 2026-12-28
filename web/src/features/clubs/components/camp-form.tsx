import { DeskForm } from "@core/desk/desk-form";
import { LongField, PickField, TextField } from "@core/desk/fields";
import { saveCamp } from "../actions/save-camp";
import type { Camp } from "../data/camps";
import { CAMP_STATES } from "../domain/kinds";

const ABOUT_MAX = 4000, BRING_MAX = 2000;

export function CampForm({ group, camp }: { group: string; camp?: Camp }) {
  return (
    <DeskForm action={saveCamp} submit={camp ? "Save changes" : "Add camp"} hidden={{ group, camp: camp?.id }} keep={Boolean(camp)} go={!camp}>
      <TextField name="title" label="Name of the camp" max={120} required value={camp?.title} placeholder="Summer riding camp" />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField name="from_on" label="First day" type="date" required value={camp?.from_on} />
        <TextField name="to_on" label="Last day" type="date" hint="Empty for one day." value={camp?.to_on} />
        <TextField name="places" label="Places" numbers required value={camp?.places} />
        <TextField name="price" label="Price in dollars" money value={camp?.price_cents == null ? null : camp.price_cents / 100} />
      </div>
      <TextField name="place" label="Where" max={200} value={camp?.place} />
      <TextField name="ages" label="Ages" max={60} value={camp?.ages} placeholder="8 to 14" />
      <LongField name="about" label="About the camp" max={ABOUT_MAX} value={camp?.about} />
      <LongField name="bring" label="What to bring" max={BRING_MAX} value={camp?.bring} />
      <PickField name="status" label="Who can ask for a place" choices={CAMP_STATES} value={camp?.status ?? "open"} required />
    </DeskForm>
  );
}
