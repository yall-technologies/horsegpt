"use client";
import { Field } from "@/components/care/fields";

/** Opens the phone's own camera, which films more pictures a second than a web page can. A computer asks for a file instead. */
export function PhoneCamera({ id, onFilmed }: { id: string; onFilmed: (file: File) => void }) {
  return (
    <Field label="Film with this phone's camera" htmlFor={id} hint="Stand behind the timer line, in the middle, and hold the phone sideways. 60 pictures a second or more gives a better time.">
      <input id={id} type="file" accept="video/*" capture="environment" className="input py-2"
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) onFilmed(file); }} />
    </Field>
  );
}
