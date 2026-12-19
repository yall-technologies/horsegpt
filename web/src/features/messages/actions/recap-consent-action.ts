"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { recapTool } from "../services/recap-tool";

// "Recap this call": yes or no. A recap is made only when everyone on the call says yes.
export async function recapConsentAction(form: FormData) {
  const id = String(form.get("call") ?? "");
  if (!isUuid(id)) return;
  await recapTool(form.get("yes") === "1" ? "yes" : "no", id);
  revalidatePath(`/messages/call/${id}`);
}
