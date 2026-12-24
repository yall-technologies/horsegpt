"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { FormState } from "../components/reason-form";
import { adminReason } from "./admin-reason";

const TITLE_MIN = 5;
const TITLE_MAX = 120;

/** Posts a problem to the public status page, or adds an update to one. The words go to the page and the audit log. */
export async function postStatusAction(_: FormState, f: FormData): Promise<FormState> {
  const said = await adminReason(f);
  if ("error" in said) return { error: said.error };
  const notice = String(f.get("notice") ?? "") || null;
  const title = String(f.get("title") ?? "").trim();
  const parts = f.getAll("parts").map(String);
  if (!notice && (title.length < TITLE_MIN || title.length > TITLE_MAX)) return { error: "Write a title of 5 to 120 letters." };
  if (!notice && parts.length === 0) return { error: "Pick at least one part of the app." };
  const { error } = await (await supabaseServer()).rpc("admin_status_post", { p_notice: notice, p_title: title, p_parts: parts, p_state: String(f.get("action") ?? ""), p_body: said.reason });
  if (error) return { error: "It wasn't posted. Reload the page and try again." };
  revalidatePath("/status");
  revalidatePath("/admin/status");
  return { done: "Posted. Everyone can see it on the status page now." };
}
