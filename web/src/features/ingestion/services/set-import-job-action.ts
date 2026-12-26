"use server";
import { revalidatePath } from "next/cache";
import { adminRpc } from "@core/admin/admin-rpc";
import type { FormState } from "@features/admin-support";
import { MS_PER_SECOND, PAGES, SECONDS } from "../config/limits";

const inRange = (n: number, r: { min: number; max: number }) => Number.isInteger(n) && n >= r.min && n <= r.max;

/** Turns one import on or off and changes how much it does each run. */
export async function setImportJobAction(_: FormState, f: FormData): Promise<FormState> {
  const pages = Number(f.get("pages"));
  const seconds = Number(f.get("seconds"));
  if (!inRange(pages, PAGES)) return { error: `Pages for each run must be a whole number from ${PAGES.min} to ${PAGES.max}.` };
  if (!inRange(seconds, SECONDS)) return { error: `Seconds to wait must be a whole number from ${SECONDS.min} to ${SECONDS.max}.` };
  const res = await adminRpc(f, (sb, reason) => sb.rpc("admin_import_job_set", {
    p_slug: String(f.get("slug") ?? ""), p_enabled: f.get("enabled") === "true",
    p_pages: pages, p_timeout_ms: seconds * MS_PER_SECOND, p_reason: reason,
  }));
  if ("error" in res) return { error: res.error };
  if (res.data !== true) return { error: "That job is gone. Reload the page." };
  revalidatePath("/admin/ingestion");
  return { done: "Saved." };
}
