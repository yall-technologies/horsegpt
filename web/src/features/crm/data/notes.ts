import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

export type Note = { id: string; kind: string; body: string; created_at: string };

export async function personNotes(person: string) {
  const { sb } = await db();
  return loadRows<Note>(sb.from("crm_notes").select("id,kind,body,created_at").eq("person_id", person).order("created_at", { ascending: false }));
}
