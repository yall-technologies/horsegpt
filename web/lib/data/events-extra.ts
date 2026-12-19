import "server-only";
import { db } from "@core/data/db";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";
import { isLiveNow } from "@/lib/event-media";
import { matchRow, parseTiming, secondsText, type EntryForMatch } from "@/lib/timing-import";

// Event visit (tickets, visit info, venue map, saves), event video and timing-file imports. Server only.
// Tables (schema horsegpt), from supabase/migrations/20261216330000_horsegpt_events_extra.sql on top of the results backend:
//   events (existing), classes, event_schedule, entries, result_uploads, result_upload_rows (existing results path),
//   event_ticket_types, event_visit_info, venue_map_pins, event_saves, event_streams (new), bucket "event-media".
// Reads return { rows, state }: "missing" when the table isn't there yet (screens show "not switched on yet").

export type Saved<T = string> = { ok: true; id: T } | { ok: false; error: string };

export type EventRow = {
  id: string; owner_id: string; name: string; slug: string; kind: string; starts_on: string; ends_on: string | null; venue: string | null;
  city: string | null; state: string | null; status: string; about: string | null; venue_map_path: string | null; entries_close_at: string | null;
  contact: string | null; timezone: string | null;
};
const EVENT_COLS = "id,owner_id,name,slug,kind,starts_on,ends_on,venue,city,state,status,about,venue_map_path,entries_close_at,contact,timezone";

export type TicketType = { id: string; event_id: string; name: string; price_cents: number | null; sale: "link" | "stripe" | "gate" | "free"; buy_url: string | null; note: string | null; sort: number };
export type VisitInfo = { event_id: string; parking: string | null; food: string | null; gates: string | null; getting_there: string | null; accessibility: string | null };
export type Pin = { id: string; event_id: string; kind: string; label: string; x: number; y: number };
export type ScheduleItem = { id: string; starts_at: string; label: string; arena: string | null };
export type Stream = { id: string; event_id: string; class_id: string | null; day: string | null; title: string; kind: "live" | "replay"; url: string; starts_at: string | null; ends_at: string | null; is_live: boolean };
export type ClassRow = { id: string; name: string; status: string };

const words = (e: { message?: string; code?: string } | null): string => {
  const m = e?.message ?? "";
  if (isMissing(e)) return "This isn't switched on yet. Nothing was lost: try again later.";
  if (/HG_NOT_PRODUCER/.test(m)) return "Only approved producers can publish events. Ask to be a producer below, then publish.";
  if (/HG_RATE_LIMIT/.test(m)) return "That's the most for today. Try again tomorrow.";
  if (/HG_TOO_MANY/.test(m)) return "That map already has 80 pins.";
  if (/HG_NAME_NEEDED/.test(m)) return "Type your name to confirm the file.";
  if (/HG_ROWS_NEED_REVIEW/.test(m)) return "Some rows are flagged. Fix or remove them, then publish.";
  if (/HG_BAD_STATUS/.test(m)) return "That file is already published.";
  if (/HG_NOT_ALLOWED|row-level security|permission denied|42501/.test(m) || e?.code === "42501") return "You can't change this event.";
  if (/duplicate key/.test(m)) return "That's already saved.";
  if (/check constraint|violates/.test(m)) return "Something in the form isn't allowed. Check the values and try again.";
  return "That didn't save. Check your signal and try again.";
};
const fail = (e: { message?: string; code?: string } | null, where: string): { ok: false; error: string } => {
  if (!isMissing(e)) console.error(`[events data] ${where}:`, e?.message ?? e);
  return { ok: false, error: words(e) };
};

// ---------- events ----------

export async function getEvent(id: string): Promise<{ state: Loaded<EventRow>["state"]; event: EventRow | null; canRun: boolean; saved: boolean; me: string | null }> {
  const { sb, userId } = await db();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { state: "ok", event: null, canRun: false, saved: false, me: userId };
  const r = await loadRows<EventRow>(sb.from("events").select(EVENT_COLS).eq("id", id).maybeSingle());
  const event = r.rows[0] ?? null;
  if (!event) return { state: r.state, event: null, canRun: false, saved: false, me: userId };
  const [run, saves] = await Promise.all([
    event.owner_id === userId ? Promise.resolve({ data: true }) : sb.rpc("can_run_event", { p_event: id }),
    loadRows<{ event_id: string }>(sb.from("event_saves").select("event_id").eq("event_id", id).eq("user_id", userId ?? "")),
  ]);
  return { state: "ok", event, canRun: Boolean(run.data), saved: saves.rows.length > 0, me: userId };
}

