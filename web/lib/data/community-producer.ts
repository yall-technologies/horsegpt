import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Result } from "@features/uploads-documents/server";
import { fail, ok } from "./community-shared";

// ---------- Producers and event organizers ----------

export type ProducerAccount = { name: string; status: "pending" | "verified" | "rejected"; created_at: string; verified_at: string | null };
export type ProducerEvent = {
  event_id: string; name: string; starts_on: string | null; ends_on: string | null; city: string | null; claim_status: "pending" | "verified";
  results_count: number; official_count: number; pending_count: number; disputed_count: number; member_added_count: number; published_at: string | null;
};
export type EventPick = { id: string; name: string; starts_on: string | null; city: string | null; producer: string | null; my_claim: "pending" | "verified" | "rejected" | null };

export async function producerAccount(): Promise<{ account: ProducerAccount | null; state: Loaded<ProducerAccount>["state"] }> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { account: null, state: "ok" };
  const r = await loadRows<{ org_name: string; status: string; created_at: string; reviewed_at: string | null }>(
    sb.from("producer_applications").select("org_name,status,created_at,reviewed_at").eq("user_id", u.user.id).order("created_at", { ascending: false }).limit(1));
  const x = r.rows[0];
  return { state: r.state, account: x ? { name: x.org_name, status: x.status === "approved" ? "verified" : (x.status as "pending" | "rejected"), created_at: x.created_at,
    verified_at: x.status === "approved" ? x.reviewed_at : null } : null };
}

// The producer's own events (events.owner_id) with result counts and the last publish.
export async function producerEvents(): Promise<Loaded<ProducerEvent>> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { rows: [], state: "ok" };
  const ev = await loadRows<{ id: string; name: string; starts_on: string | null; ends_on: string | null; city: string | null }>(
    sb.from("events").select("id,name,starts_on,ends_on,city").eq("owner_id", u.user.id).order("starts_on", { ascending: false }).limit(100));
  const ids = ev.rows.map((e) => e.id);
  if (!ids.length) return { rows: [], state: ev.state };
  const [res, ups, fixes] = await Promise.all([
    loadRows<{ event_id: string; status: string }>(sb.from("results").select("event_id,status").in("event_id", ids).limit(20000)),
    loadRows<{ event_id: string; published_at: string | null }>(sb.from("result_uploads").select("event_id,published_at").in("event_id", ids).not("published_at", "is", null)),
    loadRows<{ target_id: string }>(sb.from("data_fixes").select("target_id").eq("target_kind", "event").eq("status", "open").in("target_id", ids)),
  ]);
  return {
    state: ev.state,
    rows: ev.rows.map((e) => {
      const r = res.rows.filter((x) => x.event_id === e.id);
      const pub = ups.rows.filter((x) => x.event_id === e.id).map((x) => x.published_at as string).sort().pop() ?? null;
      return { event_id: e.id, name: e.name, starts_on: e.starts_on, ends_on: e.ends_on, city: e.city, claim_status: "verified",
        results_count: r.length, official_count: r.filter((x) => x.status === "official" || x.status === "corrected").length,
        pending_count: r.filter((x) => x.status === "unofficial").length, disputed_count: fixes.rows.filter((x) => x.target_id === e.id).length,
        member_added_count: 0, published_at: pub };
    }),
  };
}

export async function findEventsToClaim(q: string): Promise<Loaded<EventPick>> {
  const sb = await supabaseServer();
  const term = q.replace(/[%_,()]/g, " ").trim().slice(0, 80);
  if (term.length < 2) return { rows: [], state: "ok" };
  const { data: u } = await sb.auth.getUser();
  const [ev, mine] = await Promise.all([
    loadRows<{ id: string; name: string; starts_on: string | null; city: string | null }>(sb.from("events").select("id,name,starts_on,city").ilike("name", `%${term}%`).order("starts_on", { ascending: false }).limit(20)),
    loadRows<{ event_id: string; status: string }>(sb.from("event_claims").select("event_id,status").eq("claimer", u.user?.id ?? "00000000-0000-0000-0000-000000000000").in("status", ["pending", "approved", "rejected"]).limit(200)),
  ]);
  const by = new Map(mine.rows.map((m) => [m.event_id, m.status === "approved" ? "verified" as const : m.status as "pending" | "rejected"]));
  return { rows: ev.rows.map((e) => ({ ...e, producer: null, my_claim: by.get(e.id) ?? null })), state: ev.state };
}

export async function applyAsProducer(name: string, website: string | null, note: string | null): Promise<Result<null>> {
  const sb = await supabaseServer();
  const https = website && /^https:\/\/\S+$/.test(website) ? website : null;
  const about = [note, website && !https ? `Website: ${website}` : null].filter(Boolean).join("\n").slice(0, 2000) || null;
  const { error } = await sb.from("producer_applications").insert({ org_name: name, website: https, about });
  if (error?.code === "23505") return { ok: false, error: "You already asked. We'll let you know when you're checked." };
  return error ? fail(error, "Producer accounts") : ok(null);
}

export async function claimEvent(eventId: string, note: string | null): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("event_claim_submit", { p_event: eventId, p_role: "producer", p_proof_link: null, p_note: note });
  if (error?.code === "23505") return { ok: false, error: "You already claimed this event." };
  return error ? fail(error, "Claiming events") : ok(null);
}

// Publishes every results upload of the event that isn't published yet (publish_upload checks the producer runs it).
export async function publishEvent(eventId: string): Promise<Result<number>> {
  const sb = await supabaseServer();
  const ups = await loadRows<{ id: string }>(sb.from("result_uploads").select("id").eq("event_id", eventId).is("published_at", null).is("revoked_at", null).limit(50));
  if (ups.state !== "ok") return { ok: false, error: "Publishing results didn't go through. Check your signal and try again." };
  let n = 0;
  for (const u of ups.rows) {
    const { data, error } = await sb.rpc("publish_upload", { p_upload: u.id, p_force: false });
    if (error) return fail(error, "Publishing results");
    n += Number(data ?? 0);
  }
  return ok(n);
}

const PRODUCER_ANSWER = { confirm: "agree", correct: "disagree", comment: "note" } as const;
export async function respondToDispute(claimId: string, answer: "confirm" | "correct" | "comment", value: string | null, note: string | null): Promise<Result<null>> {
  const sb = await supabaseServer();
  // The backend keeps the answer and one note; a corrected value goes at the start of the note.
  const text = [value ? `Correct value: ${value}` : null, note].filter(Boolean).join(". ").slice(0, 1000) || null;
  const { error } = await sb.rpc("records_producer_respond", { p_fix: claimId, p_answer: PRODUCER_ANSWER[answer], p_note: text });
  return error ? fail(error, "Replying") : ok(null);
}
