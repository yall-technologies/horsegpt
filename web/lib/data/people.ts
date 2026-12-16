"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { isAccess, isRole, type Access, type Role } from "@/lib/people";
import { isMissing } from "./safe";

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
//   NOT in the backend (the screens say "not switched on yet"): owner share changes in percent (ownership_change_propose),
//   one Primary contact (people_make_primary), asking a business page for a seat (page_access_request), invites by email
//   or by name for people not on HorseGPT, and selling part of a horse.
//   Storage: proof files go to the private "records" bucket at <user id>/ownership/<uuid>/<file name>.

type Code = "ok" | "not_ready" | "failed" | "frozen" | "not_allowed" | "cooldown" | "over_100";

async function call(fn: string, args: Record<string, unknown>): Promise<{ code: Code; data: unknown }> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc(fn, args);
    if (!error) return { code: "ok", data };
    if (isMissing(error)) return { code: "not_ready", data: null };
    const m = (error.message ?? "").toLowerCase();
    if (m.includes("frozen") || m.includes("under review")) return { code: "frozen", data: null };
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
  const [p, hash] = path.split("#");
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
  nominator: "nominator", agent: "agent", stallion_manager: "stallion_manager", manager: "barn_manager", care_provider: "other", staff: "other", client: "other",
};
const PERMISSION: Record<Access, string> = { "Full owner": "manage", "Can edit": "edit", "Can add records": "view", "Can view": "view" };
function teamRole(role: Role, access: Access): string {
  if (role === "client") return "client";
  if (role === "care_provider") return "vet";
  return access === "Full owner" || access === "Can edit" ? "admin" : access === "Can add records" ? "staff" : "viewer";
}
const TEAM_ACCESS_ROLE: Record<Access, string> = { "Full owner": "admin", "Can edit": "admin", "Can add records": "staff", "Can view": "viewer" };

// A horse page address ("a-<uuid>" or a registry id) -> the horse id. Only horses with a HorseGPT page have people.
async function animalId(ref: string): Promise<string | null> {
  const m = /^a-([0-9a-f-]{36})$/i.exec(ref);
  if (m && UUID.test(m[1])) return m[1];
  if (UUID.test(ref)) return ref;
  const sb = await supabaseServer();
  const { data } = await sb.from("horse_links").select("animal_id").eq("registry_horse_id", ref.slice(0, 80)).maybeSingle();
  return (data as { animal_id?: string } | null)?.animal_id ?? null;
}
// "t:<profile id>:<user id>" (a team line) -> its parts.
function teamLine(line: string): { profile: string; user: string } | null {
  const m = /^t:([0-9a-f-]{36}):([0-9a-f-]{36})$/i.exec(line);
  return m && UUID.test(m[1]) && UUID.test(m[2]) ? { profile: m[1], user: m[2] } : null;
}
// "u:<user id>:<member no>" or "p:<profile id>" (a search hit) -> its parts.
function partyOf(v: string): { user?: string; memberNo?: number; profile?: string } | null {
  const u = /^u:([0-9a-f-]{36}):(\d{1,12})$/i.exec(v);
  if (u && UUID.test(u[1])) return { user: u[1], memberNo: Number(u[2]) };
  const p = /^p:([0-9a-f-]{36})$/i.exec(v);
  return p && UUID.test(p[1]) ? { profile: p[1] } : null;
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
  if (role === "owner" && text(f, "share")) return { error: "Owner shares in percent aren't switched on yet. Leave the share empty." };
  const starts = day(f, "starts") ?? new Date().toISOString().slice(0, 10);
  const ends = day(f, "ends");
  if (ends && ends < starts) return { error: "The end date is before the start date." };
  const target = party ? partyOf(party) : null;
  // Only members and pages already on HorseGPT can be added; an email or a bare name ties nothing in the backend.
  if (!target) return { error: "Adding people who aren't on HorseGPT yet isn't switched on yet. Invite them to HorseGPT first, then add them here." };
  const page = text(f, "page", 80);
  let code: Code;
  if (pageKind(f) === "profile") {
    if (!UUID.test(page) || !target.memberNo) return { error: "Pick a person for the team. Pages can't join a team." };
    ({ code } = await call("team_add_member", { p_profile: page, p_member_no: target.memberNo, p_role: teamRole(role, access) }));
  } else {
    const animal = await animalId(page);
    if (!animal) return { error: "This horse needs its own HorseGPT page before people can be added. Add it to your horses first." };
    const tieRole = TIE_ROLE[role];
    if (!tieRole) return { error: "Pick what they are to this horse." };
    ({ code } = await call("tie_add", {
      p_animal: animal, p_role: tieRole, p_party_user: target.user ?? null, p_party_profile: target.profile ?? null,
      p_permission: PERMISSION[access], p_start: starts, p_visibility: "members", p_source: "user", p_source_ref: null,
    }));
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
  const { code } = team
    ? await call("team_set_role", { p_profile: team.profile, p_user: team.user, p_role: TEAM_ACCESS_ROLE[access] })
    : await call("tie_set_permission", { p_tie: line, p_permission: PERMISSION[access] });
  done(back, code, "access_saved");
}

export async function makePrimary(f: FormData) {
  const back = safeBack(f.get("back"));
  const { code } = await call("people_make_primary", { p_line: text(f, "line", 90) });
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
  return exact.length === 1 ? exact[0].user_id : null;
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
    const lines: { line_id: string; share_after: number }[] = [];
    for (const id of f.getAll("line").map(String).slice(0, 50)) {
      const after = Number(f.get(`after_${id}`) ?? "");
      if (!Number.isFinite(after) || after < 0 || after > 100) return { error: "Each share must be a number from 0 to 100." };
      lines.push({ line_id: id, share_after: after });
    }
    const { code } = await call("ownership_change_propose", {
      p_page_kind: pageKind(f), p_page: text(f, "page", 80), p_kind: kind, p_lines: lines, p_date_of_sale: date, p_document_path: null,
    });
    if (code === "failed") return { error: "That didn't send. Check your signal and try again." };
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
  const { code } = await call("animal_transfer_cancel", { p_transfer: text(f, "change", 40) });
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
  if (pageKind(f) === "profile") {
    const { code } = await call("page_access_request", { p_profile: text(f, "page", 80), p_role: role, p_message: text(f, "message", 300) || null });
    return done(back, code, "request_sent");
  }
  const me = await getMe();
  const animal = await animalId(text(f, "page", 80));
  const tieRole = TIE_ROLE[role as Role];
  if (!animal || !tieRole || !me) redirect(withMsg(back, "failed"));
  const { code } = await call("tie_add", {
    p_animal: animal, p_role: tieRole, p_party_user: me.userId, p_party_profile: null, p_permission: "view", p_start: null,
    p_visibility: "members", p_source: "user", p_source_ref: null,
  });
  done(back, code, "request_sent");
}
