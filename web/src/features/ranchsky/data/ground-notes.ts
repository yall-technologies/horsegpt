import "server-only";
import type { Loaded } from "@core/data/db";
import { readRows, save } from "@features/travel-hauling/server";
import { isNoteKind, type GroundNote, type NoteRow } from "../domain/ground-log";

const SHOWN = 40, RAIN_LINES = 1000;
// Saving a Coggins writes this line here by itself. It says nothing about the ground, so the log leaves it out.
const NOT_A_NOTE = "Coggins cascade reached RanchSky";
type Row = { id: string; kind: string; noted_on: string; barn_label: string | null; note: string; rain_in: number | null };

/** The owner filter matters for admins, who can read everyone's rows. */
export async function groundNotes(): Promise<Loaded<GroundNote>> {
  const r = await readRows<Row>("groundNotes", (sb, me) => sb.from("ranchsky_notes").select("id,kind,noted_on,barn_label,note,rain_in")
    .eq("owner_id", me).eq("status", "active").neq("note", NOT_A_NOTE).order("noted_on", { ascending: false }).order("created_at", { ascending: false }).limit(SHOWN));
  return { failed: r.failed, rows: r.rows.map((x) => ({
    id: x.id, kind: isNoteKind(x.kind) ? x.kind : "other", day: x.noted_on, where: x.barn_label, note: x.note, inches: x.rain_in === null ? null : Number(x.rain_in),
  })) };
}
export async function rainSince(day: string): Promise<{ day: string; inches: number }[]> {
  const r = await readRows<{ noted_on: string; rain_in: number }>("rainSince", (sb, me) => sb.from("ranchsky_notes").select("noted_on,rain_in")
    .eq("owner_id", me).eq("status", "active").neq("kind", "snow").not("rain_in", "is", null).gte("noted_on", day).limit(RAIN_LINES));
  return r.rows.map((x) => ({ day: x.noted_on, inches: Number(x.rain_in) }));
}
export const addGroundNote = (n: NoteRow) => save("addGroundNote", (sb, me) => sb.from("ranchsky_notes").insert({ owner_id: me, ...n }).select("id"));
export const dropGroundNote = (id: string) => save("dropGroundNote", (sb, me) => sb.from("ranchsky_notes").delete().eq("id", id).eq("owner_id", me).select("id"));
