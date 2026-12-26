"use client";
import { useActionState } from "react";
import { Button, ButtonLink } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { addHorse, type AddHorseState } from "../actions/add-horse";
import { HorseFields, type HorseDraft } from "./horse-fields";

const CHOICE = "flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 has-[:checked]:border-ink has-[:checked]:bg-soft";

/** page: the farm or business page the horse goes on. seenBy: who sees a new horse, as Admin set it. */
export function AddHorseForm({ page, back, seenBy, start, colors }: { page?: string; back: string; seenBy: string; start?: HorseDraft; colors: string[] }) {
  const [s, save, pending] = useActionState<AddHorseState, FormData>(addHorse, {});
  return (
    <form onSubmit={keepTyped(save)} className="grid gap-4" noValidate data-testid="add-horse-form">
      {page && <input type="hidden" name="page" value={page} />}
      <HorseFields horse={start} bad={s.field} colors={colors} />
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Who can see this horse?</legend>
        <label className={CHOICE}><input type="radio" name="visibility" value="" defaultChecked />{seenBy} (the usual setting)</label>
        <label className={CHOICE}><input type="radio" name="visibility" value="private" />Only me</label>
        <p className="text-[15px] text-muted">You can set this for each kind of detail later, under Edit horse.</p>
      </fieldset>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="grid gap-2 sm:flex">
        <Button type="submit" variant="primary" icon="plus" disabled={pending} className="w-full sm:w-auto">{pending ? "Saving…" : "Add horse"}</Button>
        <ButtonLink href={back} variant="secondary" className="w-full sm:w-auto">Cancel</ButtonLink>
      </div>
    </form>
  );
}
