import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";

import { need } from "../../src/core/data/need.ts";
// Business services and sponsors (migration 20261217040000_horsegpt_wave5_content.sql).
//   service_request_create(kind 'entry_service'|'custom_software', subject, body, details) -> the support ticket
//   my_service_requests() -> my requests with the ticket's status
//   sponsors (members read active ones, never under 13; admins write), sponsors_allowed()
//   event_sponsors (events area, 20261216120000; read rule = can see the event)

export type ServiceKind = "entry_service" | "custom_software";
export type ServiceRequest = {
  id: string; kind: ServiceKind; ticket_id: string; ticket_no: number; subject: string; status: "open" | "waiting" | "closed";
  due_at: string | null; created_at: string;
};
export type Sponsor = {
  id: string; name: string; blurb: string | null; website: string; cta_label: string; status: "active" | "paused";
  starts_on: string | null; ends_on: string | null; sort: number;
};
export type EventSponsor = {
  id: string; name: string; website: string | null; level: string | null; thanks_text: string | null; sort: number;
  events?: { id: string; name: string; slug: string; starts_on: string } | null;
};

export async function myServiceRequests(): Promise<Loaded<ServiceRequest>> {
  const sb = await supabaseServer();
  return loadRows<ServiceRequest>(sb.rpc("my_service_requests"));
}

export type Sent = { ok: true; ticketNo: number; dueAt: string | null } | { ok: false; error: string; missing?: boolean };
export async function createServiceRequest(kind: ServiceKind, subject: string, body: string, details: Record<string, string>): Promise<Sent> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc("service_request_create", { p_kind: kind, p_subject: subject, p_body: body, p_details: details });
    if (error) {
      const m = error.message ?? "";
      if (isMissing(error)) return { ok: false, missing: true, error: "Requests aren't switched on yet. Nothing was sent. Email support@horsegpt.com and a person will answer." };
      if (m.includes("HG_SERVICE_LIMIT") || m.includes("HG_TICKET_LIMIT")) return { ok: false, error: "You've sent a lot of requests today. Email support@horsegpt.com instead." };
      if (m.includes("HG_EMPTY")) return { ok: false, error: "Tell us a little more so we can help." };
      return { ok: false, error: "That didn't send. Your words are still here. Check your signal and try again." };
    }
    const row = (Array.isArray(data) ? data[0] : data) as { ticket_no?: number; due_at?: string } | null;
    return { ok: true, ticketNo: Number(row?.ticket_no ?? 0), dueAt: row?.due_at ?? null };
  } catch {
    return { ok: false, error: "That didn't send. Check your signal and try again." };
  }
}

// ---- sponsors
const SPONSOR_COLS = "id,name,blurb,website,cta_label,status,starts_on,ends_on,sort";

// Active sponsors for "Sponsored" cards (row security leaves them out for anyone under 13).
export async function sponsorCards(): Promise<Loaded<Sponsor>> {
  const sb = await supabaseServer();
  const r = await loadRows<Sponsor>(sb.from("sponsors").select(SPONSOR_COLS).eq("status", "active").order("sort").order("name").limit(50));
  const today = new Date().toISOString().slice(0, 10);
  r.rows = r.rows.filter((s) => (!s.starts_on || s.starts_on <= today) && (!s.ends_on || s.ends_on >= today));
  return r;
}

// Admins see every sponsor, paused and ended too.
export async function allSponsors(): Promise<Loaded<Sponsor>> {
  const sb = await supabaseServer();
  return loadRows<Sponsor>(sb.from("sponsors").select(SPONSOR_COLS).order("status").order("sort").order("name").limit(200));
}

// One sponsored card for a list, the same one all day for this member (no tracking, just a stable pick).
export function pickSponsor(rows: Sponsor[], seed: string): Sponsor | null {
  if (rows.length === 0) return null;
  let h = 0;
  for (const c of `${seed}:${new Date().toISOString().slice(0, 10)}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return need(rows[h % rows.length], "rows[h % rows.length]");
}

export async function sponsorsAllowed(): Promise<boolean> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc("sponsors_allowed");
    return !error && data === true;
  } catch {
    return false;
  }
}

export async function eventSponsors(eventId: string): Promise<Loaded<EventSponsor>> {
  if (!(await sponsorsAllowed())) return { rows: [], state: "ok" };
  const sb = await supabaseServer();
  return loadRows<EventSponsor>(sb.from("event_sponsors").select("id,name,website,level,thanks_text,sort").eq("event_id", eventId).order("sort").order("name").limit(60));
}

// Sponsors of events from a week ago on, for the /sponsors page.
export async function upcomingEventSponsors(): Promise<Loaded<EventSponsor>> {
  if (!(await sponsorsAllowed())) return { rows: [], state: "ok" };
  const sb = await supabaseServer();
  const from = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
  return loadRows<EventSponsor>(sb.from("event_sponsors")
    .select("id,name,website,level,thanks_text,sort,events!inner(id,name,slug,starts_on)")
    .gte("events.starts_on", from).order("sort").limit(120));
}
