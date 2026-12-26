import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { fail, ok, why, type Klass, type Res } from "./producer-shared";
import { stripLocation } from "@core/photos/strip-location";

// ---------- Writes on event parts (row security checks the runner) ----------

type Table = "classes" | "class_divisions" | "event_extras" | "event_schedule" | "event_sponsors" | "volunteer_shifts" | "event_sanctions" | "entries" | "stall_bookings";

export async function insertRow(table: Table, row: Record<string, unknown>, what: string): Promise<Res<string>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from(table).insert(row).select("id").single();
  return error ? fail(error, what) : ok((data as { id: string }).id);
}
export async function updateRow(table: Table, id: string, patch: Record<string, unknown>, what: string, eventId?: string): Promise<Res<null>> {
  const sb = await supabaseServer();
  let q = sb.from(table).update(patch).eq("id", id);
  if (eventId && table !== "class_divisions") q = q.eq("event_id", eventId);
  const { data, error } = await q.select("id");
  if (error) return fail(error, what);
  return data?.length ? ok(null) : { ok: false, error: "Only this event's office can change that." };
}
export async function deleteRow(table: Table, id: string, eventId: string, what: string): Promise<Res<null>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from(table).delete().eq("id", id).eq("event_id", eventId).select("id");
  if (error) return fail(error, what);
  return data?.length ? ok(null) : { ok: false, error: "Only this event's office can remove that." };
}

export async function addStaff(eventId: string, handle: string, role: string): Promise<Res<string>> {
  const sb = await supabaseServer();
  const { data: uid } = await sb.rpc("member_by_handle", { p_handle: handle });
  if (!uid) return { ok: false, error: "We couldn't find that person. Search for them by name again." };
  const { error } = await sb.from("event_staff").insert({ event_id: eventId, user_id: uid as string, role });
  return error ? fail(error, "The staff member") : ok(uid as string);
}
export async function removeStaff(eventId: string, userId: string, role: string): Promise<Res<null>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("event_staff").delete().eq("event_id", eventId).eq("user_id", userId).eq("role", role).select("user_id");
  if (error) return fail(error, "The staff member");
  return data?.length ? ok(null) : { ok: false, error: "Only the event's owner can remove staff." };
}

export async function addLedger(row: { event_id: string; kind: string; amount_cents: number; payer_name: string | null; note: string | null; client_uuid: string; entry_id?: string | null }): Promise<Res<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.from("office_ledger").insert({ ...row, device_id: "web" });
  if (error?.code === "23505") return ok(null); // the same line sent twice (offline resend): already saved
  return error ? fail(error, "The money line") : ok(null);
}

export async function postArenaStatus(eventId: string, status: string, note: string | null, classId: string | null): Promise<Res<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("event_set_arena_status", { p_event: eventId, p_status: status, p_note: note, p_class: classId });
  return error ? fail(error, "The arena status") : ok(null);
}
export async function postUpdate(eventId: string, kind: "up_next" | "message" | "results_posted", message: string, classId: string | null): Promise<Res<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.from("event_updates").insert({ event_id: eventId, kind, message, class_id: classId });
  return error ? fail(error, "The update") : ok(null);
}

export async function drawClass(classId: string, opts: { gap: number; secondsPerRun: number | null; dragEvery: number | null; dragMinutes: number }): Promise<Res<number>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("producer_draw_class", {
    p_class: classId, p_min_gap: opts.gap, p_seconds_per_run: opts.secondsPerRun, p_drag_every: opts.dragEvery, p_drag_minutes: opts.dragMinutes,
  });
  return error ? fail(error, "The draw") : ok(Number(data ?? 0));
}

export async function saveRun(entryId: string, run: { time: number | null; timeText: string | null; code: string | null; score: number | null; clientUuid: string }): Promise<Res<string>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("office_save_run", {
    p_entry: entryId, p_time_seconds: run.time, p_time_text: run.timeText, p_no_time_code: run.code, p_score: run.score,
    p_points: null, p_client_uuid: run.clientUuid, p_device: "web-scorer",
  });
  return error ? fail(error, "The run") : ok(String(data));
}

