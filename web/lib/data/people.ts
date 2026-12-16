"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { isAccess, isRole, type Access, type Role } from "@/lib/people";
import { isMissing } from "./safe";

// Writes for the People screens (shared ownership and roles). Reads are in lib/data/page-people.ts, with the tables.
// Every write is a request: nothing changes until the other side says yes (R8). The backend enforces the hard rules
// (one Primary contact, shares to 100%, 7-day cool-down, dispute freeze, lease lock, last business admin).
//
// Assumed write functions (schema horsegpt, not built yet; until they exist the screens say "not switched on yet"):
//   people_invite(p_page_kind text, p_page text, p_party uuid null, p_email text null, p_name text null, p_party_kind text,
//                 p_role text, p_access text, p_share numeric null, p_starts date, p_ends date null, p_note text null) -> uuid
//   people_answer(p_item uuid, p_item_kind text, p_answer text 'yes'|'no'|'later')
//   people_set_access(p_line uuid, p_access text)
//   people_make_primary(p_line uuid)                     -- asks them; changes on their yes (R7)
//   people_remove(p_line uuid, p_reason text) -> text    -- 'removed' | 'objection_window' (Full owner, R9) | 'left'
//   people_cancel_invite(p_line uuid)
//   ownership_change_propose(p_page_kind text, p_page text, p_kind text 'share_sale'|'sale'|'gift',
//                 p_lines jsonb [{line_id?, party_id?, email?, name?, party_kind?, share_after}], p_date_of_sale date, p_document_path text null) -> uuid
//   ownership_change_cancel(p_change uuid)
//   page_claim(p_profile uuid, p_method text 'email_domain'|'website_code'|'papers'|'phone', p_note text null)
//   access_request_send(p_page_kind text, p_page text, p_role text, p_message text null)
//   Storage: proof files go to the private "records" bucket at <user id>/ownership/<uuid>/<file name>.
//   Errors the screens understand: message containing "frozen" (R21), "not allowed" or code 42501, "cool" (R9), "100" (R5).

type Code = "ok" | "not_ready" | "failed" | "frozen" | "not_allowed" | "cooldown" | "over_100";

async function call(fn: string, args: Record<string, unknown>): Promise<{ code: Code; data: unknown }> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc(fn, args);
    if (!error) return { code: "ok", data };
    if (isMissing(error)) return { code: "not_ready", data: null };
    const m = (error.message ?? "").toLowerCase();
    if (m.includes("frozen") || m.includes("under review")) return { code: "frozen", data: null };
    if (error.code === "42501" || m.includes("not allowed")) return { code: "not_allowed", data: null };
    if (m.includes("cool")) return { code: "cooldown", data: null };
    if (m.includes("100")) return { code: "over_100", data: null };
    console.error(`[people] ${fn}:`, error.message);
    return { code: "failed", data: null };
  } catch {
    return { code: "failed", data: null };
  }
}

// Only send people back to a page inside the app.
function safeBack(v: FormDataEntryValue | null, fallback = "/horses") {
  const s = String(v ?? "");
  return s.startsWith("/") && !s.startsWith("//") && s.length < 400 ? s : fallback;
}
function withMsg(path: string, msg: string) {
  const [p, hash] = path.split("#");
  return `${p}${p.includes("?") ? "&" : "?"}msg=${msg}${hash ? `#${hash}` : ""}`;
}
const text = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const day = (f: FormData, k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(text(f, k, 10)) ? text(f, k, 10) : null);
const pageArgs = (f: FormData) => ({ p_page_kind: text(f, "page_kind") === "profile" ? "profile" : "animal", p_page: text(f, "page", 80) });

function done(back: string, code: Code, okMsg: string) {
  revalidatePath("/", "layout");
  redirect(withMsg(back, code === "ok" ? okMsg : code === "cooldown" || code === "over_100" ? "failed" : code));
}

