import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";
import type { Access, Role } from "@/lib/people";
import { isMissing } from "@core/data/safe";

export type Code = "ok" | "not_ready" | "failed" | "frozen" | "not_allowed" | "cooldown" | "over_100" | "already" | "too_many" | "one_holding";

// The number Admin set, as the database names it in its answer ("wait 7 days", "list 1 to 20 owners").
const numberIn = (message: string, unit: string) => new RegExp(`(\\d+) ${unit}`).exec(message)?.[1];

export async function call(fn: string, args: Record<string, unknown>): Promise<{ code: Code; data: unknown; limit?: string }> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc(fn, args);
    if (!error) return { code: "ok", data };
    if (isMissing(error)) return { code: "not_ready", data: null };
    const m = (error.message ?? "").toLowerCase();
    if (m.includes("frozen") || m.includes("under review")) return { code: "frozen", data: null };
    if (m.includes("hg_cool_down")) return { code: "cooldown", data: null, limit: numberIn(m, "days") };
    if (m.includes("hg_bad_lines: list 1 to")) return { code: "too_many", data: null, limit: numberIn(m, "owners") };
    if (m.includes("hg_already")) return { code: "already", data: null };
    if (m.includes("hg_too_many")) return { code: "too_many", data: null };
    if (m.includes("hg_one_holding")) return { code: "one_holding", data: null };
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
export function safeBack(v: FormDataEntryValue | null, fallback = "/horses") {
  const s = String(v ?? "");
  return s.startsWith("/") && !s.startsWith("//") && s.length < 400 ? s : fallback;
}
export function withMsg(path: string, msg: string) {
  const [p = "", hash] = path.split("#");
  return `${p}${p.includes("?") ? "&" : "?"}msg=${msg}${hash ? `#${hash}` : ""}`;
}
export const text = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
export const day = (f: FormData, k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(text(f, k, 10)) ? text(f, k, 10) : null);
export const pageKind = (f: FormData) => (text(f, "page_kind") === "profile" ? "profile" : "animal");
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function done(back: string, code: Code, okMsg: string) {
  revalidatePath("/", "layout");
  redirect(withMsg(back, code === "ok" ? okMsg : code === "cooldown" || code === "over_100" ? "failed" : code));
}

// The screens' roles and access -> the backend's words (see lib/data/page-people.ts).
export const TIE_ROLE: Partial<Record<Role, string>> = {
  owner: "co_owner", lessee: "lessee", breeder: "breeder", trainer: "trainer", rider: "rider", lives_at: "lives_at", stands_at: "standing_location",
  nominator: "nominator", agent: "agent", stallion_manager: "stallion_manager", manager: "barn_manager", care_provider: "vet", staff: "staff", client: "client",
};
export const PERMISSION: Record<Access, string> = { "Full owner": "manage", "Can edit": "edit", "Can add records": "view", "Can view": "view" };
export function teamRole(role: Role, access: Access): string {
  if (role === "client") return "client";
  if (role === "care_provider") return "vet";
  return access === "Full owner" || access === "Can edit" ? "admin" : access === "Can add records" ? "staff" : "viewer";
}
// What a join request asks for: owners and managers ask to run the page (admin), workers to add records (staff).
// The page's owner says yes or no; they can change the access after.
export function joinRole(role: Role): string {
  if (role === "client") return "client";
  if (role === "care_provider") return "vet";
  if (role === "owner" || role === "manager") return "admin";
  if (role === "staff" || role === "trainer" || role === "agent") return "staff";
  return "viewer";
}
export const TEAM_ACCESS_ROLE: Record<Access, string> = { "Full owner": "admin", "Can edit": "admin", "Can add records": "staff", "Can view": "viewer" };

// A horse page address ("a-<uuid>" or a registry id) -> the horse id. Only horses with a HorseGPT page have people.
export async function animalId(ref: string): Promise<string | null> {
  const m = /^a-([0-9a-f-]{36})$/i.exec(ref);
  if (m && UUID.test((m[1] ?? ""))) return (m[1] ?? "");
  if (UUID.test(ref)) return ref;
  const sb = await supabaseServer();
  const { data } = await sb.from("horse_links").select("animal_id").eq("registry_horse_id", ref.slice(0, 80)).maybeSingle();
  return (data as { animal_id?: string } | null)?.animal_id ?? null;
}
// "t:<profile id>:<user id>" (a team line) -> its parts.
export function teamLine(line: string): { profile: string; user: string } | null {
  const m = /^t:([0-9a-f-]{36}):([0-9a-f-]{36})$/i.exec(line);
  return m && UUID.test((m[1] ?? "")) && UUID.test((m[2] ?? "")) ? { profile: (m[1] ?? ""), user: (m[2] ?? "") } : null;
}
// "u:<user id>:<member no>" or "p:<profile id>" (a search hit) -> its parts.
export function partyOf(v: string): { user?: string; memberNo?: number; profile?: string } | null {
  const u = /^u:([0-9a-f-]{36}):(\d{1,12})$/i.exec(v);
  if (u && UUID.test((u[1] ?? ""))) return { user: u[1], memberNo: Number(u[2]) };
  const p = /^p:([0-9a-f-]{36})$/i.exec(v);
  return p && UUID.test((p[1] ?? "")) ? { profile: p[1] } : null;
}
