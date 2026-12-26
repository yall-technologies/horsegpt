"use client";
import { Field, Select } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";

export function HorseField({ id, horses, value }: { id: string; horses: { id: string; name: string }[]; value?: string | null }) {
  return (
    <Field label="Horse (optional)" htmlFor={id}>
      <Select id={id} name="horse" defaultValue={value ?? ""} key={value ?? ""}>
        <option value="">No horse</option>
        <HorseOptions horses={horses} />
      </Select>
    </Field>
  );
}
