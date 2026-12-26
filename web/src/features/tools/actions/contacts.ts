"use server";
import { revalidatePath } from "next/cache";
import { removeContact, saveContact } from "../data/contacts";
import { LONGEST, idIn, str, type ToolResult } from "./shared";

const PHONE = /^[0-9+() .-]{7,25}$/;
const FEWEST_DIGITS = 7;

export async function saveContactAction(_: ToolResult, f: FormData): Promise<ToolResult> {
  const id = idIn(f);
  const name = str(f, "name", LONGEST.name);
  const phone = str(f, "phone", LONGEST.phone);
  const relation = str(f, "relation", LONGEST.relation) || null;
  if (!name) return { ok: false, message: "Type the person's name." };
  if (!PHONE.test(phone) || (phone.match(/\d/g) ?? []).length < FEWEST_DIGITS) return { ok: false, message: "Type a phone number with at least 7 digits, for example 555-123-4567." };
  const r = await saveContact({ id, name, phone, relation });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/tools/emergency");
  revalidatePath("/tools/stall-card", "layout");
  return { ok: true, message: `${id ? "Updated" : "Added"} ${name}.` };
}

export async function removeContactAction(f: FormData): Promise<void> {
  const id = idIn(f);
  if (id) await removeContact(id);
  revalidatePath("/tools/emergency");
}
