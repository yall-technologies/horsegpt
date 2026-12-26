"use server";
import { randomUUID } from "node:crypto";
import { liveNumbers, liveText } from "@core/policy/live";
import { parseTaxLines } from "../domain/categories";
import { idIn, oneOf, text, type Result } from "../domain/form";
import { WORDS } from "../config/money-limits";
import { runSave } from "../services/run-save";

/** Adds a category of one set of books, or (with an id) renames it and sets its tax line. */
export async function saveCategoryAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id"), barnId = idIn(f, "barn"), kind = oneOf(f, "kind", ["expense", "income"] as const);
  const label = text(f, "label", WORDS.short);
  if (!label) return { ok: false, message: "Give the category a name." };
  if (!kind) return { ok: false, message: "Pick money out or money in." };
  const lines = parseTaxLines(await liveText(kind === "income" ? "money_income_lines" : "money_expense_lines"));
  const taxLine = lines.find((l) => l.line === f.get("tax_line"))?.line ?? null;
  return runSave("save category", async (sb, userId) => {
    if (id) {
      const r = await sb.from("barnledger_categories").update({ label, tax_line: taxLine }).eq("id", id).select("id");
      if (r.error || !r.data?.length) return { error: r.error ?? { message: "row-level security" }, message: "" };
      return { message: "Category saved." };
    }
    const { money_categories_max: max } = await liveNumbers(["money_categories_max"]);
    const have = await sb.from("barnledger_categories").select("id", { count: "exact", head: true }).eq("owner_id", userId);
    if ((have.count ?? 0) >= max) return { error: { message: `HG_FULL: you can add up to ${max} categories of your own` }, message: "" };
    const r = await sb.from("barnledger_categories").insert({ category_key: `m_${randomUUID()}`, label, kind, owner_id: userId, barn_id: barnId, tax_line: taxLine });
    return { error: r.error, message: `Added ${label}.` };
  });
}
