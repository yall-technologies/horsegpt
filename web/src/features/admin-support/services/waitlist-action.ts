"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { FormState } from "../components/reason-form";
import { adminReason } from "./admin-reason";

/** Marks someone on the waitlist invited, closed or waiting again. Sends nothing. */
export async function waitlistAction(_: FormState, f: FormData): Promise<FormState> {
  const said = await adminReason(f);
  if ("error" in said) return { error: said.error };
  const { error } = await (await supabaseServer()).rpc("admin_waitlist_set", { p_id: String(f.get("id") ?? ""), p_status: String(f.get("action") ?? ""), p_reason: said.reason });
  if (error) return { error: "That didn't save. Reload the page and try again." };
  revalidatePath("/admin/waitlist");
  return { done: "Saved." };
}
