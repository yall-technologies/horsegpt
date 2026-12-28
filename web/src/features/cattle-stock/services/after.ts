import "server-only";
import { revalidatePath } from "next/cache";
import type { Saved } from "@core/data/db";
import { say, type FormResult } from "../domain/form";

/** Says how a save went and reads the stock pages again. */
export function after<T>(r: Saved<T>, message: string | ((got: T) => string), undo?: string): FormResult {
  if (!r.ok) return say(false, r.error);
  revalidatePath("/stock", "layout");
  return say(true, typeof message === "string" ? message : message(r.id), undo);
}