/** Works out divisions, places and money. A class with its split typed by hand saves that split first; a payout rule does it in the database. */
export async function finalizeClass(k: Klass, divisionPcts: number[], placePcts: number[], official: boolean): Promise<Res<number>> {
  const sb = await supabaseServer();
  if (k.payout_by !== "rule") {
      const purse = await classPurse(k.id);
    if (!purse) return { ok: false, error: "The purse couldn't be worked out. Try again." };
    const shares = divisionPcts.map((p) => Math.floor((purse.purse_cents * p) / 100));
    shares[0] = (shares[0] ?? 0) + (purse.purse_cents - shares.reduce((a, b) => a + b, 0));
    const rows = divisionPcts.map((_, i) => ({ class_id: k.id, division: `${i + 1}D`, sort: i + 1, purse_cents: shares[i], payout_pcts: placePcts }));
    const up = await sb.from("class_divisions").upsert(rows, { onConflict: "class_id,division" });
    if (up.error) return fail(up.error, "The payout plan");
  }
  const { data, error } = await sb.rpc("class_finalize", { p_class: k.id, p_official: official });
  return error ? fail(error, "Placings") : ok(Number(data ?? 0));
}

export async function payoutCalc(entries: number, fee: number, office: number, added: number, payback: number) {
  const sb = await supabaseServer();
  const [calc, rule] = await Promise.all([
    sb.rpc("payout_calc", { p_entries: entries, p_fee_cents: fee, p_office_fee_cents: office, p_added_cents: added, p_payback_pct: payback }),
    fee > 0 ? sb.rpc("payout_rule_ok_nbha", { p_jackpot_pct: (100 * (fee - Math.min(office, fee))) / fee, p_office_pct: (100 * Math.min(office, fee)) / fee, p_added_cents: added }) : Promise.resolve({ data: null, error: null }),
  ]);
  if (calc.error) return { ok: false as const, error: why(calc.error, "The calculator") };
  const row = ((calc.data ?? []) as { gross_cents: number; office_cents: number; purse_cents: number }[])[0];
  return { ok: true as const, data: { ...row, nbha: rule.data as boolean | null } };
}

export async function divisionCutoffs(fastest: number, divisions: number, split: number) {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("d_cutoffs", { p_fastest: fastest, p_divisions: divisions, p_split: split });
  return (data ?? []) as { division: string; starts_at_seconds: number }[];
}

/** Uploads an image (flyer, venue map) to the member's own folder in the private "photos" bucket. */
export async function storeEventImage(userId: string, eventId: string, kind: "flyer" | "map", file: File): Promise<Res<string>> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return { ok: false, error: "Use a JPG, PNG or WebP picture." };
  if (file.size > 5 * 1024 * 1024) return { ok: false, error: "Pictures can be up to 5 MB." };
  const sb = await supabaseServer();
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${userId}/events/${eventId}/${kind}-${Date.now()}.${ext}`;
  const { error } = await sb.storage.from("photos").upload(path, stripLocation(new Uint8Array(await file.arrayBuffer())).bytes, { contentType: file.type, upsert: false });
  return error ? { ok: false, error: "The picture didn't upload. Try again." } : ok(path);
}

export async function signedImage(path: string | null): Promise<string | null> {
  if (!path) return null;
  const sb = await supabaseServer();
  const { data } = await sb.storage.from("photos").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

/** Gate Coggins check: latest Coggins per live entry of this event (horsegpt.gate_coggins, event staff only). */
export type GateCogginsRow = { entry_id: string; tested_on: string; expires_on: string; result: string | null };
export async function gateCogginsFor(eventId: string): Promise<{ byEntry: Map<string, GateCogginsRow>; failed: boolean }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("gate_coggins", { p_event: eventId });
  if (error) console.error("[producer] gate_coggins:", error.message);
  return { byEntry: new Map(((data ?? []) as GateCogginsRow[]).map((r) => [r.entry_id, r])), failed: Boolean(error) };
}

export type Purse = { entries: number; gross_cents: number; office_cents: number; added_cents: number; purse_cents: number; nbha_rule_ok: boolean | null };
export async function classPurse(classId: string): Promise<Purse | null> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("class_purse", { p_class: classId });
  return ((data ?? []) as Purse[])[0] ?? null;
}
