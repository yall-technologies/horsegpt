"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { adminEdit, adminHide, adminMerge, adminSplit } from "@/lib/directory-admin";

// Directory admin actions. Checks: HorseGPT admin here, admin key in the database, reason required, every change logged.
export type AdminState = { ok?: string; error?: string } | null;

async function actor(): Promise<string | null> {
  const me = await getMe();
  return me?.isAdmin ? me.userId : null;
}
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const list = (v: string) => v.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
const fail = (e: unknown): AdminState => ({ error: e instanceof Error ? e.message : "That didn't save. Try again." });

const TEXT = ["name", "type_label", "page_kind", "city", "state", "website", "address", "hours", "description", "listing_group"] as const;
const LISTS = ["phones", "emails", "services", "disciplines"] as const;

export async function saveListing(_: AdminState, f: FormData): Promise<AdminState> {
  const who = await actor();
  if (!who) return { error: "Only HorseGPT admins can change listings." };
  const id = s(f, "listing_id");
  const before = JSON.parse(s(f, "before") || "{}") as Record<string, unknown>;
  const changes: Record<string, unknown> = {};
  for (const k of TEXT) { const v = s(f, k); if (v !== String(before[k] ?? "")) changes[k] = k === "state" ? v.toUpperCase() : v; }
  for (const k of LISTS) { const v = list(s(f, k)); if (v.join("|") !== ((before[k] as string[] | null) ?? []).join("|")) changes[k] = v; }
  const closed = f.get("closed") === "1";
  if (closed !== Boolean(before.closed)) changes.closed = closed;
  const lat = s(f, "lat"), lng = s(f, "lng");
  if (lat !== String(before.lat ?? "") || lng !== String(before.lng ?? "")) {
    if ((lat === "") !== (lng === "")) return { error: "Fill in both latitude and longitude, or clear both." };
    if (lat && (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng)))) return { error: "Latitude and longitude must be numbers." };
    changes.lat = lat ? Number(lat) : null; changes.lng = lng ? Number(lng) : null;
  }
  if (!Object.keys(changes).length) return { error: "Nothing changed." };
  try {
    await adminEdit(who, id, changes, s(f, "reason"));
  } catch (e) { return fail(e); }
  revalidatePath(`/admin/directory/${encodeURIComponent(id)}`);
  return { ok: `Saved ${Object.keys(changes).length} change${Object.keys(changes).length === 1 ? "" : "s"}.` };
}

export async function hideListing(_: AdminState, f: FormData): Promise<AdminState> {
  const who = await actor();
  if (!who) return { error: "Only HorseGPT admins can change listings." };
  const id = s(f, "listing_id");
  const hide = s(f, "hide") === "1";
  try { await adminHide(who, id, hide, s(f, "reason")); } catch (e) { return fail(e); }
  revalidatePath(`/admin/directory/${encodeURIComponent(id)}`);
  return { ok: hide ? "Hidden. It no longer shows in the directory." : "Shown again in the directory." };
}

export async function mergeListing(_: AdminState, f: FormData): Promise<AdminState> {
  const who = await actor();
  if (!who) return { error: "Only HorseGPT admins can change listings." };
  const keep = s(f, "keep"), copy = s(f, "copy");
  if (!copy) return { error: "Paste the listing id of the copy." };
  try { await adminMerge(who, keep, copy, s(f, "reason")); } catch (e) { return fail(e); }
  revalidatePath(`/admin/directory/${encodeURIComponent(keep)}`);
  return { ok: `Merged ${copy} into this listing. Its old page link now opens this one.` };
}

export async function splitListing(_: AdminState, f: FormData): Promise<AdminState> {
  const who = await actor();
  if (!who) return { error: "Only HorseGPT admins can change listings." };
  const copy = s(f, "copy"), back = s(f, "back");
  try { await adminSplit(who, copy, s(f, "reason")); } catch (e) { return fail(e); }
  revalidatePath(`/admin/directory/${encodeURIComponent(back || copy)}`);
  return { ok: `Split ${copy} back out. It shows as its own listing again.` };
}

export async function goToListing(f: FormData) {
  const id = s(f, "id");
  if (id) redirect(`/admin/directory/${encodeURIComponent(id)}`);
}
