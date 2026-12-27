"use server";
import { INVOICE } from "../config/invoice-limits";
import { dayIn, idIn, isId, oneOf, text, type Result } from "../domain/form";
import { priceFrom, qtyFrom } from "../domain/invoice";
import { runSave } from "../services/run-save";
import { WORDS } from "../config/money-limits";

const SOURCES = ["board", "expense", "care", "lesson", "other"] as const;
const no = (message: string) => ({ ok: false, message });
type LineIn = { description: string; qty: number; unit_cents: number; animal_id: string | null; expense_id: string | null; care_record_id: string | null; source_kind: string };

/** A new draft, or a draft changed: who it is for, its lines, the due day and notes. Answers with its id. */
export async function saveInvoice(f: FormData): Promise<(NonNullable<Result> & { id?: string }) | null> {
  const current = idIn(f, "invoice");
  const barn = idIn(f, "barn");
  const who = text(f, "client", WORDS.name);
  const [from, clientId] = [who.slice(0, 2), who.slice(2)];
  if (!barn) return no("Pick the barn books first.");
  if ((from !== "u:" && from !== "c:") || !isId(clientId)) return no("Pick who it is for. Add them first if they aren't listed.");
  const all = (name: string) => f.getAll(name).map((v) => String(v).trim());
  const [words, qty, price, horse, source, expense, visit] = ["line_words", "line_qty", "line_price", "line_horse", "line_source", "line_expense", "line_visit"].map(all);
  if (!words?.length) return no("Add a line first.");
  if (words.length > INVOICE.lines) return no("That is too many lines for one invoice. Make a second one.");
  const lines: LineIn[] = [];
  for (const [i, w] of words.entries()) {
    const q = qtyFrom(qty?.[i] ?? "");
    const p = priceFrom(price?.[i] ?? "");
    if (!w) return no("Every line needs words for what it is.");
    if (q === null) return no("Every line needs how many, like 1 or 2.5.");
    if (p === null) return no("Every line needs a price, like 650 or 650.00.");
    lines.push({
      description: w.slice(0, INVOICE.words), qty: q, unit_cents: p,
      animal_id: isId(horse?.[i]) ? horse[i] : null, expense_id: isId(expense?.[i]) ? expense[i] : null,
      care_record_id: isId(visit?.[i]) ? visit[i] : null,
      source_kind: SOURCES.find((s) => s === source?.[i]) ?? "other",
    });
  }
  const due = text(f, "due", WORDS.day);
  if (due && !dayIn(f, "due")) return no("Pick the due day, or leave it empty.");
  const kind = oneOf(f, "kind", ["invoice", "estimate"] as const) ?? "invoice";
  let id: string | undefined;
  const r = await runSave("invoice save", async (sb) => {
    const { data, error } = await sb.rpc("invoice_save", { p_id: current, p: {
      barn_id: barn, client_user_id: from === "u:" ? clientId : "", client_id: from === "c:" ? clientId : "", kind,
      due_on: due, notes: text(f, "notes", WORDS.notes), lines,
    } });
    id = typeof data === "string" ? data : undefined;
    return { error, message: "Draft saved. Nothing goes out until you send it." };
  });
  return r && { ...r, id };
}
