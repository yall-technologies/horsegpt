"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { animalIdOf } from "@/lib/data/rules";
import { LONG_TEXT, NAME_TEXT, SHARE_ROUNDING } from "../domain/text-limits";

export type PartnershipResult = { ok: boolean; message: string } | null;

// Save the racing partnership of a member's horse (the horse's owner only; the database checks it too).
export async function savePartnership(_: PartnershipResult, f: FormData): Promise<PartnershipResult> {
  const ref = String(f.get("ref") ?? "");
  const animalId = animalIdOf(ref);
  if (!animalId) return { ok: false, message: "Racing partnerships can be kept on horses you added to HorseGPT." };
  const name = String(f.get("name") ?? "").trim().slice(0, NAME_TEXT);
  const note = String(f.get("expense_note") ?? "").trim().slice(0, LONG_TEXT);
  const names = f.getAll("partner").map((v) => String(v).trim().slice(0, NAME_TEXT));
  const pcts = f.getAll("pct").map((v) => Number(String(v).replace(",", ".")));
  const managing = Number(f.get("managing"));
  if (name.length < 2) return { ok: false, message: "Give the partnership a name." };
  const partners = names.map((n, i) => ({ name: n, share_pct: pcts[i] ?? Number.NaN, is_managing: i === managing })).filter((p) => p.name || p.share_pct);
  if (partners.length === 0) return { ok: false, message: "Add at least one partner." };
  if (partners.some((p) => !p.name)) return { ok: false, message: "Every partner needs a name." };
  if (partners.some((p) => !Number.isFinite(p.share_pct) || p.share_pct <= 0 || p.share_pct > 100)) return { ok: false, message: "Each share must be more than 0 and at most 100%." };
  const total = Math.round(partners.reduce((s, p) => s + p.share_pct, 0) * SHARE_ROUNDING) / SHARE_ROUNDING;
  if (total !== 100) return { ok: false, message: `Shares add up to ${total}%. They must add up to 100%.` };
  if (partners.filter((p) => p.is_managing).length !== 1) return { ok: false, message: "Pick the managing partner." };

  const sb = await supabaseServer();
  const { error } = await sb.rpc("racing_partnership_save", { p_animal: animalId, p_name: name, p_expense_note: note || null, p_partners: partners });
  if (error) {
    if (error.code === "42501") return { ok: false, message: "Only the horse's owner can change its racing partnership." };
    return { ok: false, message: "It didn't save. Try again in a minute." };
  }
  revalidatePath(`/horses/${encodeURIComponent(ref)}/people/shares/racing`);
  return { ok: true, message: "The racing partnership is up to date." };
}
