"use server";
import { revalidatePath } from "next/cache";
import { ask } from "../services/ask";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

const fresh = () => revalidatePath("/messages", "layout");

export async function removePageUpdate(f: FormData) {
  await ask("page_update_remove", { p_id: text(f, "id") });
  fresh();
}
