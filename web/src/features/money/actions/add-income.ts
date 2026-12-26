"use server";
import { addDays, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { addRecordFiles } from "@features/uploads-documents/server";
import { horseChoices } from "../data/horses";
import { dollars } from "../domain/dollars";
import { dayAndAmount } from "../domain/expense-fields";
import { idIn, oneOf, text, type Result } from "../domain/form";
import { PAID_HOW_KEYS } from "../domain/line";
import { uploadedFiles } from "../domain/uploaded";
import { WORDS } from "../config/money-limits";
import { runSave } from "../services/run-save";

export async function addIncomeAction(f: FormData): Promise<Result> {
  if (!(await readLiveFlag("money_books"))) return { ok: false, message: "Writing down money in is switched off." };
  const barnId = idIn(f, "barn"), categoryId = idIn(f, "category"), horse = idIn(f, "horse");
  if (!categoryId) return { ok: false, message: "Pick a category." };
  const x = dayAndAmount(f, addDays(todayIn(await getTz()), 1));
  if ("problem" in x) return { ok: false, message: x.problem };
  const horseId = horse && (await horseChoices(barnId)).some((h) => h.id === horse) ? horse : null;
  return runSave("add income", async (sb, userId) => {
    const cat = await sb.from("barnledger_categories").select("category_key").eq("id", categoryId).eq("kind", "income").maybeSingle();
    if (!cat.data) return { error: cat.error ?? { message: "HG_NOT_FOUND: pick a category" }, message: "" };
    const made = await sb.from("barnledger_entries").insert({
      owner_id: userId, barn_uuid: barnId, horse_uuid: horseId, category_key: (cat.data as { category_key: string }).category_key, amount_cents: x.cents,
      occurred_on: x.day, memo: text(f, "notes", WORDS.notes) || null, payer: text(f, "payer") || null, paid_how: oneOf(f, "paid_how", PAID_HOW_KEYS),
    }).select("id").single();
    if (made.error || !made.data) return { error: made.error ?? { message: "" }, message: "" };
    const filed = await addRecordFiles("other", (made.data as { id: string }).id, uploadedFiles(f));
    return { message: `Wrote down ${dollars(x.cents)} in.${filed ? "" : " The files didn't attach. Open the line and try again."}` };
  });
}
