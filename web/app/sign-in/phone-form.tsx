"use client";
import { useActionState, useState } from "react";
import { sendSignInCode, type PhoneState } from "./phone-actions";
import { PhoneInput } from "@/components/auth/phone-input";
import { CodeStep } from "@/components/auth/code-step";
import { Button } from "@/components/ui";

// Sign in with a cell number: number, then the texted code.
export function PhoneSignInForm({ next }: { next: string }) {
  const [s, send, pending] = useActionState<PhoneState, FormData>(sendSignInCode, {});
  const [backAt, setBackAt] = useState(0);
  if (s.sent && (s.sentAt ?? 0) > backAt) {
    return <CodeStep sent={s.sent} sentAt={s.sentAt} next={next} onChangeNumber={() => setBackAt(s.sentAt ?? Date.now())} />;
  }
  return (
    <form action={send} className="grid gap-5" noValidate>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <PhoneInput defaultPhone={s.fields?.phone} defaultCountry={s.fields?.country} invalid={s.field === "phone"} />
      <Button type="submit" variant="primary" disabled={pending} className="w-full">
        {pending ? "Sending code…" : "Text me a code"}
      </Button>
    </form>
  );
}
