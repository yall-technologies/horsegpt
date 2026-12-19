"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { isAccess, isRole, roleName, type Access, type Role } from "@/lib/people";
import { isMissing } from "@core/data/safe";

import { need } from "../../src/core/data/need.ts";
// Writes for the People screens (shared ownership and roles). Reads are in lib/data/page-people.ts, with the tables
// and how the screens' words map to the backend's. Every write is a request: nothing changes until the other side says yes.
//
// Real write functions (schema horsegpt):
//   Horses:  tie_add(p_animal, p_role, p_party_user | p_party_profile, p_permission, p_start, p_visibility, p_source, p_source_ref) -> uuid
//              (a manager adds someone, who then says yes; a member asking for themselves makes a request a manager answers)
//            tie_respond(p_tie, p_accept) -> 'active'|'declined';  tie_end(p_tie, p_end);  tie_set_permission(p_tie, p_permission)
//            animal_transfer_offer(p_animal, p_to_user, p_sale_date, p_note) -> (transfer_id, code)   whole horse only
//            animal_transfer_respond(p_transfer, p_accept, p_note);  animal_transfer_cancel(p_transfer)
//   Pages:   team_add_member(p_profile, p_member_no, p_role 'admin'|'staff'|'client'|'vet'|'viewer') -> uuid
//            team_accept(p_profile);  team_set_role(p_profile, p_user, p_role);  team_remove(p_profile, p_user)
//            claim_page(p_page, p_proof 'domain_email'|'public_phone'|'website_code'|'record_match'|'this_is_me', p_note)
//   Names:   member_lookup(p_member_no) -> uuid, member_search(p_q, p_limit), horse_links (registry id -> horse page)
//   Migration 20261216230000_horsegpt_screen_gaps.sql adds: ownership_change_propose(p_animal, p_lines, p_kind, p_date_of_sale, p_note)
//            + ownership_change_answer(p_change, p_yes) (owner shares, everyone says yes), people_make_primary(p_tie),
//            page_access_request(p_animal, p_role, p_note), tie_add_by_name(p_animal, p_role, p_name, p_email, p_share_pct, p_visibility)
//            for people not on HorseGPT, tie_set_can_add_records(p_tie, p_on), lease_offer / lease_respond / lease_end,
//            animal_liens (direct writes), people_dispute_open(p_animal, p_reason).
//   Still not in the backend (the screens say "not switched on yet"): asking a business page for a seat, and selling part of a
//   horse as a sale to a new owner (a share change gives the new owner a share instead).
//   Storage: proof files go to the private "records" bucket at <user id>/ownership/<uuid>/<file name>.

type Code = "ok" | "not_ready" | "failed" | "frozen" | "not_allowed" | "cooldown" | "over_100" | "already" | "too_many";

async function call(fn: string, args: Record<string, unknown>): Promise<{ code: Code; data: unknown }> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc(fn, args);
    if (!error) return { code: "ok", data };
    if (isMissing(error)) return { code: "not_ready", data: null };
    const m = (error.message ?? "").toLowerCase();
    if (m.includes("frozen") || m.includes("under review")) return { code: "frozen", data: null };
    if (m.includes("hg_cool_down")) return { code: "cooldown", data: null };
    if (m.includes("hg_already")) return { code: "already", data: null };
    if (m.includes("hg_too_many")) return { code: "too_many", data: null };
    if (m.includes("hg_shares_100")) return { code: "over_100", data: null };
    if (error.code === "42501" || m.includes("not allowed") || m.includes("hg_not_allowed") || m.includes("hg_owner_only")) return { code: "not_allowed", data: null };
    if (m.includes("cool")) return { code: "cooldown", data: null };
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
  const [p = "", hash] = path.split("#");
  return `${p}${p.includes("?") ? "&" : "?"}msg=${msg}${hash ? `#${hash}` : ""}`;
}
const text = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const day = (f: FormData, k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(text(f, k, 10)) ? text(f, k, 10) : null);
const pageKind = (f: FormData) => (text(f, "page_kind") === "profile" ? "profile" : "animal");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function done(back: string, code: Code, okMsg: string) {
  revalidatePath("/", "layout");
  redirect(withMsg(back, code === "ok" ? okMsg : code === "cooldown" || code === "over_100" ? "failed" : code));
}

