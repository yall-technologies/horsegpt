"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { checkinTool } from "../services/checkin-tool";

// "I'm OK" or Cancel on my Check In.
export async function checkinCloseAction(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return;
  await checkinTool(form.get("ok") === "1" ? "ok" : "cancel", id);
  revalidatePath(`/messages/checkin/${id}`);
  revalidatePath("/messages/checkin");
}
