"use client";
import { useId } from "react";
import { Field } from "@/components/care/fields";

export function FileField() {
  const id = useId();
  return (
    <Field label="Receipts, photos, screenshots or PDFs" htmlFor={id} hint="Optional. Pick up to 8. On a phone you can use the camera or your screenshots. Cover card and bank numbers first.">
      <input id={id} name="files" type="file" multiple accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv" aria-describedby={`${id}-hint`} className="input min-h-14 py-3" />
    </Field>
  );
}
