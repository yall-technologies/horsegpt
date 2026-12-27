import "server-only";
import type { BarnScope } from "@/lib/barn-scope";
import { readProfile, type HorseProfile, type OwnBlanket } from "@/lib/blanket";
import { getTz } from "@core/config/tz";
import { barnOf } from "./barn";
import { db, savedError, type Saved } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";

// Blanket profiles and your own blankets. No new tables:
//   per-horse profile = care_records (area 'barn', kind 'blanket', details {profile: true, clipped, condition, age, shelter, runs, size_in}),
//     one record per horse, changed in place through care_record_patch (made through care_record_add the first time).
//   your blankets = equipment kind 'blanket' (the tack list), details {fill_g, waterproof, size_in, ...the tack fields}.
const SIGN_IN = { ok: false as const, error: "Sign in again to save." };
const isUuid = (s: string | null | undefined) => !!s && /^[0-9a-f-]{36}$/i.test(s);

export type SavedProfile = { horseId: string; profile: HorseProfile; recordId: string };

export async function listBlanketProfiles(): Promise<Loaded<SavedProfile>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<{ id: string; animal_id: string; details: Record<string, unknown> | null }>(
    sb.from("care_records").select("id,animal_id,details").eq("area_code", "barn").eq("kind", "blanket").order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(2000));
  const seen = new Set<string>();
  const rows: SavedProfile[] = [];
  for (const x of r.rows) {
    if (x.details?.profile !== true || seen.has(x.animal_id)) continue;
    seen.add(x.animal_id);
    rows.push({ horseId: x.animal_id, recordId: x.id, profile: readProfile(x.details) });
  }
  return { rows, state: r.state };
}

export async function saveBlanketProfile(horseId: string, p: HorseProfile, date: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  if (!isUuid(horseId)) return { ok: false, error: "Pick a horse." };
  const details = { profile: true, clipped: p.clipped, condition: p.condition, age: p.age, shelter: p.shelter, runs: p.runs, size_in: p.sizeIn ?? null };
  const have = await sb.from("care_records").select("id,details").eq("animal_id", horseId).eq("area_code", "barn").eq("kind", "blanket").order("created_at", { ascending: false }).limit(50);
  if (have.error) return savedError(have.error, "saveBlanketProfile find");
  const mine = (have.data ?? []).find((x) => (x.details as { profile?: boolean } | null)?.profile === true);
  if (mine) {
    const { error } = await sb.rpc("care_record_patch", { p_id: mine.id, p_patch: details });
    return error ? savedError(error, "saveBlanketProfile patch") : { ok: true, id: String(mine.id) };
  }
  const { data, error } = await sb.rpc("care_record_add", { p_animal: horseId, p_area: "barn", p_kind: "blanket", p_occurred_on: date, p_details: details, p_title: "Blanket profile", p_tz: await getTz() });
  const id = (data as { record_id?: string } | null)?.record_id;
  return error || !id ? savedError(error, "saveBlanketProfile add") : { ok: true, id };
}

const num = (v: unknown) => { const n = Number(v); return v == null || v === "" || !Number.isFinite(n) ? null : n; };

export async function listOwnBlankets(scope: BarnScope | null = null): Promise<Loaded<OwnBlanket>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<{ id: string; name: string; animal_id: string | null; details: Record<string, unknown> | null; barn_id: string | null }>(
    sb.from("equipment").select("id,name,animal_id,details,barn_id").eq("kind", "blanket").order("name").limit(500));
  return { rows: r.rows.filter((x) => !scope || scope.ours(x.barn_id)).map((x) => ({
    id: x.id, name: x.name, horseId: x.animal_id,
    fillG: num(x.details?.fill_g), waterproof: typeof x.details?.waterproof === "boolean" ? x.details.waterproof : null,
    sizeIn: num(x.details?.size_in) ?? num(x.details?.size),
  })), state: r.state };
}

export async function saveBlanket(id: string | null, v: { name: string; fillG: number | null; waterproof: boolean; sizeIn: number | null; horseId: string | null }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  let keep: Record<string, unknown> = {};
  if (id) {
    const cur = await sb.from("equipment").select("details").eq("id", id).maybeSingle();
    if (cur.error) return savedError(cur.error, "saveBlanket read");
    keep = (cur.data?.details as Record<string, unknown> | null) ?? {};
  }
  const details = { ...keep, fill_g: v.fillG, waterproof: v.waterproof, size_in: v.sizeIn, ...(v.sizeIn != null ? { size: String(v.sizeIn) } : {}) };
  const at = new Date().toISOString();
  const q = id
    ? sb.from("equipment").update({ name: v.name, animal_id: v.horseId, details, updated_at: at }).eq("id", id).select("id")
    : sb.from("equipment").insert({ barn_id: await barnOf(), kind: "blanket", name: v.name, animal_id: v.horseId, details }).select("id").single();
  const { data, error } = await q;
  if (error) return savedError(error, "saveBlanket");
  const row = Array.isArray(data) ? data[0] : data;
  return { ok: true, id: String((row as { id?: string } | null)?.id ?? id ?? "") };
}
