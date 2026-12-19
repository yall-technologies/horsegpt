"use server";
import { revalidatePath } from "next/cache";
import type { FormState } from "../domain/form-state";
import { isUuid } from "../domain/is-uuid";
import { makeCallRecap } from "../services/make-call-recap";

// "Make the recap" after the call.
export async function makeRecapAction(_: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("call") ?? "");
  if (!isUuid(id)) return { error: "Reload the page and try again." };
  const r = await makeCallRecap(id);
  if (!r.ok) return { error: r.error };
  revalidatePath(`/messages/call/${id}/recap`);
  return { done: true };
}
