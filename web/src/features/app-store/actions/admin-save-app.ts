"use server";
import type { StudioFormState } from "@features/admin-studio";
import { appPatch } from "../domain/admin-patch";
import { adminCall } from "../services/admin-call";
import { readAdminApps } from "../services/admin-read-apps";

export async function adminSaveApp(_: StudioFormState, f: FormData): Promise<StudioFormState> {
  const key = String(f.get("key") ?? "");
  // Read again first, so only what really differs from the row right now is sent.
  const apps = await readAdminApps();
  if (apps.state !== "ok") return { error: "That didn't save. Try again in a minute." };
  const row = apps.rows.find((a) => a.app_key === key);
  if (!row) return { error: "This app isn't here anymore." };
  const patch = appPatch(row, f);
  if (Object.keys(patch).length === 0) return { error: "Nothing changed." };
  const r = await adminCall("admin_app_save", { p_app: key, p_patch: patch, p_reason: String(f.get("reason") ?? "").trim() }, key);
  return r.ok ? { done: "App saved." } : { error: r.error };
}
