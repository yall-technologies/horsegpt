"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { REPORT_REASONS, safeBack } from "@/lib/safety";

export type ReportState = { error?: string; sent?: boolean };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function reportItem(_: ReportState, form: FormData): Promise<ReportState> {
  const kind = String(form.get("kind") ?? "");
  const id = String(form.get("id") ?? "");
  const reason = String(form.get("reason") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, 1000);
  if (!["profile", "animal", "member"].includes(kind) || !UUID.test(id)) return { error: "That couldn't be reported. Reload the page and try again." };
  if (!REPORT_REASONS.some(([v]) => v === reason)) return { error: "Pick a reason from the list." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("report_item", { p_kind: kind, p_id: id, p_reason: reason, p_note: note || null });
  if (error) {
    if (error.message.includes("HG_REPORT_LIMIT")) return { error: "You've sent 10 reports today. You can send more tomorrow, or email support@horsegpt.com." };
    if (error.message.includes("HG_OWN_ITEM")) return { error: "You can't report your own page, horse or profile." };
    return { error: "The report didn't send. Try again." };
  }
  return { sent: true };
}

export async function blockMember(form: FormData) {
  const id = String(form.get("user_id") ?? "");
  const back = safeBack(form.get("back"));
  if (UUID.test(id)) {
    const sb = await supabaseServer();
    await sb.from("blocks").insert({ blocked: id });
  }
  revalidatePath("/", "layout");
  redirect(back);
}

export async function unblockMember(form: FormData) {
  const id = String(form.get("user_id") ?? "");
  const back = safeBack(form.get("back"), "/account");
  if (UUID.test(id)) {
    const sb = await supabaseServer();
    await sb.from("blocks").delete().eq("blocked", id);
  }
  revalidatePath("/", "layout");
  redirect(back);
}
