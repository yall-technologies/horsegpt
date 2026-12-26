"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { findChip } from "../actions/find-chip";
import { TEXT } from "../config/limits";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

export function ChipForm() {
  const [s, find, finding] = useActionState<StoryState, FormData>(findChip, null);
  return (
    <form action={find} onSubmit={keepTyped(find)} className="grid gap-3 rounded-[16px] border border-line bg-side p-4">
      <div className="field"><label htmlFor="chip">Found a horse with a microchip? Type the chip number</label>
        <input id="chip" name="chip" maxLength={TEXT.number} inputMode="numeric" autoComplete="off" className="input min-h-12" /></div>
      <Button type="submit" disabled={finding} icon="search" className="max-sm:w-full sm:justify-self-start">{finding ? "Looking…" : "Find the owner"}</Button>
      <Said s={s} />
    </form>
  );
}
