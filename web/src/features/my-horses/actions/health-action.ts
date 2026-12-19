"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";
import { NAME_TEXT, SHORT_TEXT } from "../domain/text-limits";

const BACK = "/admin/my-horses/health";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PER = new Set(["hour", "day", "week"]);

// Health card: acknowledge an open alert, or change one alert rule (its line, how often, on or off). Both logged.
export async function myHorsesHealthAction(form: FormData) {
  const sb = await supabaseServer();
  const tool = String(form.get("tool") ?? "");
  let error: string | null = "That didn't save. Try again.";
  if (tool === "ack" && UUID.test(String(form.get("alert") ?? ""))) {
    const r = await sb.rpc("admin_ack_alert", { p_alert: String(form.get("alert")) });
    error = r.error ? "That didn't save. Try again." : null;
  } else if (tool === "rule") {
    const raw = String(form.get("alert_over") ?? "").trim();
    const over = raw === "" ? null : Number(raw);
    const per = String(form.get("per") ?? "");
    if (over === null || Number.isFinite(over)) {
      const r = await sb.rpc("my_horses_alert_rule_save", { p_measure: String(form.get("measure") ?? "").slice(0, SHORT_TEXT),
        p_target: String(form.get("target") ?? "").slice(0, NAME_TEXT), p_alert_over: over, p_per: PER.has(per) ? per : null, p_active: form.get("active") === "on" });
      error = r.error ? (/Admins only/.test(r.error.message) ? "Only admins can change this." : "Check the values and try again.") : null;
    }
  }
  revalidatePath(BACK);
  redirect(`${BACK}?${error ? `error=${encodeURIComponent(error)}` : "saved=1"}`);
}
