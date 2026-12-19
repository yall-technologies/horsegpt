"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { FormState } from "@/components/admin/reason-form";
import { adminReason } from "./admin-reason";

const KEY = /^[a-z0-9_]{2,60}$/;
const SAID: Record<string, string> = {
  on: "Switched on. Works right away.",
  off: "Switched off. Works right away.",
  unchanged: "It was already that way.",
};
const CONFIRM = "This one touches money. To confirm, press Switch on again within 10 minutes (write the reason again).";

/** Flips one switch through admin_set_flag (admin check, owner-only money switches, audit log in the database). */
export async function saveSwitchAction(_: FormState, f: FormData): Promise<FormState> {
  const who = await adminReason(f);
  if ("error" in who) return who;
  const key = String(f.get("key") ?? "");
  const want = String(f.get("action") ?? "");
  if (!KEY.test(key) || (want !== "on" && want !== "off")) return { error: "Reload the page and try again." };
  const sb = await supabaseServer();
  const { data, error } = await sb.schema("horsegpt").rpc("admin_set_flag", { p_key: key, p_enabled: want === "on", p_note: who.reason });
  if (error) return { error: error.message.includes("Only the Owner") ? "Only the Owner can switch this on." : "It didn't save. Try again." };
  if (data === "confirm_needed") return { error: CONFIRM };  // keeps the form and its buttons on screen
  revalidatePath("/admin/switches");
  return { done: SAID[String(data)] ?? "Saved." };
}
