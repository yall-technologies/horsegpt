"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { isAdminNow } from "../server/admin";
import type { FormState } from "../components/reason-form";
import { parseTestRun } from "../domain/parse-test-run";

const DUPLICATE = "23505";

/** Saves the totals of one finished test run. The database checks admin, the numbers and the reason again. */
export async function saveTestRunAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const reason = String(f.get("reason") ?? "").trim().slice(0, 500);
  if (reason.length < (await readAuditReasonMin())) return { error: "Write a reason that meets the audit reason minimum. It goes in the audit log." };
  const parsed = parseTestRun((name) => String(f.get(name) ?? ""));
  if ("error" in parsed) return { error: parsed.error };
  const sb = await supabaseServer();
  const { error } = await sb.schema("horsegpt").rpc("answer_test_save_run", { p_run: parsed.run, p_reason: reason });
  if (error) return { error: error.code === DUPLICATE ? "That test run is already saved." : "It didn't save. Try again." };
  revalidatePath("/admin/ai");
  revalidatePath("/admin/answer-test");
  return { done: "Saved. It is in the list of test runs now." };
}
