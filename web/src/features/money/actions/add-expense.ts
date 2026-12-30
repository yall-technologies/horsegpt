"use server";
import { revalidatePath } from "next/cache";
import { addDays, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { parseLinks } from "@features/uploads-documents";
import { addRecordFiles, saveLinks } from "@features/uploads-documents/server";
import { horseChoices } from "../data/horses";
import { dollars } from "../domain/dollars";
import { expenseFields } from "../domain/expense-fields";
import { idIn, text, type Result } from "../domain/form";
import { uploadedFiles } from "../domain/uploaded";
import { LINKS_TEXT } from "../config/books-limits";
import { runSave } from "../services/run-save";

export async function addExpenseAction(f: FormData): Promise<Result> {
  const barnId = idIn(f, "barn"), categoryId = idIn(f, "category");
  if (!categoryId) return { ok: false, message: "Pick a category." };
  const horses = await horseChoices(barnId);
  const x = expenseFields(f, addDays(todayIn(await getTz()), 1), new Set(horses.map((h) => h.id)));
  if ("problem" in x) return { ok: false, message: x.problem };
  const result = await runSave("add expense", async (sb) => {
    const cat = await sb.from("barnledger_categories").select("label,base_kind").eq("id", categoryId).eq("kind", "expense").maybeSingle();
    if (!cat.data) return { error: cat.error ?? { message: "HG_NOT_FOUND: pick a category" }, message: "" };
    const { label, base_kind } = cat.data as { label: string; base_kind: string };
    const made = await sb.from("expenses").insert({
      barn_id: barnId, category_id: categoryId, kind: base_kind, amount_cents: x.cents, spent_on: x.day, vendor: x.vendor, notes: x.notes,
      business_pct: x.businessPct, paid_how: x.paidHow, animal_id: x.parts.length === 1 ? x.parts[0]?.animalId : null,
    }).select("id").single();
    if (made.error || !made.data) return { error: made.error ?? { message: "" }, message: "" };
    const id = (made.data as { id: string }).id;
    if (x.parts.length > 1) {
      const split = await sb.from("expense_splits").insert(x.parts.map((p) => ({ expense_id: id, animal_id: p.animalId, amount_cents: p.cents })));
      if (split.error) {
        await sb.from("expenses").delete().eq("id", id); // never leave a bill without its parts
        return { error: split.error, message: "" };
      }
    }
    const files = uploadedFiles(f);
    const filed = await addRecordFiles("expense", id, files);
    const extra = parseLinks(text(f, "links", LINKS_TEXT));
    const linked = extra.length ? await saveLinks("expense", id, extra) : { ok: true };
    const warn = !filed || !linked.ok ? " The expense is saved, but the files or links didn't attach. Open it and try again." : "";
    const names = x.parts.map((p) => horses.find((h) => h.id === p.animalId)?.name ?? "A horse");
    const who = names.length > 1 ? `, split between ${names.join(" and ")} (${x.parts.map((p) => dollars(p.cents)).join(" and ")})` : names.length ? ` for ${names[0]}` : "";
    return { message: `Saved ${dollars(x.cents)} for ${label.toLowerCase()}${who}.${warn}` };
  });
  if (result?.ok) revalidatePath("/care/[horseId]", "page");
  return result;
}
