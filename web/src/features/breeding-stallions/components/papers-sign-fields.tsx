import { Field, TextInput } from "@/components/care/fields";
import { TEXT } from "../config/limits";

/** Typed name and the box that makes it a signature. `uid` keeps ids apart when a page has two of these. */
export function SignFields({ uid }: { uid: string }) {
  return (
    <>
      <Field label="Your full name" htmlFor={`${uid}-name`}><TextInput id={`${uid}-name`} name="name" maxLength={TEXT.name} autoComplete="name" required /></Field>
      <label className="flex min-h-12 items-center gap-3">
        <input type="checkbox" name="agree" required className="h-5 w-5 shrink-0" />
        <span>I have read this and typing my name is my signature</span>
      </label>
    </>
  );
}
