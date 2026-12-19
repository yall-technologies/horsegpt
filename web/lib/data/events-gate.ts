import "server-only";
import { db } from "@core/data/db";
import type { Entry } from "./events-types";

// ---------- Gate pass ----------

export type GatePass = { entry: Entry & { class_name: string }; event: { name: string; slug: string; starts_on: string; ends_on: string | null; venue: string | null; timezone: string | null } };
export async function gatePasses(slug: string): Promise<{ rows: GatePass[]; failed: boolean; found: boolean }> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false, found: false };
  const ev = await sb.from("events").select("id,name,slug,starts_on,ends_on,venue,timezone").eq("slug", slug).maybeSingle();
  if (ev.error) return { rows: [], failed: true, found: false };
  if (!ev.data) return { rows: [], failed: false, found: false };
  const { data, error } = await sb.from("entries")
    .select("id,class_id,animal_id,horse_name,rider_name,status,fee_cents,back_number,draw_position,ride_at,start_pref,notes,created_at,classes(name,sort),animals(name)")
    .eq("event_id", ev.data.id).eq("entrant_id", userId).not("status", "in", "(scratched,cancelled)").order("created_at").limit(50);
  if (error) return { rows: [], failed: true, found: true };
  type Row = Entry & { classes: { name: string } | null; animals: { name: string } | null };
  return {
    found: true, failed: false,
    rows: ((data ?? []) as unknown as Row[]).map(({ classes, animals, ...e }) => ({ entry: { ...e, horse_name: e.horse_name ?? animals?.name ?? null, fee_cents: Number(e.fee_cents), class_name: classes?.name ?? "Class" }, event: ev.data as GatePass["event"] })),
  };
}
