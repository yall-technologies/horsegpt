import "server-only";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";

// Connections: barn cameras (horsegpt.barn_cameras), calendar feed links (horsegpt.calendar_feeds via
// calendar_feed_create / calendar_feed_revoke), and imports into training_logs, animals and care_records.

// ---- barn cameras --------------------------------------------------------------------------------
export type CameraKind = "hls" | "mjpeg" | "image" | "page";
export type Camera = { id: string; mine: boolean; name: string; streamUrl: string; kind: CameraKind; barnId: string | null; animalId: string | null; createdAt: string };
type CamRow = { id: string; created_by: string; name: string; stream_url: string; kind: CameraKind; barn_id: string | null; animal_id: string | null; created_at: string };
const CAM_COLS = "id,created_by,name,stream_url,kind,barn_id,animal_id,created_at";
const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const toCam = (r: CamRow, me: string | null): Camera => ({
  id: r.id, mine: r.created_by === me, name: r.name, streamUrl: r.stream_url, kind: r.kind, barnId: r.barn_id, animalId: r.animal_id, createdAt: r.created_at,
});

export async function listCameras(): Promise<Loaded<Camera>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("barn_cameras").select(CAM_COLS).order("name").limit(100);
  const out = loaded((data ?? []) as CamRow[], error, "listCameras");
  return { rows: out.rows.map((r) => toCam(r, userId)), failed: out.failed };
}

export async function getCamera(id: string): Promise<Camera | null> {
  if (!isId(id)) return null;
  const { sb, userId } = await db();
  const { data } = await sb.from("barn_cameras").select(CAM_COLS).eq("id", id).maybeSingle();
  return data ? toCam(data as CamRow, userId) : null;
}

export async function addCamera(c: { name: string; streamUrl: string; kind: CameraKind; barnId: string | null; animalId: string | null }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("barn_cameras").insert({
    created_by: userId, name: c.name, stream_url: c.streamUrl, kind: c.kind, barn_id: c.barnId, animal_id: c.animalId,
  }).select("id").single();
  if (error || !data) return savedError(error, "addCamera");
  return { ok: true, id: (data as { id: string }).id };
}

export async function removeCamera(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId || !isId(id)) return { ok: false, error: "Sign in again." };
  const { data, error } = await sb.from("barn_cameras").delete().eq("id", id).select("id");
  if (error) return savedError(error, "removeCamera");
  if (!data?.length) return { ok: false, error: "Only the person who added it, or the barn's manager, can remove it." };
  return { ok: true, id };
}

/** The member's barns (farm pages they own), for "which barn is this camera in". */
export async function myBarns(): Promise<{ id: string; name: string }[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data } = await sb.from("profiles").select("id,name").eq("owner_id", userId).eq("kind", "farm").order("name").limit(50);
  return (data ?? []) as { id: string; name: string }[];
}

// ---- calendar feed links -------------------------------------------------------------------------
export type Feed = { id: string; label: string | null; createdAt: string; lastUsedAt: string | null };
export async function listFeeds(): Promise<Loaded<Feed>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("calendar_feeds").select("id,label,created_at,last_used_at")
    .eq("user_id", userId).is("revoked_at", null).order("created_at", { ascending: false }).limit(20);
  const out = loaded((data ?? []) as { id: string; label: string | null; created_at: string; last_used_at: string | null }[], error, "listFeeds");
  return { rows: out.rows.map((r) => ({ id: r.id, label: r.label, createdAt: r.created_at, lastUsedAt: r.last_used_at })), failed: out.failed };
}

/** Makes a new private calendar link. The token is shown once; only its fingerprint is stored. */
export async function createFeed(label: string): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const { data, error } = await sb.rpc("calendar_feed_create", { p_label: label || null });
  if (error && /HG_FEED_LIMIT/.test(error.message ?? "")) return { ok: false, error: "You have 10 calendar links already. Turn one off first." };
  if (error || typeof data !== "string") return savedError(error, "createFeed");
  return { ok: true, token: data };
}

