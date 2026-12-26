"use server";
import { revalidatePath } from "next/cache";
import { ask } from "../services/ask";

export async function cancelLater(form: FormData) {
  await ask("msg_later_cancel", { p_id: String(form.get("id") ?? "") });
  revalidatePath("/messages", "layout");
}
