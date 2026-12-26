"use client";
import { useState } from "react";
import { ActionForm } from "@/components/breeding/action-form";
import { Field, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { raiseAlarm } from "../actions/raise-alarm";
import { TEXT } from "../config/limits";

/** Two taps, so a sleepy thumb can't wake everyone by mistake. */
export function WatchRaise({ breedingId }: { breedingId: string }) {
  const [sure, setSure] = useState(false);
  if (!sure) {
    return <Button variant="danger" className="min-h-20 w-full text-[19px] md:min-h-20 md:text-[22px]" onClick={() => setSure(true)}>She&apos;s foaling: tell everyone</Button>;
  }
  return (
    <section aria-labelledby="raise-h" className="grid gap-3 rounded-[16px] border-4 border-error bg-card px-4 py-4">
      <h2 id="raise-h">Tell everyone on her watch now?</h2>
      <ActionForm action={raiseAlarm} submit="Yes, tell everyone" hidden={{ breeding: breedingId }}>
        <Field label="Note for them (optional)" htmlFor="alarm-note"><TextInput id="alarm-note" name="note" maxLength={TEXT.alarm} autoComplete="off" /></Field>
      </ActionForm>
      <Button variant="ghost" className="justify-self-start" onClick={() => setSure(false)}>No, go back</Button>
    </section>
  );
}
