"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import { pageIdBySlug, setAudienceDefault, setFlag, setItemOff, setOfficial } from "./admin-data";

export type AdminState = { error?: string; done?: boolean };
const PATH = "/admin/social";
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
// "/profiles/sample-farm/edit" or "sample-farm" -> "sample-farm".
const slugFrom = (s: string) => s.replace(/^.*\/profiles\//, "").replace(/\/.*$/, "");

async function run(work: () => Promise<{ ok: true } | { ok: false; error: string }>): Promise<AdminState> {
  if (!(await getMe())?.isAdmin) return { error: "Admins only." };
  const r = await work();
  if (!r.ok) return { error: r.error };
  revalidatePath(PATH);
  return { done: true };
}

export async function flagAction(_: AdminState, f: FormData): Promise<AdminState> {
  const key = text(f, "key");
  if (!/^social_[a-z_]+$/.test(key)) return { error: "Reload the page and try again." };
  return run(() => setFlag(key, f.get("on") === "1", text(f, "reason")));
}
export async function audienceAction(_: AdminState, f: FormData): Promise<AdminState> {
  return run(() => setAudienceDefault(text(f, "key"), text(f, "audience"), text(f, "reason")));
}
export async function officialAction(_: AdminState, f: FormData): Promise<AdminState> {
  const raw = text(f, "page");
  const id = isUuid(raw) ? raw : await pageIdBySlug(slugFrom(String(raw)));
  if (!id) return { error: "No page with that address." };
  return run(() => setOfficial(id, f.get("on") !== "0", text(f, "reason")));
}
export async function itemOffAction(_: AdminState, f: FormData): Promise<AdminState> {
  const id = text(f, "id");
  const kind = f.get("kind") === "community" ? "community" : "stream";
  if (!isUuid(id)) return { error: "Reload the page and try again." };
  return run(() => setItemOff(kind, id, f.get("off") === "1", text(f, "reason")));
}
