"use server";
import type { StudioFormState } from "@features/admin-studio";
import { adminCall } from "../services/admin-call";

export async function adminSetSwitch(_: StudioFormState, f: FormData): Promise<StudioFormState> {
  const enabled = f.get("enabled") === "true";
  const r = await adminCall<string>("admin_set_flag", {
    p_key: String(f.get("switch") ?? ""), p_enabled: enabled, p_note: String(f.get("reason") ?? "").trim(),
  }, String(f.get("key") ?? ""));
  if (!r.ok) return { error: r.error };
  if (r.data === "confirm_needed") {
    return { error: "Not on yet. This one touches money, so it needs a second yes. Press the button again within 10 minutes." };
  }
  if (r.data === "unchanged") return { done: enabled ? "It was already on. Nothing changed." : "It was already off. Nothing changed." };
  return { done: enabled ? "The app is on." : "The app is off." };
}