// The screens' roles and access -> the backend's words (see lib/data/page-people.ts).
const TIE_ROLE: Partial<Record<Role, string>> = {
  owner: "co_owner", lessee: "lessee", breeder: "breeder", trainer: "trainer", rider: "rider", lives_at: "lives_at", stands_at: "standing_location",
  nominator: "nominator", agent: "agent", stallion_manager: "stallion_manager", manager: "barn_manager", care_provider: "vet", staff: "staff", client: "client",
};
const PERMISSION: Record<Access, string> = { "Full owner": "manage", "Can edit": "edit", "Can add records": "view", "Can view": "view" };
function teamRole(role: Role, access: Access): string {
  if (role === "client") return "client";
  if (role === "care_provider") return "vet";
  return access === "Full owner" || access === "Can edit" ? "admin" : access === "Can add records" ? "staff" : "viewer";
}
// What a join request asks for: owners and managers ask to run the page (admin), workers to add records (staff).
// The page's owner says yes or no; they can change the access after.
function joinRole(role: Role): string {
  if (role === "client") return "client";
  if (role === "care_provider") return "vet";
  if (role === "owner" || role === "manager") return "admin";
  if (role === "staff" || role === "trainer" || role === "agent") return "staff";
  return "viewer";
}
const TEAM_ACCESS_ROLE: Record<Access, string> = { "Full owner": "admin", "Can edit": "admin", "Can add records": "staff", "Can view": "viewer" };

// A horse page address ("a-<uuid>" or a registry id) -> the horse id. Only horses with a HorseGPT page have people.
async function animalId(ref: string): Promise<string | null> {
  const m = /^a-([0-9a-f-]{36})$/i.exec(ref);
  if (m && UUID.test((m[1] ?? ""))) return (m[1] ?? "");
  if (UUID.test(ref)) return ref;
  const sb = await supabaseServer();
  const { data } = await sb.from("horse_links").select("animal_id").eq("registry_horse_id", ref.slice(0, 80)).maybeSingle();
  return (data as { animal_id?: string } | null)?.animal_id ?? null;
}
// "t:<profile id>:<user id>" (a team line) -> its parts.
function teamLine(line: string): { profile: string; user: string } | null {
  const m = /^t:([0-9a-f-]{36}):([0-9a-f-]{36})$/i.exec(line);
  return m && UUID.test((m[1] ?? "")) && UUID.test((m[2] ?? "")) ? { profile: (m[1] ?? ""), user: (m[2] ?? "") } : null;
}
// "u:<user id>:<member no>" or "p:<profile id>" (a search hit) -> its parts.
function partyOf(v: string): { user?: string; memberNo?: number; profile?: string } | null {
  const u = /^u:([0-9a-f-]{36}):(\d{1,12})$/i.exec(v);
  if (u && UUID.test((u[1] ?? ""))) return { user: u[1], memberNo: Number(u[2]) };
  const p = /^p:([0-9a-f-]{36})$/i.exec(v);
  return p && UUID.test((p[1] ?? "")) ? { profile: p[1] } : null;
}

