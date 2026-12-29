"use server";
import { addDays, longDate } from "@/lib/care-dates";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { liveNumbers } from "@core/policy/live";
import { dollars } from "../domain/dollars";
import { centsIn, dayIn, idIn, text, type Result } from "../domain/form";

/** Asked before a new expense saves: the same amount to the same place a few days apart may be the same bill. ok = nothing like it. */
export async function sameBillAction(f: FormData): Promise<Result> {
  const day = dayIn(f, "date"), cents = centsIn(f, "amount"), barnId = idIn(f, "barn"), categoryId = idIn(f, "category");
  const vendor = text(f, "vendor").toLowerCase();
  const fine = { ok: true, message: "" };
  if (!day || !cents) return fine;
  try {
    const { sb, userId } = await db();
    if (!userId) return fine;
    const { money_duplicate_days: days } = await liveNumbers(["money_duplicate_days"]);
    const q = sb.from("expenses").select("spent_on,vendor,category_id").eq("amount_cents", cents).gte("spent_on", addDays(day, -days)).lte("spent_on", addDays(day, days)).order("spent_on", { ascending: false });
    const r = await loadRows<{ spent_on: string; vendor: string | null; category_id: string | null }>(barnId ? q.eq("barn_id", barnId) : q.is("barn_id", null).eq("created_by", userId));
    // With no name on either, only the same category counts as the same place.
    const hit = r.rows.find((e) => (e.vendor ?? "").trim().toLowerCase() === vendor && (vendor !== "" || e.category_id === categoryId));
    if (!hit) return fine;
    return { ok: false, message: `Is this the same bill? ${dollars(cents)}${hit.vendor ? ` to ${hit.vendor}` : ""} on ${longDate(hit.spent_on)} is already written down.` };
  } catch {
    return fine;
  }
}
