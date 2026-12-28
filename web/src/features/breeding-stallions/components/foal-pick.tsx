import { Field, Select, TextInput } from "@/components/care/fields";
import { TEXT } from "../config/limits";

export type FoalOption = { id: string; label: string };

/** The foal is in My horses already, or gets added by name. Picking one keeps it from being added twice. */
export function FoalPick({ uid, foals, optional = false }: { uid: string; foals: FoalOption[]; optional?: boolean }) {
  const hint = `${foals.length ? "Only if it isn't in the list. " : ""}Adds the foal to My horses with its sire and dam.`;
  return (
    <>
      {foals.length > 0 && (
        <Field label="Foal already in My horses" htmlFor={`${uid}-foal`}>
          <Select id={`${uid}-foal`} name="foal" defaultValue=""><option value="">Not added yet</option>{foals.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}</Select>
        </Field>
      )}
      <Field label={optional ? "Foal's name (optional)" : "Foal's name"} htmlFor={`${uid}-name`} hint={hint}>
        <TextInput id={`${uid}-name`} name="foal_name" maxLength={TEXT.name} autoComplete="off" aria-describedby={`${uid}-name-hint`} />
      </Field>
    </>
  );
}
