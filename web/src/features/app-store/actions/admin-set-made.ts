"use server";
import type { StudioFormState } from "@features/admin-studio";
import { adminCall } from "../services/admin-call";

const DONE: Readonly<Record<string, string>> = {
  rollout: "Share of members saved.", go_back: "Went back to the version before.", pause: "Paused.", resume: "Open again.", remove: "Removed.",
};

export async function adminSetMade(_: StudioFormState, f: FormData): Promise<StudioFormState> {
  const step = String(f.get("step") ?? "");
  const share = f.get("pct");
  if (step === "rollout" && !share) return { error: "Type a number first." };
  const r = await adminCall("admin_mini_app_set", {
    p_app: String(f.get("app") ?? ""), p_do: step, p_pct: share ? Number(share) : null, p_reason: String(f.get("reason") ?? "").trim(),
  }, "made");
  return r.ok ? { done: DONE[step] ?? "Saved." } : { error: r.error };
}
