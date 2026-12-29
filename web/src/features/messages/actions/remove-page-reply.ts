"use server";
import { revalidatePath } from "next/cache";
import { ask } from "../services/ask";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

const fresh = () => revalidatePath("/messages", "layout");

export async function removePageReply(f: FormData) {
  await ask("page_reply_remove", { p_id: text(f, "id") });
  fresh();
}