// Add someone (people/new). Returns field errors to the form; on success goes back to the People tab.
export type InviteState = { error?: string };
export async function invitePerson(_: InviteState, f: FormData): Promise<InviteState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const back = safeBack(f.get("back"));
  const role = text(f, "role");
  const access = text(f, "access");
  const party = text(f, "party", 90);
  const who = text(f, "who", 120);
  if (!party && !who) return { error: "Pick a person or business, or type an email to invite someone new." };
  if (!isRole(role)) return { error: "Pick what they are to this page." };
  if (!isAccess(access)) return { error: "Pick what they can do here." };
  if (access === "Full owner" && role !== "owner") return { error: "Full owner is only for owners. Pick Can edit or less." };
  if (role === "owner" && text(f, "share")) return { error: "Set owner shares in percent with Change owners, once they are on the page. Leave the share empty." };
  const starts = day(f, "starts") ?? new Date().toISOString().slice(0, 10);
  const ends = day(f, "ends");
  if (ends && ends < starts) return { error: "The end date is before the start date." };
  const target = party ? partyOf(party) : null;
  const page = text(f, "page", 80);
  let code: Code;
  // A person who isn't on HorseGPT yet is kept by name (and by email, as a hash only, so the line is offered to them when they join). It grants nothing.
  if (!target) {
    if (pageKind(f) === "profile") return { error: "Only members can join a team. Invite them to HorseGPT first, then add them here." };
    const animal = await animalId(page);
    if (!animal) return { error: "This horse needs its own HorseGPT page before people can be added. Add it to your horses first." };
    const tieRole = TIE_ROLE[role];
    if (!tieRole) return { error: "Pick what they are to this horse." };
    const isEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(who);
    let data: unknown;
    ({ code, data } = await call("tie_add_by_name", {
      p_animal: animal, p_role: tieRole, p_name: ((isEmail ? who.split("@")[0] : who) ?? "").slice(0, 120), p_email: isEmail ? who : null, p_share_pct: null, p_visibility: "members",
    }));
    if (code === "not_allowed") return { error: "Only the owner or a manager can add people here." };
    if (code === "failed") return { error: "That didn't send. Check your signal and try again." };
    // Nothing has gone out yet: open their line so the owner can text, email or copy the invite link.
    const tie = typeof data === "string" ? data : null;
    if (code === "ok" && tie && UUID.test(tie) && back.startsWith("/horses/")) {
      const [path, qs = ""] = back.split("?");
      const keep = new URLSearchParams(qs); keep.delete("tab"); keep.delete("msg");
      keep.set("msg", "added_send");
      if (isEmail) keep.set("to", who);
      revalidatePath("/", "layout");
      redirect(`${path}/people/${tie}?${keep.toString()}`);
    }
    done(back, code, "added_send");
    return {};
  }
  if (pageKind(f) === "profile") {
    if (!UUID.test(page) || !target.memberNo) return { error: "Pick a person for the team. Pages can't join a team." };
    ({ code } = await call("team_add_member", { p_profile: page, p_member_no: target.memberNo, p_role: teamRole(role, access) }));
  } else {
    const animal = await animalId(page);
    if (!animal) return { error: "This horse needs its own HorseGPT page before people can be added. Add it to your horses first." };
    const tieRole = TIE_ROLE[role];
    if (!tieRole) return { error: "Pick what they are to this horse." };
    const added = await call("tie_add", {
      p_animal: animal, p_role: tieRole, p_party_user: target.user ?? null, p_party_profile: target.profile ?? null,
      p_permission: PERMISSION[access], p_start: starts, p_visibility: "members", p_source: "user", p_source_ref: null,
    });
    code = added.code;
    // "Can add records" = view plus the add-records switch (members only).
    if (code === "ok" && access === "Can add records" && target.user && typeof added.data === "string") await call("tie_set_can_add_records", { p_tie: added.data, p_on: true });
  }
  if (code === "not_allowed") return { error: "Only the owner or a manager can add people here." };
  if (code === "failed") return { error: "That didn't send. Check your signal and try again." };
  done(back, code, "sent");
  return {};
}

// Accept, decline or leave for later (Needs you, and the cards on a page). Item ids: "tie:<id>", "tr:<id>", "team:<profile id>".
export async function answerItem(f: FormData) {
  const back = safeBack(f.get("back"), "/needs-you");
  const answer = text(f, "answer");
  const a = answer === "yes" || answer === "no" ? answer : "later";
  if (a === "later") return done(back, "ok", "later");
  const item = text(f, "item", 60);
  const cut = item.indexOf(":");
  const kind = item.slice(0, cut);
  const id = item.slice(cut + 1);
  let code: Code = "failed";
  if (kind === "tie" && UUID.test(id)) ({ code } = await call("tie_respond", { p_tie: id, p_accept: a === "yes" }));
  else if (kind === "tr" && UUID.test(id)) ({ code } = await call("animal_transfer_respond", { p_transfer: id, p_accept: a === "yes", p_note: null }));
  else if (kind === "oc" && UUID.test(id)) ({ code } = await call("ownership_change_answer", { p_change: id, p_yes: a === "yes" }));
  else if (kind === "treq" && UUID.test(id)) ({ code } = await call("team_answer_request", { p_request: id, p_accept: a === "yes" }));
  else if (kind === "lease" && UUID.test(id)) ({ code } = await call("lease_respond", { p_lease: id, p_accept: a === "yes" }));
  else if (kind === "team" && UUID.test(id)) {
    const me = await getMe();
    ({ code } = a === "yes" ? await call("team_accept", { p_profile: id }) : await call("team_remove", { p_profile: id, p_user: me?.userId ?? null }));
  }
  done(back, code, a === "yes" ? "accepted" : "declined");
}

