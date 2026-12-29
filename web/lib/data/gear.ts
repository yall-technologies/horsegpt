import "server-only";
import { readDetails, writeDetails, vehicleDueDates, isVehicle, type GearDetails } from "@/lib/tack-extra";
import { zonedToUtc } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import type { BarnScope } from "@/lib/barn-scope";
import { workBarn } from "./work-barn";
import { db, savedError, type Saved } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";

// Tack, blankets, trailers, trucks and tools. Table: horsegpt.equipment (kind, name, serial, details jsonb, photo_paths text[], animal_id, notes).
// details (see lib/tack-extra.ts): brand, size, fit, fit_on, value, purchased_on, condition, cleaned_on, checked_on, repairs[], lent{to,on,due},
// service_due, registration_due, vin, mileage; blankets: fill_g (grams of fill) and waterproof (true/false), which the blanket advice reads.
// Truck and trailer dates also become calendar items (calendar_events.equipment_id, source_table 'equipment') so they reach Due soon,
// the reminder emails and the phone calendar link.
// Photos: the private storage bucket "care-files", path user/<user id>/gear-<item>-<time>.jpg, paths kept in photo_paths.

export { GEAR_KINDS, GEAR_LABEL, type Gear } from "./gear-shared";
import type { Gear } from "./gear-shared";

import { need } from "../../src/core/data/need.ts";
import { stripLocation } from "@core/photos/strip-location";
type Row = { id: string; name: string; kind: string; serial: string | null; animal_id: string | null; notes: string | null; photo_paths: string[] | null; details: unknown; barn_id: string | null };
const COLS = "id,name,kind,serial,animal_id,notes,photo_paths,details,barn_id";
const toGear = (r: Row): Gear => ({ id: r.id, name: r.name, kind: r.kind, serial: r.serial, animalId: r.animal_id, notes: r.notes, photos: r.photo_paths ?? [], details: readDetails(r.details), raw: r.details });

/** Everything the member can see; with a scope, only what belongs to that barn. */
export async function listGear(scope: BarnScope | null = null): Promise<Loaded<Gear>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<Row>(sb.from("equipment").select(COLS).order("name").limit(1000));
  return { rows: r.rows.filter((g) => !scope || scope.ours(g.barn_id)).map(toGear), state: r.state };
}

/** Signed links for each photo (an hour). */
export async function photoLinks(paths: string[]): Promise<Map<string, string>> {
  const list = [...new Set(paths)].slice(0, 200);
  if (!list.length) return new Map();
  try {
    const { sb } = await db();
    const { data } = await sb.storage.from("care-files").createSignedUrls(list, 3600);
    return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string]));
  } catch { return new Map(); }
}

export type GearIn = { name: string; kind: string; serial: string | null; animalId: string | null; notes: string | null; details: GearDetails };

export async function saveGear(id: string | null, v: GearIn): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const at = new Date().toISOString();
  let savedId = id ?? "";
  if (id) {
    const cur = await sb.from("equipment").select("details").eq("id", id).maybeSingle();
    if (cur.error) return savedError(cur.error, "saveGear read");
    const details = writeDetails((cur.data as { details: unknown } | null)?.details, v.details, v.kind);
    const { data, error } = await sb.from("equipment").update({ name: v.name, kind: v.kind, serial: v.serial, animal_id: v.animalId, details, notes: v.notes, updated_at: at }).eq("id", id).select("id");
    if (error) return savedError(error, "saveGear");
    if (!data?.length) return { ok: false, error: "That item isn't on your list any more." };
  } else {
    const barn = (await workBarn())?.id ?? null;
    const { data, error } = await sb.from("equipment").insert({ barn_id: barn, name: v.name, kind: v.kind, serial: v.serial, animal_id: v.animalId, details: writeDetails({}, v.details, v.kind), notes: v.notes }).select("id").single();
    if (error || !data) return savedError(error, "saveGear");
    savedId = (data as { id: string }).id;
  }
  await syncVehicleDates(savedId, v.name, v.kind, v.details);
  return { ok: true, id: savedId };
}

/** Merge a few details (cleaned today, lent out, a repair) without touching the rest. */
export async function patchGear(id: string, kind: string, patch: GearDetails & { lent?: GearDetails["lent"] }, nullKeys: (keyof GearDetails)[] = []): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const cur = await sb.from("equipment").select("details,name").eq("id", id).maybeSingle();
  if (cur.error || !cur.data) return savedError(cur.error, "patchGear");
  const old = readDetails((cur.data as { details: unknown }).details);
  const merged: GearDetails = { ...old, ...patch };
  for (const k of nullKeys) delete merged[k];
  const details = writeDetails((cur.data as { details: unknown }).details, merged, kind);
  const { error } = await sb.from("equipment").update({ details, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return savedError(error, "patchGear");
  await syncVehicleDates(id, (cur.data as { name: string }).name, kind, merged);
  return { ok: true, id };
}

export async function deleteGear(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data } = await sb.from("equipment").select("photo_paths").eq("id", id).maybeSingle();
  const { error } = await sb.from("equipment").delete().eq("id", id);
  if (error) return savedError(error, "deleteGear");
  const paths = (data as { photo_paths: string[] | null } | null)?.photo_paths ?? [];
  if (paths.length) await sb.storage.from("care-files").remove(paths).catch(() => null);
  return { ok: true, id };
}

