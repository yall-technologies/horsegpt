"use server";
import { HAUL_MAX } from "../components/haul-limits";
import { quoteHaul } from "../data/haul-requests";
import { no, centsIn, textOrNull, uuidOrNull, type FormResult } from "../domain/form";
import { refresh } from "../server/haul-shared";

export async function quoteHaulAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "request");
  const price = centsIn(f, "price");
  if (!id) return no("That isn't there any more.");
  if (price === "bad" || price === null) return no("Put in your price. Use 0 if you'd do it for free.");
  const r = await quoteHaul(id, price, textOrNull(f, "note", HAUL_MAX.quoteNote));
  if (!r.ok) return no(r.error);
  refresh();
  return { ok: true, message: "Your price is sent." };
}