export async function setAccess(f: FormData) {
  const back = safeBack(f.get("back"));
  const access = text(f, "access");
  if (!isAccess(access)) return done(back, "failed", "");
  const line = text(f, "line", 90);
  const team = teamLine(line);
  let { code } = team
    ? await call("team_set_role", { p_profile: team.profile, p_user: team.user, p_role: TEAM_ACCESS_ROLE[access] })
    : await call("tie_set_permission", { p_tie: line, p_permission: PERMISSION[access] });
  if (!team && code === "ok") {
    const r = await call("tie_set_can_add_records", { p_tie: line, p_on: access === "Can add records" });
    if (r.code === "failed" && access !== "Can add records") code = "ok"; // a line with no member (a name only) has no switch to turn off
    else code = r.code === "failed" ? "failed" : code;
  }
  done(back, code, "access_saved");
}

export async function makePrimary(f: FormData) {
  const back = safeBack(f.get("back"));
  const { code } = await call("people_make_primary", { p_tie: text(f, "line", 90) });
  done(back, code, "primary_sent");
}

async function endLine(line: string) {
  const team = teamLine(line);
  return team
    ? { team, ...(await call("team_remove", { p_profile: team.profile, p_user: team.user })) }
    : { team, ...(await call("tie_end", { p_tie: line, p_end: null })) };
}

export async function removeLine(f: FormData) {
  const back = safeBack(f.get("back"));
  const me = await getMe();
  const { team, code } = await endLine(text(f, "line", 90));
  done(back, code, team && team.user === me?.userId ? "left" : "removed");
}

