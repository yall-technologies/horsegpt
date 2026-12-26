"use server";
import type { StudioFormState } from "@features/admin-studio";
import { adminCall } from "../services/admin-call";
import { readAdminApps } from "../services/admin-read-apps";

export async function adminSaveShare(_: StudioFormState, f: FormData): Promise<StudioFormState> {
  const key = String(f.get("key") ?? "");
  const sent = String(f.get("rollout_pct") ?? "").trim();
  if (sent === "") return { error: "Type a number first." };
  const apps = await readAdminApps();
  const row = apps.rows.find((a) => a.app_key === key);
  if (!row) return { error: "That didn't save. Try again in a minute." };
  if (Number(sent) === row.rollout_pct) return { error: "Nothing changed." };
  const r = await adminCall("admin_app_save", { p_app: key, p_patch: { rollout_pct: Number(sent) }, p_reason: String(f.get("reason") ?? "").trim() }, key);
  return r.ok ? { done: "Share of members saved." } : { error: r.error };
}