// Add someone (people/new). Returns field errors to the form; on success goes back to the People tab.
export type InviteState = { error?: string };
export async function invitePerson(_: InviteState, f: FormData): Promise<InviteState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const back = safeBack(f.get("back"));
  const role = text(f, "role");
  const access = text(f, "access");
  const party = text(f, "party", 40);
  const who = text(f, "who", 120);
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(who) ? who : null;
  if (!party && !who) return { error: "Pick a person or business, or type an email to invite someone new." };
  if (!isRole(role)) return { error: "Pick what they are to this page." };
  if (!isAccess(access)) return { error: "Pick what they can do here." };
  if (access === "Full owner" && role !== "owner") return { error: "Full owner is only for owners. Pick Can edit or less." };
  let share: number | null = null;
  if (role === "owner" && text(f, "share")) {
    share = Number(text(f, "share", 8));
    if (!Number.isFinite(share) || share <= 0 || share > 100) return { error: "Type a share between 1 and 100, or leave it empty for Joint, no split." };
  }
  const starts = day(f, "starts") ?? new Date().toISOString().slice(0, 10);
  const ends = day(f, "ends");
  if (ends && ends < starts) return { error: "The end date is before the start date." };
  const { code } = await call("people_invite", {
    ...pageArgs(f), p_party: party || null, p_email: party ? null : email, p_name: party || email ? null : who,
    p_party_kind: text(f, "party_kind") === "business" ? "business" : "person",
    p_role: role as Role, p_access: access as Access, p_share: share, p_starts: starts, p_ends: ends, p_note: text(f, "note", 300) || null,
  });
  if (code === "over_100") return { error: "That share would take the owners past 100%. Change the other shares first." };
  if (code === "failed") return { error: "That didn't send. Check your signal and try again." };
  done(back, code, "sent");
  return {};
}

// Accept, decline or leave for later (Needs you, and the cards on a page).
export async function answerItem(f: FormData) {
  const back = safeBack(f.get("back"), "/needs-you");
  const answer = text(f, "answer");
  const a = answer === "yes" || answer === "no" ? answer : "later";
  const { code } = await call("people_answer", { p_item: text(f, "item", 40), p_item_kind: text(f, "item_kind", 30), p_answer: a });
  done(back, code, a === "yes" ? "accepted" : a === "no" ? "declined" : "later");
}

export async function setAccess(f: FormData) {
  const back = safeBack(f.get("back"));
  const access = text(f, "access");
  if (!isAccess(access)) return done(back, "failed", "");
  const { code } = await call("people_set_access", { p_line: text(f, "line", 40), p_access: access });
  done(back, code, "access_saved");
}

export async function makePrimary(f: FormData) {
  const back = safeBack(f.get("back"));
  const { code } = await call("people_make_primary", { p_line: text(f, "line", 40) });
  done(back, code, "primary_sent");
}

export async function removeLine(f: FormData) {
  const back = safeBack(f.get("back"));
  const { code, data } = await call("people_remove", { p_line: text(f, "line", 40), p_reason: text(f, "reason", 300) || null });
  const msg = data === "objection_window" ? "objection_window" : data === "left" ? "left" : "removed";
  done(back, code, msg);
}

export async function cancelInvite(f: FormData) {
  const back = safeBack(f.get("back"));
  const { code } = await call("people_cancel_invite", { p_line: text(f, "line", 40) });
  done(back, code, "cancelled");
}

async function uploadProof(file: FormDataEntryValue | null): Promise<string | null | "too_big"> {
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > 15 * 1024 * 1024) return "too_big";
  const me = await getMe();
  if (!me) return null;
  const sb = await supabaseServer();
  const safeName = file.name.replace(/[^A-Za-z0-9._-]+/g, "-").slice(-80) || "proof";
  const path = `${me.userId}/ownership/${randomUUID()}/${safeName}`;
  const { error } = await sb.storage.from("records").upload(path, file, { contentType: file.type || "application/octet-stream" });
  return error ? null : path;
}

