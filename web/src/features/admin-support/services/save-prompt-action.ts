"use server";
import { revalidatePath } from "next/cache";
import { forgetPrompts } from "@core/ai/prompts";
import { supabaseServer } from "@core/supabase/server";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { isAdminNow } from "../server/admin";
import type { FormState } from "../components/reason-form";
import { promptProblem } from "../domain/check-prompt";

const KEY = /^[a-z0-9_.]{2,80}$/;
const LONGEST_REASON = 500;

/** Saves new wording as the next version, or goes back to the version before. Old versions are kept. */
export async function savePromptAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const key = String(f.get("key") ?? ""), reason = String(f.get("reason") ?? "").trim().slice(0, LONGEST_REASON);
  if (!KEY.test(key)) return { error: "Reload the page and try again." };
  const min = await readAuditReasonMin();
  if (reason.length < min) return { error: `Write a reason of at least ${min} letters. It is kept with the new version.` };
  const sb = (await supabaseServer()).schema("horsegpt");
  const { data: now } = await sb.from("prompts").select("body,version").eq("key", key).eq("active", true).maybeSingle();
  if (!now) return { error: "That instruction is gone. Reload the page." };
  if (String(now.version) !== String(f.get("version"))) return { error: "Someone changed this since you opened it. Reload the page to see the new wording." };
  let text = String(f.get("body") ?? "");
  if (f.get("action") === "back") {
    const { data: old } = await sb.from("prompts").select("body").eq("key", key).eq("version", Number(f.get("before"))).maybeSingle();
    if (!old) return { error: "There is no earlier version. Reload the page." };
    text = String(old.body);
  } else {
    text = text.replace(/\r\n/g, "\n");
    if (text === now.body) return { error: "Nothing changed yet." };
  }
  const problem = promptProblem(text, String(now.body));
  if (problem) return { error: problem };
  const { error } = await sb.rpc("prompt_publish", { p_key: key, p_body: text, p_notes: reason });
  if (error) return { error: "It didn't save. Try again." };
  forgetPrompts();
  revalidatePath("/admin/settings");
  return { done: "Saved as a new version. Questions use it within a minute." };
}