export async function savedEvents(): Promise<Loaded<EventRow>> {
  const { sb, userId } = await db();
  const s = await loadRows<{ event_id: string }>(sb.from("event_saves").select("event_id").eq("user_id", userId ?? "").order("created_at", { ascending: false }).limit(50));
  if (s.state !== "ok" || !s.rows.length) return { rows: [], state: s.state };
  const ev = await loadRows<EventRow>(sb.from("events").select(EVENT_COLS).in("id", s.rows.map((x) => x.event_id)));
  const order = new Map(s.rows.map((x, i) => [x.event_id, i]));
  return { rows: ev.rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)), state: ev.state };
}

export async function myEvents(): Promise<Loaded<EventRow>> {
  const { sb, userId } = await db();
  return loadRows<EventRow>(sb.from("events").select(EVENT_COLS).eq("owner_id", userId ?? "").order("starts_on", { ascending: false }).limit(100));
}

export async function setSaved(eventId: string, on: boolean): Promise<Saved<boolean>> {
  const { sb, userId } = await db();
  const r = on
    ? await sb.from("event_saves").upsert({ event_id: eventId }, { onConflict: "event_id,user_id", ignoreDuplicates: true })
    : await sb.from("event_saves").delete().eq("event_id", eventId).eq("user_id", userId ?? "");
  return r.error ? fail(r.error, "save") : { ok: true, id: on };
}

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "event";

export type EventInput = { name: string; kind: string; startsOn: string; endsOn: string | null; venue: string | null; city: string | null; state: string | null; about: string | null; contact: string | null };

export async function createEvent(i: EventInput): Promise<Saved> {
  const { sb } = await db();
  const slug = `${slugify(i.name)}-${Math.random().toString(36).slice(2, 8)}`;
  const { data, error } = await sb.from("events").insert({
    name: i.name, slug, kind: i.kind, starts_on: i.startsOn, ends_on: i.endsOn, venue: i.venue, city: i.city, state: i.state, about: i.about, contact: i.contact,
  }).select("id").single();
  return error ? fail(error, "create event") : { ok: true, id: (data as { id: string }).id };
}

export async function updateEvent(id: string, i: EventInput): Promise<Saved> {
  const { sb } = await db();
  const { error, data } = await sb.from("events").update({
    name: i.name, kind: i.kind, starts_on: i.startsOn, ends_on: i.endsOn, venue: i.venue, city: i.city, state: i.state, about: i.about, contact: i.contact,
  }).eq("id", id).select("id");
  if (!error && !(data ?? []).length) return { ok: false, error: "You can't change this event." };
  return error ? fail(error, "update event") : { ok: true, id };
}

export async function setEventStatus(id: string, status: "draft" | "published"): Promise<Saved> {
  const { sb } = await db();
  const { error, data } = await sb.from("events").update({ status }).eq("id", id).select("id");
  if (!error && !(data ?? []).length) return { ok: false, error: "You can't change this event." };
  return error ? fail(error, "publish event") : { ok: true, id };
}

export async function applyProducer(org: string, about: string | null, website: string | null): Promise<Saved> {
  const { sb } = await db();
  const { error } = await sb.from("producer_applications").insert({ org_name: org, about, website });
  if (error && /duplicate key|one_pending/.test(error.message ?? "")) return { ok: false, error: "You already asked. Staff will look at it soon." };
  return error ? fail(error, "producer apply") : { ok: true, id: "sent" };
}

