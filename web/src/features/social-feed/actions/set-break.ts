"use server";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, told } from "../data/form";

export async function setBreak(_: ActionResult, form: FormData): Promise<ActionResult> {
  const minutes = Math.max(0, Math.round(Number(field(form, "minutes")) || 0));
  return told(await send("break_set", { p_minutes: minutes }), minutes ? `We'll remind you after ${minutes} minutes.` : "No reminder.", () => revalidatePath("/feed", "layout"));
}