// Owner share change (from chat or the People tab) and sales. Shares move only when everyone says yes (R6, R10).
export type ChangeState = { error?: string };
export async function proposeChange(_: ChangeState, f: FormData): Promise<ChangeState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const back = safeBack(f.get("back"));
  const kind = text(f, "kind") === "sale" ? "sale" : "share_sale";
  const date = day(f, "date_of_sale");
  if (!date) return { error: kind === "sale" ? "Add the date the buyer took the horse." : "Add the date of sale." };
  let lines: { line_id?: string; party_id?: string; email?: string; name?: string; party_kind?: string; share_after: number }[] = [];
  if (kind === "share_sale") {
    for (const id of f.getAll("line").map(String).slice(0, 50)) {
      const after = Number(f.get(`after_${id}`) ?? "");
      if (!Number.isFinite(after) || after < 0 || after > 100) return { error: "Each share must be a number from 0 to 100." };
      lines.push({ line_id: id, share_after: after });
    }
    const newWho = text(f, "new_who", 120);
    const newPct = Number(text(f, "new_pct", 8) || "0");
    if (newWho) {
      if (!Number.isFinite(newPct) || newPct <= 0 || newPct > 100) return { error: "Type the new owner's share, from 1 to 100." };
      lines.push(/@/.test(newWho) ? { email: newWho, share_after: newPct } : { name: newWho, share_after: newPct });
    }
    const total = lines.reduce((s, l) => s + l.share_after, 0);
    if (Math.abs(total - 100) > 0.001) return { error: `The shares add up to ${Math.round(total * 100) / 100}%. They need to add up to 100%.` };
  } else {
    const buyer = text(f, "buyer", 40);
    const buyerWho = text(f, "buyer_who", 120);
    if (!buyer && !buyerWho) return { error: "Pick the buyer, or type their email." };
    const sold = Number(text(f, "sold", 8) || "100");
    const party_kind = text(f, "party_kind") === "business" ? "business" : "person";
    lines = [buyer ? { party_id: buyer, share_after: sold } : /@/.test(buyerWho) ? { email: buyerWho, party_kind, share_after: sold } : { name: buyerWho, party_kind, share_after: sold }];
  }
  const doc = await uploadProof(f.get("proof"));
  if (doc === "too_big") return { error: "That file is over 15 MB. Take a smaller photo of the bill of sale." };
  const { code } = await call("ownership_change_propose", { ...pageArgs(f), p_kind: kind, p_lines: lines, p_date_of_sale: date, p_document_path: doc });
  if (code === "over_100") return { error: "Those shares would pass 100%. Check the numbers." };
  if (code === "cooldown") return { error: "New owners wait 7 days before selling or removing owners. Try again after that." };
  if (code === "failed") return { error: "That didn't send. Check your signal and try again." };
  done(back, code, kind === "sale" ? "sale_sent" : "change_sent");
  return {};
}

export async function cancelChange(f: FormData) {
  const back = safeBack(f.get("back"));
  const { code } = await call("ownership_change_cancel", { p_change: text(f, "change", 40) });
  done(back, code, "sale_cancelled");
}

const METHODS = ["email_domain", "website_code", "papers", "phone"];
export async function claimPage(f: FormData) {
  const back = safeBack(f.get("back"), "/profiles");
  const method = text(f, "method");
  if (!METHODS.includes(method)) redirect(withMsg(back, "failed"));
  const { code } = await call("page_claim", { p_profile: text(f, "profile", 40), p_method: method, p_note: text(f, "note", 300) || null });
  done(back, code, "claim_sent");
}

export async function requestAccess(f: FormData) {
  const back = safeBack(f.get("back"), "/profiles");
  const role = text(f, "role");
  if (!isRole(role)) redirect(withMsg(back, "failed"));
  const { code } = await call("access_request_send", { ...pageArgs(f), p_role: role, p_message: text(f, "message", 300) || null });
  done(back, code, "request_sent");
}