export async function producerStatus(): Promise<"approved" | "pending" | "none" | "missing"> {
  const { sb, userId } = await db();
  const r = await loadRows<{ status: string }>(sb.from("producer_applications").select("status").eq("user_id", userId ?? "").order("created_at", { ascending: false }).limit(5));
  if (r.state === "missing") return "missing";
  if (r.rows.some((x) => x.status === "approved")) return "approved";
  if (r.rows.some((x) => x.status === "pending")) return "pending";
  return "none";
}

// ---------- visit ----------

export async function visitBundle(eventId: string, mapPath: string | null) {
  const { sb } = await db();
  const [tickets, info, pins, schedule, map] = await Promise.all([
    loadRows<TicketType>(sb.from("event_ticket_types").select("id,event_id,name,price_cents,sale,buy_url,note,sort").eq("event_id", eventId).order("sort").order("created_at")),
    loadRows<VisitInfo>(sb.from("event_visit_info").select("event_id,parking,food,gates,getting_there,accessibility").eq("event_id", eventId)),
    loadRows<Pin>(sb.from("venue_map_pins").select("id,event_id,kind,label,x,y").eq("event_id", eventId).order("created_at")),
    loadRows<ScheduleItem>(sb.from("event_schedule").select("id,starts_at,label,arena").eq("event_id", eventId).order("starts_at").limit(200)),
    mapPath ? sb.storage.from("event-media").createSignedUrl(mapPath, 3600).then((r) => r.data?.signedUrl ?? null, () => null) : Promise.resolve(null),
  ]);
  return { tickets, info: info.rows[0] ?? null, infoState: info.state, pins: { ...pins, rows: pins.rows.map((p) => ({ ...p, x: Number(p.x), y: Number(p.y) })) }, schedule, mapUrl: map };
}

export async function addTicket(eventId: string, t: { name: string; priceCents: number | null; sale: string; buyUrl: string | null; note: string | null }): Promise<Saved> {
  const { sb } = await db();
  const { data, error } = await sb.from("event_ticket_types").insert({
    event_id: eventId, name: t.name, price_cents: t.sale === "free" ? null : t.priceCents, sale: t.sale, buy_url: t.sale === "link" ? t.buyUrl : null, note: t.note,
  }).select("id").single();
  return error ? fail(error, "add ticket") : { ok: true, id: (data as { id: string }).id };
}

export async function getTicket(id: string): Promise<TicketType | null> {
  const { sb } = await db();
  const r = await loadRows<TicketType>(sb.from("event_ticket_types").select("id,event_id,name,price_cents,sale,buy_url,note,sort").eq("id", id).maybeSingle());
  return r.rows[0] ?? null;
}

async function del(table: string, id: string, eventId: string): Promise<Saved> {
  const { sb } = await db();
  const { error, data } = await sb.from(table).delete().eq("id", id).eq("event_id", eventId).select("id");
  if (!error && !(data ?? []).length) return { ok: false, error: "That's already gone, or you can't change this event." };
  return error ? fail(error, `delete ${table}`) : { ok: true, id };
}
export const deleteTicket = (id: string, eventId: string) => del("event_ticket_types", id, eventId);
export const deletePin = (id: string, eventId: string) => del("venue_map_pins", id, eventId);
export const deleteStream = (id: string, eventId: string) => del("event_streams", id, eventId);

export async function saveVisitInfo(eventId: string, v: Omit<VisitInfo, "event_id">): Promise<Saved> {
  const { sb } = await db();
  const up = await sb.from("event_visit_info").update(v).eq("event_id", eventId).select("event_id");
  if (up.error) return fail(up.error, "visit info");
  if ((up.data ?? []).length) return { ok: true, id: eventId };
  const { error } = await sb.from("event_visit_info").insert({ event_id: eventId, ...v });
  return error ? fail(error, "visit info") : { ok: true, id: eventId };
}

