"use server";
import type { StudioFormState } from "@features/admin-studio";
import { adminCall } from "../services/admin-call";

export async function adminDecideMade(_: StudioFormState, f: FormData): Promise<StudioFormState> {
  const pass = f.get("pass") === "true";
  const share = f.get("pct");
  const r = await adminCall("admin_mini_app_decide", {
    p_version: String(f.get("version") ?? ""), p_mark: String(f.get("mark") ?? ""), p_pass: pass, p_pct: share === null || share === "" ? null : Number(share),
    p_reason: String(f.get("reason") ?? "").trim(),
  }, "made");
  if (!r.ok) return { error: r.error };
  return { done: pass ? "Passed. It is live now." : "Sent back. The maker was told why." };
}
