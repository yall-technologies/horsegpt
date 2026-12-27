"use server";
import { importExpensesCsv } from "@/lib/expense-csv";
import { db } from "@core/data/db";
import { bookCategories } from "../data/book-categories";
import { pickBook } from "../data/books";
import { horseChoices } from "../data/horses";
import { allLines } from "../data/all-lines";
import { text, type Result } from "../domain/form";
import { FILES } from "../config/books-limits";
import { WORDS } from "../config/money-limits";
import { runSave } from "../services/run-save";

const SHOWN_PROBLEMS = 2;

/** Adds the expenses in a CSV file to the open books. Rows already there (same day, amount, name and horse) are skipped. */
export async function importExpensesAction(f: FormData): Promise<Result> {
  const file = f.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a CSV file first. In Excel or Sheets, save the sheet as CSV." };
  if (file.size > FILES.maxImportBytes) return { ok: false, message: "That file is too big. Split it into files under 1 MB." };
  const parsed = importExpensesCsv(await file.text());
  if (!parsed.rows.length) return { ok: false, message: parsed.problems[0]?.message ?? "I didn't find any expenses in that file." };
  const { sb, userId } = await db();
  if (!userId) return { ok: false, message: "Sign in again to save." };
  const { book } = await pickBook(text(f, "book", WORDS.name));
  if (!book.canChange) return { ok: false, message: "You can look at these books but not change them." };
  const days = parsed.rows.map((r) => r.date).sort();
  const [have, horses, categories] = await Promise.all([allLines(book, days[0] ?? "", days.at(-1) ?? ""), horseChoices(book.barnId), bookCategories(book)]);
  if (!have) return { ok: false, message: "I couldn't check what is already saved, so nothing was added. Try again." };
  const byName = new Map(horses.map((h) => [h.name.toLowerCase(), h.id]));
  const seen = new Set<string>();
  const mark = (day: string, cents: number, vendor: string | null, horse: string) => {
    const key = `${day}|${cents}|${(vendor ?? "").toLowerCase()}|`;
    seen.add(`${key}*`);
    seen.add(`${key}${horse}`);
  };
  for (const l of have) {
    if (l.table !== "expenses") continue;
    mark(l.day, l.cents, l.who, "");
    for (const p of l.parts) mark(l.day, p.cents, l.who, p.animalId);
  }
  let skipped = 0, unmatched = 0;
  const fresh: Record<string, unknown>[] = [];
  for (const r of parsed.rows) {
    const horse = r.horse ? byName.get(r.horse.toLowerCase()) : undefined;
    if (seen.has(`${r.date}|${r.cents}|${(r.vendor ?? "").toLowerCase()}|${horse ?? "*"}`)) { skipped++; continue; }
    mark(r.date, r.cents, r.vendor, horse ?? "");
    if (r.horse && !horse) unmatched++;
    const category = categories.rows.find((c) => c.kind === "expense" && c.label.toLowerCase() === r.category?.toLowerCase());
    fresh.push({ barn_id: book.barnId, category_id: category?.id ?? null, kind: category?.baseKind ?? r.kind, amount_cents: r.cents, spent_on: r.date, vendor: r.vendor, notes: r.notes, animal_id: horse ?? null });
  }
  const bad = parsed.problems.length;
  const message = `Added ${fresh.length} expense${fresh.length === 1 ? "" : "s"} from the ${parsed.layout} file.${skipped ? ` ${skipped} already on file, skipped.` : ""}${parsed.moneyIn ? ` ${parsed.moneyIn} money in, not imported.` : ""}${unmatched ? ` ${unmatched} had a horse name I didn't recognize: saved without a horse.` : ""}${bad ? ` ${bad} line${bad === 1 ? "" : "s"} skipped: ${parsed.problems.slice(0, SHOWN_PROBLEMS).map((p) => p.message).join(" ")}` : ""}`;
  return runSave("import", async (client) => (fresh.length ? { error: (await client.from("expenses").insert(fresh)).error, message } : { message }));
}
