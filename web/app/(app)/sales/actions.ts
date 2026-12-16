"use server";
import { revalidatePath } from "next/cache";
import { deleteSaleNote, saveSaleNote } from "@/lib/data/sales";

export type NoteState = { ok: boolean; message: string; rating?: number | null; note?: string } | null;

// Saves my private note and 1-5 rating on one catalog lot (horsegpt.sale_notes, only I can read it).
export async function saveNoteAction(_: NoteState, f: FormData): Promise<NoteState> {
  const sale = String(f.get("sale") ?? "").trim().slice(0, 160);
  const lot = String(f.get("lot") ?? "").trim().slice(0, 20);
  const horse = String(f.get("horse") ?? "").trim().slice(0, 120);
  const note = String(f.get("note") ?? "").trim().slice(0, 2000);
  const r = Number(f.get("rating"));
  const rating = Number.isInteger(r) && r >= 1 && r <= 5 ? r : null;
  if (!sale || !lot) return { ok: false, message: "That lot wasn't found." };
  if (!note && !rating) return { ok: false, message: "Add a note or a rating first." };
  const res = await saveSaleNote({ sale_name: sale, lot, horse_name: horse, rating, note });
  if (!res.ok) return { ok: false, message: res.error };
  revalidatePath(`/sales/catalogs/${encodeURIComponent(sale)}`);
  return { ok: true, message: "Note saved. Only you can see it.", rating, note: note || (rating ? `Rated ${rating} of 5` : "") };
}

export async function deleteNoteAction(_: NoteState, f: FormData): Promise<NoteState> {
  const id = String(f.get("id") ?? "");
  const sale = String(f.get("sale") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, message: "That note wasn't found." };
  const res = await deleteSaleNote(id);
  if (!res.ok) return { ok: false, message: res.error };
  revalidatePath(`/sales/catalogs/${encodeURIComponent(sale)}`);
  return { ok: true, message: "Note deleted." };
}
