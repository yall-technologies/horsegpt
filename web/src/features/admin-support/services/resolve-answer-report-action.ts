"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { FormState } from "../components/reason-form";
import { adminReason } from "./admin-reason";

const UUID = /^[0-9a-f-]{36}$/i;
const DONE: Record<string, string> = { fixed: "Marked fixed.", no_action: "Closed. The answer was right.", added_to_test: "Added to the weekly answer test." };

// Closes one reported answer with what was found. "Add to the test" also puts its question in the weekly answer test.
export async function resolveAnswerReportAction(_: FormState, f: FormData): Promise<FormState> {
  const found = await adminReason(f);
  if ("error" in found) return found;
  const id = String(f.get("id") ?? "");
  const status = String(f.get("action") ?? "");
  const done = DONE[status];
  if (!UUID.test(id) || !done) return { error: "Reload the page and try again." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_answer_report_resolve", { p_id: id, p_status: status, p_note: found.reason });
  if (error?.message.includes("HG_NOT_OPEN")) return { error: "Someone already closed this one. Reload the page." };
  if (error?.message.includes("HG_NO_QUESTION")) return { error: "This one has no question to add. Pick another answer." };
  if (error) return { error: "That didn't save. Try again." };
  revalidatePath("/admin/answer-test");
  revalidatePath("/admin");
  return { done };
}