export async function uploadMedia(userId: string, folder: string, file: File): Promise<Saved> {
  const { sb } = await db();
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${userId}/${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from("event-media").upload(path, file, { contentType: file.type, upsert: false });
  if (error) {
    console.error("[events data] upload:", error.message);
    return { ok: false, error: /bucket not found/i.test(error.message) ? "Photo storage isn't switched on yet." : "The picture didn't upload. Check your signal and try again." };
  }
  return { ok: true, id: path };
}

export async function setMapPath(eventId: string, path: string | null): Promise<Saved> {
  const { sb } = await db();
  const { error, data } = await sb.from("events").update({ venue_map_path: path }).eq("id", eventId).select("id");
  if (!error && !(data ?? []).length) return { ok: false, error: "You can't change this event." };
  return error ? fail(error, "map path") : { ok: true, id: eventId };
}

export async function addPin(eventId: string, p: { kind: string; label: string; x: number; y: number }): Promise<Saved> {
  const { sb } = await db();
  const { data, error } = await sb.from("venue_map_pins").insert({ event_id: eventId, ...p }).select("id").single();
  return error ? fail(error, "add pin") : { ok: true, id: (data as { id: string }).id };
}

// ---------- video ----------

export async function eventStreams(eventId: string): Promise<Loaded<Stream>> {
  const { sb } = await db();
  return loadRows<Stream>(sb.from("event_streams").select("id,event_id,class_id,day,title,kind,url,starts_at,ends_at,is_live").eq("event_id", eventId)
    .order("starts_at", { ascending: true, nullsFirst: false }).order("created_at"));
}

export async function eventClasses(eventId: string): Promise<Loaded<ClassRow>> {
  const { sb } = await db();
  return loadRows<ClassRow>(sb.from("classes").select("id,name,status").eq("event_id", eventId).order("sort").order("created_at").limit(200));
}

export async function addClass(eventId: string, name: string): Promise<Saved> {
  const { sb } = await db();
  const { data, error } = await sb.from("classes").insert({ event_id: eventId, name }).select("id").single();
  return error ? fail(error, "add class") : { ok: true, id: (data as { id: string }).id };
}

export async function addStream(eventId: string, s: { title: string; kind: string; url: string; classId: string | null; day: string | null; startsAt: string | null; endsAt: string | null; isLive: boolean }): Promise<Saved> {
  const { sb } = await db();
  const { data, error } = await sb.from("event_streams").insert({
    event_id: eventId, title: s.title, kind: s.kind, url: s.url, class_id: s.classId, day: s.day, starts_at: s.startsAt, ends_at: s.endsAt, is_live: s.kind === "live" && s.isLive,
  }).select("id").single();
  return error ? fail(error, "add stream") : { ok: true, id: (data as { id: string }).id };
}

export async function setStreamLive(id: string, eventId: string, on: boolean): Promise<Saved> {
  const { sb } = await db();
  const { error, data } = await sb.from("event_streams").update({ is_live: on }).eq("id", id).eq("event_id", eventId).select("id");
  if (!error && !(data ?? []).length) return { ok: false, error: "You can't change this event." };
  return error ? fail(error, "stream live") : { ok: true, id };
}

export type LiveItem = Stream & { event_name: string };

/** Live now (and starting within a day) across every event the member can see. */
export async function liveAcrossEvents(now = new Date()): Promise<{ live: LiveItem[]; soon: LiveItem[]; state: Loaded<Stream>["state"] }> {
  const { sb } = await db();
  const from = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  const to = new Date(now.getTime() + 24 * 3_600_000).toISOString();
  const [a, b] = await Promise.all([
    loadRows<Stream>(sb.from("event_streams").select("id,event_id,class_id,day,title,kind,url,starts_at,ends_at,is_live").eq("kind", "live").eq("is_live", true).limit(100)),
    loadRows<Stream>(sb.from("event_streams").select("id,event_id,class_id,day,title,kind,url,starts_at,ends_at,is_live").eq("kind", "live")
      .gte("starts_at", from).lte("starts_at", to).order("starts_at").limit(200)),
  ]);
  const state = a.state === "ok" ? b.state : a.state;
  const all = [...new Map([...a.rows, ...b.rows].map((s) => [s.id, s])).values()];
  if (!all.length) return { live: [], soon: [], state };
  const ev = await loadRows<{ id: string; name: string }>(sb.from("events").select("id,name").in("id", [...new Set(all.map((s) => s.event_id))]));
  const names = new Map(ev.rows.map((e) => [e.id, e.name]));
  const withName = all.filter((s) => names.has(s.event_id)).map((s) => ({ ...s, event_name: names.get(s.event_id)! }));
  const t = (s: Stream) => ({ kind: s.kind, isLive: s.is_live, startsAt: s.starts_at, endsAt: s.ends_at });
  const live = withName.filter((s) => isLiveNow(t(s), now));
  const soon = withName.filter((s) => !isLiveNow(t(s), now) && s.starts_at && Date.parse(s.starts_at) > now.getTime())
    .sort((x, y) => x.starts_at!.localeCompare(y.starts_at!));
  return { live, soon, state };
}

// ---------- timing files ----------

export type TimingUpload = { id: string; file_name: string | null; status: string; created_at: string; published_at: string | null; class_name: string | null; rows: number; flagged: number };
export type StagedRow = { id: string; row_no: number; place: number | null; back_number: string | null; rider_name: string | null; horse_name: string | null;
  time_text: string | null; no_time_code: string | null; run_order: number | null; issues: string[]; match_status: string; raw: { note?: string; penalties?: number; raw_time?: string } | null };

export async function classEntries(classId: string): Promise<EntryForMatch[]> {
  const { sb } = await db();
  const r = await loadRows<{ id: string; back_number: string | null; rider_name: string | null; horse_name: string | null; animal_id: string | null; rider_profile_id: string | null }>(
    sb.from("entries").select("id,back_number,rider_name,horse_name,animal_id,rider_profile_id").eq("class_id", classId).neq("status", "cancelled").limit(1000));
  return r.rows.map((e) => ({ id: e.id, back: e.back_number, rider: e.rider_name, horse: e.horse_name, animalId: e.animal_id, riderProfileId: e.rider_profile_id }));
}

/** Reads the file again on the server (never trusts the browser's preview), matches entries, and stages draft rows. */
export async function stageTiming(eventId: string, classId: string, fileName: string, text: string): Promise<Saved & { count?: number }> {
  const { sb } = await db();
  const parsed = parseTiming(text);
  if (!parsed.rows.length) return { ok: false, error: "No rows could be read from that file." };
  const entries = await classEntries(classId);
  const up = await sb.from("result_uploads").insert({ event_id: eventId, file_name: fileName.slice(0, 200), format: "other" }).select("id").single();
  if (up.error) return fail(up.error, "timing upload");
  const uploadId = (up.data as { id: string }).id;
  const rows = parsed.rows.map((r, i) => {
    const m = matchRow(r, entries);
    const dupBack = m.how === "none" && m.note != null;
    return {
      upload_id: uploadId, row_no: i + 1, class_id: classId, place: r.place, back_number: r.back?.slice(0, 10) ?? null,
      rider_name: r.rider?.slice(0, 120) ?? null, horse_name: r.horse?.slice(0, 120) ?? null,
      time_text: r.code ?? secondsText(r.total), time_seconds: r.total, no_time_code: r.code, run_order: r.order && r.order > 0 ? r.order : null,
      issues: r.issues, match_status: dupBack ? "needs_review" : m.entryId ? "matched" : "provisional",
      matched_animal_id: m.animalId, matched_rider_profile_id: m.riderProfileId,
      raw: { line: r.line, cells: r.raw, penalties: r.penalties, raw_time: r.timeText, note: m.note, matched_by: m.how },
    };
  });
  const ins = await sb.from("result_upload_rows").insert(rows);
  if (ins.error) {
    await sb.from("result_uploads").delete().eq("id", uploadId);
    return fail(ins.error, "timing rows");
  }
  return { ok: true, id: uploadId, count: rows.length };
}

export async function timingUploads(eventId: string): Promise<Loaded<TimingUpload>> {
  const { sb } = await db();
  const u = await loadRows<{ id: string; file_name: string | null; status: string; created_at: string; published_at: string | null }>(
    sb.from("result_uploads").select("id,file_name,status,created_at,published_at").eq("event_id", eventId).eq("format", "other").order("created_at", { ascending: false }).limit(30));
  if (u.state !== "ok" || !u.rows.length) return { rows: [], state: u.state };
  const r = await loadRows<{ upload_id: string; issues: string[]; match_status: string; class_id: string | null }>(
    sb.from("result_upload_rows").select("upload_id,issues,match_status,class_id").in("upload_id", u.rows.map((x) => x.id)).limit(5000));
  const cls = await eventClasses(eventId);
  const cname = new Map(cls.rows.map((c) => [c.id, c.name]));
  return {
    state: "ok",
    rows: u.rows.map((x) => {
      const mine = r.rows.filter((y) => y.upload_id === x.id);
      return { ...x, rows: mine.length, flagged: mine.filter((y) => (y.issues ?? []).length > 0 || y.match_status === "needs_review").length,
        class_name: cname.get(mine.find((y) => y.class_id)?.class_id ?? "") ?? null };
    }),
  };
}

export async function stagedRows(uploadId: string): Promise<Loaded<StagedRow>> {
  const { sb } = await db();
  return loadRows<StagedRow>(sb.from("result_upload_rows").select("id,row_no,place,back_number,rider_name,horse_name,time_text,no_time_code,run_order,issues,match_status,raw")
    .eq("upload_id", uploadId).order("row_no"));
}

export async function removeStagedRow(uploadId: string, rowId: string): Promise<Saved> {
  const { sb } = await db();
  const { error, data } = await sb.from("result_upload_rows").delete().eq("id", rowId).eq("upload_id", uploadId).select("id");
  if (!error && !(data ?? []).length) return { ok: false, error: "That row is already gone, or the file is published." };
  return error ? fail(error, "remove row") : { ok: true, id: rowId };
}

export async function discardUpload(uploadId: string): Promise<Saved> {
  const { sb } = await db();
  const { error, data } = await sb.from("result_uploads").delete().eq("id", uploadId).select("id");
  if (!error && !(data ?? []).length) return { ok: false, error: "Published files can't be thrown away here." };
  return error ? fail(error, "discard upload") : { ok: true, id: uploadId };
}

export async function publishTiming(uploadId: string, name: string): Promise<Saved> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("timing_upload_publish", { p_upload: uploadId, p_name: name });
  return error ? fail(error, "publish timing") : { ok: true, id: String(data ?? "published") };
}