export async function cancelInvite(f: FormData) {
  const back = safeBack(f.get("back"));
  const { code } = await endLine(text(f, "line", 90));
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

// The buyer: a picked member ("u:<id>:<no>"), a member number ("#1234" or "1234"), or one exact name match.
async function buyerId(party: string, who: string): Promise<string | null> {
  const picked = party ? partyOf(party) : null;
  if (picked?.user) return picked.user;
  const sb = await supabaseServer();
  const no = /^#?(\d{1,12})$/.exec(who.trim());
  if (no) {
    const { data } = await sb.rpc("member_lookup", { p_member_no: Number(no[1]) });
    return (data as string | null) ?? null;
  }
  if (who.trim().length < 2) return null;
  const { data } = await sb.rpc("member_search", { p_q: who.trim(), p_limit: 5 });
  const exact = ((data ?? []) as { user_id: string; display_name: string }[]).filter((m) => m.display_name.toLowerCase() === who.trim().toLowerCase());
  return exact.length === 1 ? need(exact[0], "exact[0]").user_id : null;
}

// Owner share change (from chat or the People tab) and sales.
// A sale hands the whole horse to one member (animal_transfer_offer); they say yes in Needs you. Shares in percent
// are not in the backend yet.
export type ChangeState = { error?: string };
export async function proposeChange(_: ChangeState, f: FormData): Promise<ChangeState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const back = safeBack(f.get("back"));
  const kind = text(f, "kind") === "sale" ? "sale" : "share_sale";
  const date = day(f, "date_of_sale");
  if (!date) return { error: kind === "sale" ? "Add the date the buyer took the horse." : "Add the date of sale." };
  if (kind === "share_sale") {
    if (pageKind(f) !== "animal") return { error: "Owner shares are set on a horse's page, not on a business page." };
    const animal = await animalId(text(f, "page", 80));
    if (!animal) return { error: "This horse needs its own HorseGPT page before owners can change." };
    // Every owner on the list is a member: their tie ids come from the form, the new owner is looked up like a buyer.
    const sb = await supabaseServer();
    const ids = f.getAll("line").map(String).slice(0, 50).filter((id) => UUID.test(id) || id === "me");
    const tieIds = ids.filter((id) => id !== "me");
    const { data: ties } = tieIds.length ? await sb.from("animal_ties").select("id,party_user_id").in("id", tieIds) : { data: [] };
    const userOf = new Map(((ties ?? []) as { id: string; party_user_id: string | null }[]).map((t) => [t.id, t.party_user_id]));
    // "me" = the owner on record with no owner line yet (2.108); the database checks they really own the horse.
    if (ids.includes("me")) userOf.set("me", me.userId);
    const lines: { user_id: string; share_pct: number }[] = [];
    for (const id of ids) {
      const after = Number(f.get(`after_${id}`) ?? "");
      if (!Number.isFinite(after) || after < 0 || after > 100) return { error: "Each share must be a number from 0 to 100." };
      const user = userOf.get(id);
      if (!user) return { error: "Every owner on the list has to be on HorseGPT before shares can change." };
      if (after > 0) lines.push({ user_id: user, share_pct: after });
    }
    const newWho = text(f, "new_who", 120);
    const newPct = Number(text(f, "new_pct", 8) || "0");
    if (newWho && newPct > 0) {
      const buyer = await buyerId("", newWho);
      if (!buyer) return { error: "Type the new owner's member number (it's on their Me page). They need to be on HorseGPT." };
      if (lines.some((l) => l.user_id === buyer)) return { error: "That person is already on the list. Change their share above." };
      lines.push({ user_id: buyer, share_pct: newPct });
    }
    const { code } = await call("ownership_change_propose", { p_animal: animal, p_lines: lines, p_kind: "share_sale", p_date_of_sale: date, p_note: null });
    if (code === "failed") return { error: "That didn't send. Check your signal and try again." };
    if (code === "over_100") return { error: "The shares have to add up to 100%." };
    if (code === "cooldown") return { error: "Owners can change once every 7 days. Try again later." };
    if (code === "frozen") return { error: "This page is under review, so owners can't change right now." };
    if (code === "not_allowed") return { error: "Only the horse's owner can change who owns it." };
    done(back, code, "change_sent");
    return {};
  }
  const sold = Number(text(f, "sold", 8) || "100");
  if (sold !== 100) return { error: "Selling part of a horse isn't switched on yet. Pick All of the horse." };
  const animal = await animalId(text(f, "page", 80));
  if (!animal) return { error: "This horse needs its own HorseGPT page before it can be sold here." };
  const buyer = await buyerId(text(f, "buyer", 90), text(f, "buyer_who", 120));
  if (!buyer) return { error: "Type the buyer's member number (it's on their Me page). The buyer needs to be on HorseGPT." };
  const doc = await uploadProof(f.get("proof"));
  if (doc === "too_big") return { error: "That file is over 15 MB. Take a smaller photo of the bill of sale." };
  const { code } = await call("animal_transfer_offer", { p_animal: animal, p_to_user: buyer, p_sale_date: date, p_note: doc ? `Bill of sale: ${doc}` : null });
  if (code === "not_allowed") return { error: "Only the horse's owner can sell it." };
  if (code === "failed") return { error: "That didn't send. Check your signal and try again." };
  done(back, code, "sale_sent");
  return {};
}

export async function cancelChange(f: FormData) {
  const back = safeBack(f.get("back"));
  const id = text(f, "change", 40);
  // An owner share change is cancelled by answering no; a sale is cancelled by its own function.
  const sb = await supabaseServer();
  const { data: oc } = UUID.test(id) ? await sb.from("ownership_changes").select("id").eq("id", id).eq("status", "waiting").maybeSingle() : { data: null };
  const { code } = oc ? await call("ownership_change_answer", { p_change: id, p_yes: false }) : await call("animal_transfer_cancel", { p_transfer: id });
  done(back, code, "sale_cancelled");
}

// The screen's proof choices -> claim_page proofs.
const METHODS: Record<string, string> = { email_domain: "domain_email", website_code: "website_code", papers: "record_match", phone: "public_phone" };
export async function claimPage(f: FormData) {
  const back = safeBack(f.get("back"), "/profiles");
  const method = text(f, "method");
  if (!METHODS[method]) redirect(withMsg(back, "failed"));
  const { code } = await call("claim_page", { p_page: text(f, "profile", 40), p_proof: METHODS[method], p_note: text(f, "note", 300) || null });
  done(back, code, "claim_sent");
}

