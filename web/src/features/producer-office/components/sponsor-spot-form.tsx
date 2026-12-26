import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { saveSponsorSpot } from "../actions/sponsor-slot-save";
import type { Spot } from "../data/sponsor-office";
import { ClassAndGives } from "./sponsor-pickers";

/** Add a spot, or change one. A taken spot keeps its status. */
export function SpotForm({ eventId, kinds, classes, spot }: { eventId: string; kinds: string[]; classes: { id: string; name: string }[]; spot?: Spot }) {
  const p = `spot-${spot?.id ?? "new"}`;
  const choices = spot && !kinds.includes(spot.kind) ? [spot.kind, ...kinds] : kinds;
  return (
    <OfficeForm action={saveSponsorSpot} hidden={{ event: eventId, ...(spot ? { id: spot.id } : {}) }} reset={!spot} submit={spot ? "Save spot" : "Add spot"} label={spot ? `Change ${spot.title}` : "Add a sponsor spot"}>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Kind of spot" htmlFor={`${p}-kind`}><Select id={`${p}-kind`} name="kind" defaultValue={spot?.kind ?? choices[0]}>{choices.map((k) => <option key={k} value={k}>{k}</option>)}</Select></Field>
        <Field label="Name of the spot" htmlFor={`${p}-title`}><TextInput id={`${p}-title`} name="title" required maxLength={120} defaultValue={spot?.title} /></Field>
      </div>
      <Field label="What the sponsor gets (optional)" htmlFor={`${p}-details`}><TextArea id={`${p}-details`} name="details" maxLength={500} defaultValue={spot?.details ?? ""} /></Field>
      <Field label="Price in dollars" htmlFor={`${p}-price`}><TextInput id={`${p}-price`} name="price" inputMode="decimal" defaultValue={spot && Number(spot.price_cents) ? String(Number(spot.price_cents) / 100) : ""} /></Field>
      <ClassAndGives idPrefix={p} classes={classes} classId={spot?.class_id} gives={spot?.gives_for} />
      {spot && spot.status !== "taken" && (
        <Field label="Status" htmlFor={`${p}-status`}>
          <Select id={`${p}-status`} name="status" defaultValue={spot.status}><option value="open">Open</option><option value="closed">Closed</option></Select>
        </Field>
      )}
    </OfficeForm>
  );
}
