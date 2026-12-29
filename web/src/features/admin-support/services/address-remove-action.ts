"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { isAdminNow } from "../server/admin";
import type { FormState } from "../components/reason-form";

const LINK = /(?:^|\/)([ph])\/([^/?#\s]+)\/?(?:[?#].*)?$/i;

/** Takes a short address away. The reason lands in the audit log. */
export async function addressRemoveAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const [, start = "", words = ""] = LINK.exec(String(f.get("link") ?? "").trim()) ?? [], reason = String(f.get("reason") ?? "").trim();
  if (!words) return { error: "Write the whole address, such as /p/their-address for a page or /h/their-address for a horse." };
  if (reason.length < (await readAuditReasonMin())) return { error: "Write a longer reason. It goes in the audit log." };
  const kind = start.toLowerCase() === "h" ? "horse" : "page";
  const { data, error } = await (await supabaseServer()).rpc("admin_page_address_remove", { p_kind: kind, p_address: words, p_reason: reason });
  if (error) return { error: /HG_NOT_FOUND/.test(error.message) ? "Nobody picked that address. A page's first address, the one it was made with, can't be taken away here." : "That didn't save. Nothing changed. Try again." };
  revalidatePath("/admin/claims");
  return { done: `Taken away: /${start.toLowerCase()}/${String(data)}. It opens nothing now.` };
}
