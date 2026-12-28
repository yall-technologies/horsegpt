"use server";
import { revalidatePath } from "next/cache";
import { removeContact } from "../data/contacts";
import { idIn, type ToolResult } from "../domain/form";

export async function removeContactAction(_: ToolResult, f: FormData): Promise<ToolResult> {
  const id = idIn(f);
  if (!id) return { ok: false, message: "That contact isn't on your list any more." };
  const r = await removeContact(id);
  revalidatePath("/tools/emergency");
  revalidatePath("/tools/stall-card", "layout");
  return r.ok ? { ok: true, message: "Contact removed." } : { ok: false, message: r.error };
}
