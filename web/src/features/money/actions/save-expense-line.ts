"use server";
import { addDays, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { addRecordFiles } from "@features/uploads-documents/server";
import { myBooks } from "../data/books";
import { horseChoices } from "../data/horses";
import { expenseFields } from "../domain/expense-fields";
import { idIn, type Result } from "../domain/form";
import { uploadedFiles } from "../domain/uploaded";
import { runSave } from "../services/run-save";

export async function saveExpenseLineAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id"), categoryId = idIn(f, "category");
  if (!id || !categoryId) return { ok: false, message: "Pick a category." };
  const today = todayIn(await getTz());
  return runSave("change expense", async (sb, userId) => {
    const read = await sb.from("expenses").select("barn_id,created_by,spent_on,animal_id,expense_splits(animal_id,amount_cents)").eq("id", id).maybeSingle();
    const gone = { error: read.error ?? { message: "HG_NOT_FOUND: that line is gone" }, message: "" };
    if (!read.data) return gone;
    const old = read.data as { barn_id: string | null; created_by: string; spent_on: string; animal_id: string | null; expense_splits: { animal_id: string; amount_cents: number }[] };
    // The database locks the bill itself in a closed month but not its parts, so the month is checked here too.
    const books = await myBooks();
    const closed = books.find((b) => !b.shareId && b.barnId === old.barn_id && (old.barn_id !== null || old.created_by === userId))?.closedThrough;
    if (closed && old.spent_on <= closed) return { error: { message: "HG_BOOKS_CLOSED: that month is closed. Open it again under Close a month first" }, message: "" };
    const onIt = [...old.expense_splits.map((s) => s.animal_id), ...(old.animal_id ? [old.animal_id] : [])];
    const allowed = new Set([...(await horseChoices(old.barn_id)).map((h) => h.id), ...onIt]);
    const x = expenseFields(f, addDays(today, 1), allowed);
    if ("problem" in x) return { error: { message: `HG_FORM: ${x.problem.replace(/\.$/, "")}` }, message: "" };
    const cat = await sb.from("barnledger_categories").select("base_kind").eq("id", categoryId).eq("kind", "expense").maybeSingle();
    if (!cat.data) return { error: cat.error ?? { message: "HG_NOT_FOUND: pick a category" }, message: "" };
    const saved = await sb.from("expenses").update({
      category_id: categoryId, kind: (cat.data as { base_kind: string }).base_kind, amount_cents: x.cents, spent_on: x.day, vendor: x.vendor, notes: x.notes,
      business_pct: x.businessPct, paid_how: x.paidHow, animal_id: x.parts.length === 1 ? x.parts[0]?.animalId : null,
    }).eq("id", id).select("id");
    if (saved.error || !saved.data?.length) return { error: saved.error ?? { message: "row-level security" }, message: "" };
    const cleared = await sb.from("expense_splits").delete().eq("expense_id", id);
    if (cleared.error) return { error: cleared.error, message: "" };
    if (x.parts.length > 1) {
      const split = await sb.from("expense_splits").insert(x.parts.map((p) => ({ expense_id: id, animal_id: p.animalId, amount_cents: p.cents })));
      if (split.error) {
        if (old.expense_splits.length) await sb.from("expense_splits").insert(old.expense_splits.map((s) => ({ expense_id: id, ...s })));
        return { error: split.error, message: "" };
      }
    }
    const filed = await addRecordFiles("expense", id, uploadedFiles(f));
    const shares = await sb.from("money_shares").select("id").eq("expense_id", id).limit(1);
    const again = shares.data?.length ? " Co-owners' parts were worked out before this change: split it with them again." : "";
    return { message: `Changes saved.${filed ? "" : " The files didn't attach."}${again}` };
  });
}