// Ask to be on a horse: a tie request the owner or a manager answers. Pages have no join requests in the backend yet.
export async function requestAccess(f: FormData) {
  const back = safeBack(f.get("back"), "/profiles");
  const role = text(f, "role");
  if (!isRole(role)) redirect(withMsg(back, "failed"));
  // Farm and business pages: a join request the page's owner and admins answer in Needs you (team_join_requests).
  if (pageKind(f) === "profile") {
    const page = text(f, "page", 40);
    if (!UUID.test(page)) redirect(withMsg(back, "failed"));
    const { code } = await call("team_request_join", { p_profile: page, p_role: joinRole(role as Role), p_asked_as: roleName(role as Role), p_note: text(f, "message", 300) || null });
    return done(back, code, "request_sent");
  }
  const animal = await animalId(text(f, "page", 80));
  const tieRole = TIE_ROLE[role as Role];
  if (!animal || !tieRole) redirect(withMsg(back, "failed"));
  const { code } = await call("page_access_request", { p_animal: animal, p_role: tieRole, p_note: text(f, "message", 300) || null });
  done(back, code, "request_sent");
}

export async function cancelJoinRequest(f: FormData) {
  const back = safeBack(f.get("back"), "/profiles");
  const page = text(f, "page", 40);
  if (!UUID.test(page)) redirect(withMsg(back, "failed"));
  const { code } = await call("team_cancel_request", { p_profile: page });
  done(back, code, "request_cancelled");
}

// ---------- Leases, liens and disputes on a horse (owner and managers; the backend refuses everyone else) ----------

export async function offerLease(f: FormData) {
  const back = safeBack(f.get("back"));
  const animal = await animalId(text(f, "page", 80));
  if (!animal) return done(back, "failed", "");
  const party = text(f, "party", 90) ? partyOf(text(f, "party", 90)) : null;
  const name = text(f, "lessee_name", 120);
  if (!party?.user && !name) return done(back, "failed", "");
  const kind = ["show", "breeding", "racing", "other"].includes(text(f, "kind")) ? text(f, "kind") : "show";
  const { code } = await call("lease_offer", {
    p_animal: animal, p_lessee: party?.user ?? null, p_lessee_name: party?.user ? null : name, p_kind: kind, p_starts_on: day(f, "starts"), p_ends_on: day(f, "ends"),
    p_association: text(f, "association", 40) || null, p_points_to: null, p_money_to: null,
  });
  done(back, code, "sent");
}

export async function endLease(f: FormData) {
  const back = safeBack(f.get("back"));
  const { code } = await call("lease_end", { p_lease: text(f, "lease", 40), p_on: day(f, "on") });
  done(back, code, "cancelled");
}

export async function addLien(f: FormData) {
  const back = safeBack(f.get("back"));
  const animal = await animalId(text(f, "page", 80));
  const holder = text(f, "holder", 120);
  if (!animal || !holder) return done(back, "failed", "");
  const dollars = Number(text(f, "amount", 12));
  const sb = await supabaseServer();
  const { error } = await sb.from("animal_liens").insert({
    animal_id: animal, holder_name: holder, amount_cents: Number.isFinite(dollars) && dollars > 0 ? Math.round(dollars * 100) : null, filed_on: day(f, "filed"), note: text(f, "note", 1000) || null,
  });
  done(back, error ? (isMissing(error) ? "not_ready" : "failed") : "ok", "sent");
}

export async function releaseLien(f: FormData) {
  const back = safeBack(f.get("back"));
  const sb = await supabaseServer();
  const { error } = await sb.from("animal_liens").update({ released_on: day(f, "on") ?? new Date().toISOString().slice(0, 10) }).eq("id", text(f, "lien", 40));
  done(back, error ? (isMissing(error) ? "not_ready" : "failed") : "ok", "removed");
}

export async function openDispute(f: FormData) {
  const back = safeBack(f.get("back"));
  const animal = await animalId(text(f, "page", 80));
  if (!animal) return done(back, "failed", "");
  const { code } = await call("people_dispute_open", { p_animal: animal, p_reason: text(f, "reason", 1000) });
  done(back, code, "sent");
}
