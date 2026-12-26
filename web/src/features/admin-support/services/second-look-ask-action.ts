"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { isRowId } from "../domain/hidden-reason";

const MIN_BODY = 3;
const MAX_BODY = 1000;
export type AskState = { error?: string; done?: boolean; body?: string };

export async function secondLookAskAction(_: AskState, f: FormData): Promise<AskState> {
  const report = String(f.get("report_id") ?? "");
  const body = String(f.get("body") ?? "").trim();
  if (!isRowId(report)) return { error: "Reload the page and try again." };
  if (body.length < MIN_BODY || body.length > MAX_BODY) return { error: "Write a few words about why, up to 1,000 letters.", body };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("second_look_ask", { p_report: report, p_body: body });
  if (error) {
    return { error: error.message.includes("HG_NOT_OPEN") ? "A second look can't be asked for on this one. Reload the page." : "It didn't send. Nothing changed. Try again.", body };
  }
  revalidatePath("/support/hidden");
  return { done: true };
}
