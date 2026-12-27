"use server";
import { runSave } from "@features/money/server";
import { cents, day, id as idIn, ticked, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { BOXES } from "../config/cover-limits";

const AMOUNTS = [["covers", "covers_cents"], ["deductible", "deductible_cents"], ["premium", "premium_cents"]] as const;
const BAD_AMOUNT = "Type each amount as dollars, like 500 or 500.50.";

/** Adds an insurance policy or changes one, with its extra cover. The database also sets the reminder before it ends. */
export async function policySaveAction(f: FormData): Promise<FormResult> {
  const kind = words(f, "kind", BOXES.stamp);
  if (!kind) return { ok: false, message: "Pick the kind of insurance." };
  const money: Record<string, number | null> = {};
  for (const [box, column] of AMOUNTS) {
    money[column] = cents(f, box);
    if (typedButBad(f, box, money[column])) return { ok: false, message: BAD_AMOUNT };
  }
  for (const box of ["starts", "ends"]) if (typedButBad(f, box, day(f, box))) return { ok: false, message: "Check the start and end days." };
  const hours = whole(f, "notice_hours");
  if (typedButBad(f, "notice_hours", hours) || hours === 0) return { ok: false, message: "Type the hours as a number, like 24." };
  const covers = f.getAll("cover").map(String);
  if (covers.some((k) => typedButBad(f, `cover_limit_${k}`, cents(f, `cover_limit_${k}`)))) return { ok: false, message: BAD_AMOUNT };
  const p = {
    ...money, kind_key: kind, barn_id: idIn(f, "barn"), animal_id: idIn(f, "horse"), company: words(f, "company", BOXES.company), policy_no: words(f, "number", BOXES.number),
    agent: words(f, "agent", BOXES.agent), claim_phone: words(f, "claim_phone", BOXES.phone), notes: words(f, "notes", BOXES.notes), starts_on: day(f, "starts"), ends_on: day(f, "ends"),
    notice_hours: hours, agent_page_id: idIn(f, "agent_page"), paper_upload_id: idIn(f, "paper"), show_insured: ticked(f, "show_insured"),
    covers: covers.map((key) => ({ key, limit_cents: cents(f, `cover_limit_${key}`), note: words(f, `cover_note_${key}`, BOXES.coverNote) })),
  };
  const id = idIn(f, "id");
  return runSave("policy save", async (sb) => {
    const { error } = await sb.rpc("cover_policy_save", { p_id: id, p });
    return { error, message: id ? "Saved." : "Added." };
  });
}
