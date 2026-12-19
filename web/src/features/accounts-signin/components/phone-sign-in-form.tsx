"use client";
import { useActionState, useState } from "react";
import { sendSignInCode } from "../actions/send-sign-in-code";
import type { PhoneState } from "../domain/phone-actions-shared";
import { PhoneInput } from "./phone-input";
import type { Country } from "../domain/phone";
import { CodeStep } from "./code-step";
import { Button } from "@core/ui";

// Sign in with a cell number: number, then the texted code.
export function PhoneSignInForm({ next, countries }: { next: string; countries: readonly Country[] }) {
  const [s, send, pending] = useActionState<PhoneState, FormData>(sendSignInCode, {});
  const [backAt, setBackAt] = useState(0);
  if (s.sent && (s.sentAt ?? 0) > backAt) {
    return <CodeStep sent={s.sent} sentAt={s.sentAt} next={next} onChangeNumber={() => setBackAt(s.sentAt ?? Date.now())} />;
  }
  return (
    <form action={send} className="grid gap-5" noValidate>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <PhoneInput countries={countries} defaultPhone={s.fields?.phone} defaultCountry={s.fields?.country} invalid={s.field === "phone"} />
      <Button type="submit" variant="primary" disabled={pending} className="w-full">
        {pending ? "Sending code…" : "Text me a code"}
      </Button>
    </form>
  );
}