export type ClassResult = { place: number | null; horse_name: string | null; rider_name: string | null; time_text: string | null; back_number: string | null; status: string };

export async function publishedResults(eventId: string): Promise<Loaded<ClassResult & { class_id: string }>> {
  const { sb } = await db();
  return loadRows(sb.from("results").select("class_id,place,horse_name,rider_name,time_text,back_number,status").eq("event_id", eventId)
    .in("status", ["unofficial", "official", "corrected"]).order("place", { ascending: true, nullsFirst: false }).limit(1000));
}

// ---------- card ticket sales (horsegpt.event_ticket_orders; written by the server only) ----------

export type TicketOrder = {
  id: string; event_id: string; ticket_name: string; qty: number; amount_cents: number; status: "paid" | "refunded";
  test_mode: boolean; paid_at: string; buyer_id: string | null;
  event?: { name: string; starts_on: string; venue: string | null; city: string | null; state: string | null } | null;
};

/** The signed-in member's card tickets, newest first, with the event's name and dates. */
export async function myTicketOrders(): Promise<Loaded<TicketOrder>> {
  const { sb, userId } = await db();
  if (!userId) return { state: "ok", rows: [] };
  return loadRows<TicketOrder>(sb.from("event_ticket_orders")
    .select("id,event_id,ticket_name,qty,amount_cents,status,test_mode,paid_at,buyer_id,event:events(name,starts_on,venue,city,state)")
    .eq("buyer_id", userId).order("paid_at", { ascending: false }).limit(200));
}

/** Card ticket sales for one event (row security shows them only to its owner, secretary or scorer). */
export async function eventTicketSales(eventId: string): Promise<Loaded<TicketOrder>> {
  const { sb } = await db();
  return loadRows<TicketOrder>(sb.from("event_ticket_orders")
    .select("id,event_id,ticket_name,qty,amount_cents,status,test_mode,paid_at,buyer_id")
    .eq("event_id", eventId).order("paid_at", { ascending: false }).limit(500));
}