export async function revokeFeed(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId || !isId(id)) return { ok: false, error: "Sign in again." };
  const { error } = await sb.rpc("calendar_feed_revoke", { p_id: id });
  if (error) return savedError(error, "revokeFeed");
  return { ok: true, id };
}

// ---- imports ---------------------------------------------------------------------------------------
export type NewLog = {
  animalId: string | null; onDate: string; minutes: number | null; distanceM: number | null; avgSpeedMps: number | null;
  what: string | null; notes: string | null; route: unknown | null; kind: "ride" | "trail";
};
export async function importLogs(rows: NewLog[]): Promise<{ ok: true; ids: string[] } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  if (!rows.length) return { ok: true, ids: [] };
  const { data, error } = await sb.from("training_logs").insert(rows.map((r) => ({
    rider_id: userId, animal_id: r.animalId, kind: r.kind, on_date: r.onDate, minutes: r.minutes, distance_m: r.distanceM,
    avg_speed_mps: r.avgSpeedMps, what: r.what, notes: r.notes, route: r.route, source: "import",
  }))).select("id");
  if (error || !data) return savedError(error, "importLogs");
  return { ok: true, ids: (data as { id: string }[]).map((d) => d.id) };
}

export type ImportedRide = { id: string; onDate: string; minutes: number | null; distanceM: number | null; what: string | null; animalId: string | null; points: number; route: [number, number][] };
export async function recentImports(limit = 10): Promise<Loaded<ImportedRide>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("training_logs").select("id,on_date,minutes,distance_m,what,animal_id,route")
    .eq("rider_id", userId).eq("source", "import").order("created_at", { ascending: false }).limit(limit);
  const out = loaded((data ?? []) as { id: string; on_date: string; minutes: number | null; distance_m: number | null; what: string | null; animal_id: string | null; route: { coordinates?: number[][] } | null }[], error, "recentImports");
  return {
    failed: out.failed,
    rows: out.rows.map((r) => {
      const c = Array.isArray(r.route?.coordinates) ? r.route!.coordinates! : [];
      const step = Math.max(1, Math.ceil(c.length / 300));
      return {
        id: r.id, onDate: r.on_date, minutes: r.minutes, distanceM: r.distance_m === null ? null : Number(r.distance_m), what: r.what, animalId: r.animal_id,
        points: c.length, route: c.filter((_, i) => i % step === 0 || i === c.length - 1).map((p) => [Number(p[0]), Number(p[1])] as [number, number]),
      };
    }),
  };
}

export type NewHorse = { name: string; barnName: string | null; breed: string | null; sex: string | null; color: string | null; foalYear: number | null };
/** Adds horses to the member's own list (the same animals insert the Horses screen uses). */
export async function importHorses(rows: NewHorse[]): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  if (!rows.length) return { ok: true, count: 0 };
  const { data, error } = await sb.from("animals").insert(rows.map((h) => ({
    owner_id: userId, name: h.name, barn_name: h.barnName, breed: h.breed, sex: h.sex, color: h.color, foal_year: h.foalYear,
  }))).select("id");
  if (error || !data) return savedError(error, "importHorses");
  return { ok: true, count: data.length };
}

export type NewHealth = { animalId: string; areaCode: string; kind: string; date: string; title: string; details: string | null };
/** Adds health records (horsegpt.care_records). */
export async function importHealth(rows: NewHealth[]): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  if (!rows.length) return { ok: true, count: 0 };
  const { data, error } = await sb.from("care_records").insert(rows.map((r) => ({
    created_by: userId, animal_id: r.animalId, area_code: r.areaCode, kind: r.kind, occurred_on: r.date, title: r.title,
    details: r.details ? { notes: r.details, imported: true } : { imported: true },
  }))).select("id");
  if (error || !data) return savedError(error, "importHealth");
  return { ok: true, count: data.length };
}

export type RecordKind = { kind: string; areaCode: string; name: string };
export async function careKinds(): Promise<RecordKind[]> {
  const { sb } = await db();
  const { data } = await sb.from("care_record_kinds").select("kind,area_code,name").limit(300);
  return ((data ?? []) as { kind: string; area_code: string; name: string }[]).map((k) => ({ kind: k.kind, areaCode: k.area_code, name: k.name }));
}
