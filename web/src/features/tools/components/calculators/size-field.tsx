"use client";
import { Field, Select } from "@/components/care/fields";
import { STRIDE_SIZES, sizeName, type StrideSize } from "../../domain/strides";

export function SizeField({ id, value, set }: { id: string; value: StrideSize; set: (s: StrideSize) => void }) {
  return (
    <Field label="Horse or pony" htmlFor={id}>
      <Select id={id} value={value} onChange={(e) => set(e.target.value as StrideSize)}>
        {STRIDE_SIZES.map((k) => <option key={k} value={k}>{sizeName(k)}</option>)}
      </Select>
    </Field>
  );
}
