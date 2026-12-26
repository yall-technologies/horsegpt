"use server";
import type { StudioFormState } from "@features/admin-studio";
import { adminCall } from "../services/admin-call";

export async function adminSaveOrder(_: StudioFormState, f: FormData): Promise<StudioFormState> {
  const apps = String(f.get("apps") ?? "").split(",").filter(Boolean);
  const r = await adminCall("admin_apps_order", { p_apps: apps, p_reason: String(f.get("reason") ?? "").trim() });
  return r.ok ? { done: "New order saved." } : { error: r.error };
}
