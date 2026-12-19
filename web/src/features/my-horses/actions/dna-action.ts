"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";
import { NOTE_TEXT, STORAGE_PATH_TEXT } from "../domain/text-limits";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STEPS = new Set(["ordered", "kit_sent", "sample_received", "result", "papers_issued", "not_matched", "cancelled"]);
const yesNo = (v: FormDataEntryValue | null) => (v === "yes" ? true : v === "no" ? false : null);

// S18: order a DNA kit for a horse (editors), or move an order a step (staff, in Admin Studio).
export async function dnaAction(form: FormData) {
  const sb = await supabaseServer();
  const tool = String(form.get("tool") ?? "");
  if (tool === "start") {
    const horse = String(form.get("horse") ?? "");
    if (!UUID.test(horse)) return;
    const r = await sb.rpc("dna_order_start", { p_animal: horse, p_lab: "uc_davis_vgl" });
    const err = r.error ? (/HG_DNA_OPEN/.test(r.error.message) ? "This horse already has a kit on the way." : /HG_NOT_EDITOR/.test(r.error.message) ? "Only this horse's editors can order a kit." : "That didn't send. Check your signal and try again.") : null;
    revalidatePath(`/horses/a-${horse}/dna`);
    redirect(`/horses/a-${horse}/dna?${err ? `error=${encodeURIComponent(err)}` : "ordered=1"}`);
  }
  const order = String(form.get("order") ?? "");
  const status = String(form.get("status") ?? "");
  if (tool !== "step" || !UUID.test(order) || !STEPS.has(status)) return;
  const r = await sb.rpc("dna_order_step", { p_order: order, p_status: status, p_note: String(form.get("note") ?? "").slice(0, NOTE_TEXT) || null,
    p_sire_ok: yesNo(form.get("sire_ok")), p_dam_ok: yesNo(form.get("dam_ok")), p_papers_path: String(form.get("papers_path") ?? "").slice(0, STORAGE_PATH_TEXT) || null });
  revalidatePath("/admin/my-horses/dna");
  redirect(`/admin/my-horses/dna?${r.error ? `error=${encodeURIComponent("That didn't save. Try again.")}` : "saved=1"}`);
}
