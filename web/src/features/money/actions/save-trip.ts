"use server";
import { addDays, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { liveText } from "@core/policy/live";
import { WORDS } from "../config/money-limits";
import { listCategories } from "../data/categories";
import { horseChoices } from "../data/horses";
import { dollars } from "../domain/dollars";
import { dayIn, idsIn, text, type Result } from "../domain/form";
import { mileageCents, mileageNotes } from "../domain/mileage";
import { parseRates, rateOn } from "../domain/mileage-rates";
import { bookForWrite } from "../services/book-for-write";
import { runSave } from "../services/run-save";

const MAX_MILES = 5000;
const MAX_RATE_CENTS = 300;

/** A trip becomes an expense. An empty rate box takes the rate Admin lists for that day. */
export async function saveTrip(f: FormData): Promise<Result> {
  const day = dayIn(f, "date");
  if (!day || day > addDays(todayIn(await getTz()), 1)) return { ok: false, message: "Pick the day you drove. It can't be in the future." };
  const miles = Number(text(f, "miles", WORDS.amount).replace(/,/g, ""));
  if (!(miles > 0 && miles <= MAX_MILES)) return { ok: false, message: "Enter the miles as a number more than 0, like 120." };
  const typed = text(f, "rate", WORDS.amount);
  const rate = typed ? Number(typed) : rateOn(parseRates(await liveText("money_mileage_rates")), day);
  if (rate === null || !(rate > 0 && rate <= MAX_RATE_CENTS)) return { ok: false, message: "Enter the rate in cents a mile." };
  const book = await bookForWrite(f);
  if (!book) return { ok: false, message: "You can look at these books but not change them." };
  const have = new Set((await horseChoices(book.barnId)).map((h) => h.id));
  const horses = idsIn(f, "horse").filter((id) => have.has(id));
  const category = (await listCategories()).find((c) => c.key === "mileage" && !c.mine);
  const cents = mileageCents(miles, rate);
  return runSave("save trip", async (sb) => {
    const made = await sb.from("expenses").insert({
      barn_id: book.barnId, kind: "hauling", category_id: category?.id ?? null, amount_cents: cents, spent_on: day, vendor: "Mileage",
      notes: mileageNotes({ miles, rateCents: rate, route: text(f, "route") }), animal_id: horses.length === 1 ? horses[0] : null,
    }).select("id").single();
    const message = `Saved the trip: ${dollars(cents)}.`;
    if (made.error || horses.length < 2) return { error: made.error, message };
    const id = (made.data as { id: string }).id;
    const each = Math.floor(cents / horses.length);
    const over = cents - each * horses.length;
    const { error } = await sb.from("expense_splits").insert(horses.map((h, i) => ({ expense_id: id, animal_id: h, amount_cents: each + (i < over ? 1 : 0) })));
    if (error) await sb.from("expenses").delete().eq("id", id); // never leave a trip without its parts
    return { error, message };
  });
}
