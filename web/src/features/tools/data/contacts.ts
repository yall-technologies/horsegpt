import "server-only";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import { SIGN_IN } from "./shared";

// Emergency contacts, through the lockbox functions.
export type Contact = { id: string; name: string; relation: string | null; phone: string; sort: number };
export async function listContacts(): Promise<Loaded<Contact>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc("emergency_contacts_list");
  return loaded((data ?? []) as Contact[], error, "listContacts");
}
export async function saveContact(c: { id?: string | null; name: string; phone: string; relation: string | null }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("emergency_contact_save", { p_name: c.name, p_phone: c.phone, p_relation: c.relation, p_id: c.id ?? null });
  if (error) {
    if (error.message?.includes("HG_LIMIT")) return { ok: false, error: "You have as many emergency contacts as you can keep. Remove one first." };
    if (error.message?.includes("HG_NOT_FOUND")) return { ok: false, error: "That contact isn't on your list any more." };
    return savedError(error, "saveContact");
  }
  return { ok: true, id: data as string };
}
export async function removeContact(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("emergency_contact_remove", { p_id: id });
  if (error) return savedError(error, "removeContact");
  return { ok: true, id };
}
