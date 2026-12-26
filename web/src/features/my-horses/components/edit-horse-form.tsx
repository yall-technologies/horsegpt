"use client";
import { useActionState } from "react";
import { Button, ButtonLink } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { editHorse, type EditState } from "../actions/edit-horse";
import { HorseFields, type HorseDraft } from "./horse-fields";

export function EditHorseForm({ id, back, horse, placeBox, colors, locked }: { locked: string[]; id: string; back: string; horse: HorseDraft; placeBox: boolean; colors: string[] }) {
  const [s, save, pending] = useActionState<EditState, FormData>(editHorse, {});
  return (
    <form onSubmit={keepTyped(save)} className="grid gap-4" noValidate data-testid="horse-edit-form">
      <input type="hidden" name="animal" value={id} />
      <input type="hidden" name="back" value={back} />
      <HorseFields horse={horse} bad={s.field} placeBox={placeBox} colors={colors} locked={locked} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.saved && <p role="status" className="notice">Saved.</p>}
      <div className="grid gap-2 sm:flex">
        <Button type="submit" variant="primary" disabled={pending} className="w-full sm:w-auto">{pending ? "Saving…" : "Save changes"}</Button>
        <ButtonLink href={back} variant="secondary" className="w-full sm:w-auto">Back to the horse</ButtonLink>
      </div>
    </form>
  );
}