export async function addPhoto(id: string, file: File): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  if (!/^image\/(jpeg|png|webp|heic)$/.test(file.type)) return { ok: false, error: "Send a photo (JPEG, PNG or WebP)." };
  if (file.size > 3_000_000) return { ok: false, error: "That photo is too big. Try a smaller one." };
  const cur = await sb.from("equipment").select("photo_paths").eq("id", id).maybeSingle();
  if (cur.error || !cur.data) return { ok: false, error: "That item isn't on your list any more." };
  const have = (cur.data as { photo_paths: string[] | null }).photo_paths ?? [];
  if (have.length >= 6) return { ok: false, error: "Six photos is the most for one item. Remove one first." };
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : file.type === "image/heic" ? "heic" : "jpg";
  const path = `user/${userId}/gear-${id.slice(0, 8)}-${Date.now()}.${ext}`;
  const up = await sb.storage.from("care-files").upload(path, stripLocation(new Uint8Array(await file.arrayBuffer())).bytes, { contentType: file.type, upsert: false });
  if (up.error) return { ok: false, error: /not found/i.test(up.error.message) ? "Photo storage isn't switched on yet." : "The photo didn't upload. Check your signal and try again." };
  const { error } = await sb.from("equipment").update({ photo_paths: [...have, path], updated_at: new Date().toISOString() }).eq("id", id);
  if (error) { await sb.storage.from("care-files").remove([path]).catch(() => null); return savedError(error, "addPhoto"); }
  return { ok: true, id: path };
}

export async function removePhoto(id: string, path: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const cur = await sb.from("equipment").select("photo_paths").eq("id", id).maybeSingle();
  const have = (cur.data as { photo_paths: string[] | null } | null)?.photo_paths ?? [];
  if (!have.includes(path)) return { ok: true, id };
  const { error } = await sb.from("equipment").update({ photo_paths: have.filter((p) => p !== path), updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return savedError(error, "removePhoto");
  await sb.storage.from("care-files").remove([path]).catch(() => null);
  return { ok: true, id };
}

/** Truck and trailer dates -> calendar items (all-day, area barn), one open item per kind of date. */
async function syncVehicleDates(equipmentId: string, name: string, kind: string, d: GearDetails) {
  if (!isVehicle(kind)) return;
  const { sb, userId } = await db();
  if (!userId) return;
  const tz = await getTz();
  const want = new Map(vehicleDueDates(d).map((x) => [x.kind, x]));
  const have = await sb.from("calendar_events").select("id,kind,starts_at").eq("equipment_id", equipmentId).eq("source_table", "equipment").eq("status", "open");
  if (have.error) { console.error("[gear] sync read:", have.error.message); return; }
  const rows = (have.data ?? []) as { id: string; kind: string; starts_at: string }[];
  for (const k of ["service", "registration"] as const) {
    const w = want.get(k);
    const mine = rows.filter((r) => r.kind === k);
    if (!w) { if (mine.length) await sb.from("calendar_events").delete().in("id", mine.map((r) => r.id)); continue; }
    const startsAt = zonedToUtc(w.on, null, tz);
    if (mine.length) {
      await sb.from("calendar_events").update({ starts_at: startsAt, title: `${name}: ${w.title}`.slice(0, 200), tz }).eq("id", need(mine[0], "mine[0]").id);
      if (mine.length > 1) await sb.from("calendar_events").delete().in("id", mine.slice(1).map((r) => r.id));
    } else {
      const barn = (await workBarn())?.id ?? null;
      const ins = await sb.from("calendar_events").insert({ barn_id: barn, animal_id: null, area_code: "barn", kind: k, title: `${name}: ${w.title}`.slice(0, 200), starts_at: startsAt, all_day: true, tz,
        equipment_id: equipmentId, source_table: "equipment", source_id: equipmentId, visibility: "shared" }).select("id").single();
      if (ins.error) { console.error("[gear] sync insert:", ins.error.message); continue; }
      // A week and a day before, in the app.
      const id = (ins.data as { id: string }).id;
      await sb.rpc("calendar_set_reminders", { p_event: id, p_minutes: [10080, 1440], p_channel: "app" });
    }
  }
}
