"use server";
import { addDays, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { addRecordFiles } from "@features/uploads-documents/server";
import { horseChoices } from "../data/horses";
import { dayAndAmount } from "../domain/expense-fields";
import { idIn, oneOf, text, type Result } from "../domain/form";
import { PAID_HOW_KEYS } from "../domain/line";
import { uploadedFiles } from "../domain/uploaded";
import { WORDS } from "../config/money-limits";
import { runSave } from "../services/run-save";

export async function saveIncomeLineAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id"), categoryId = idIn(f, "category"), horse = idIn(f, "horse");
  if (!id || !categoryId) return { ok: false, message: "Pick a category." };
  const x = dayAndAmount(f, addDays(todayIn(await getTz()), 1));
  if ("problem" in x) return { ok: false, message: x.problem };
  return runSave("change income", async (sb) => {
    const read = await sb.from("barnledger_entries").select("barn_uuid,horse_uuid").eq("id", id).maybeSingle();
    if (!read.data) return { error: read.error ?? { message: "HG_NOT_FOUND: that line is gone" }, message: "" };
    const old = read.data as { barn_uuid: string | null; horse_uuid: string | null };
    const horseId = horse && (horse === old.horse_uuid || (await horseChoices(old.barn_uuid)).some((h) => h.id === horse)) ? horse : null;
    const cat = await sb.from("barnledger_categories").select("category_key").eq("id", categoryId).eq("kind", "income").maybeSingle();
    if (!cat.data) return { error: cat.error ?? { message: "HG_NOT_FOUND: pick a category" }, message: "" };
    const saved = await sb.from("barnledger_entries").update({
      category_key: (cat.data as { category_key: string }).category_key, amount_cents: x.cents, occurred_on: x.day, horse_uuid: horseId,
      payer: text(f, "payer") || null, paid_how: oneOf(f, "paid_how", PAID_HOW_KEYS), memo: text(f, "notes", WORDS.notes) || null,
    }).eq("id", id).select("id");
    if (saved.error || !saved.data?.length) return { error: saved.error ?? { message: "row-level security" }, message: "" };
    const filed = await addRecordFiles("other", id, uploadedFiles(f));
    return { message: `Changes saved.${filed ? "" : " The files didn't attach."}` };
  });
}
