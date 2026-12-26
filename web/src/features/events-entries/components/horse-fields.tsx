import { Field, Select, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import type { CartHorse } from "../domain/entry-lines";

/** Horse and rider, the same two questions everywhere: pick one of yours or type a name. */
export function HorseFields({ id, horses, rider, horse, horseName }: { id: string; horses: CartHorse[]; rider: string; horse?: string | null; horseName?: string | null }) {
  return (
    <>
      {horses.length > 0 && <Field label="Horse" htmlFor={`${id}-h`}><Select id={`${id}-h`} name="horse" defaultValue={horse ?? (horseName ? "" : horses[0]?.id)}><HorseOptions horses={horses.map((h) => ({ id: h.id, name: h.label }))} /><option value="">Another horse (type the name)</option></Select></Field>}
      <Field label={horses.length ? "Another horse's name" : "Horse's name"} htmlFor={`${id}-n`} hint={horses.length ? "Only if the horse isn't in the list." : undefined}><TextInput id={`${id}-n`} name="horse_name" maxLength={120} autoComplete="off" defaultValue={horseName ?? ""} /></Field>
      <Field label="Rider" htmlFor={`${id}-r`}><TextInput id={`${id}-r`} name="rider_name" maxLength={120} defaultValue={rider} /></Field>
    </>
  );
}
