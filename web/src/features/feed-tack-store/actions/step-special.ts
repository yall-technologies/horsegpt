"use server";
import { id, LOST, pick, say, text, ticked, type FormResult } from "@core/forms/read";
import { after, change } from "../data/call";

const PAID = ["cash", "check", "card", "other"] as const, TILL = ["cash", "check", "other", "account"] as const;
const STEPS = { arrived: "Marked as here. We told them if they have an account.", ordered: "Put back to ordered.", done: "Picked up. It's on your books as a sale.", cancelled: "Called off." } as const;

export async function stepSpecial(_: FormResult, f: FormData): Promise<FormResult> {
  const special = id(f, "special"), to = text(f, "to");
  if (!special || !Object.hasOwn(STEPS, to)) return say(false, LOST);
  const how = pick(f, "how", TILL) ?? "cash", charge = how === "account";
  const p = { how: charge ? "other" : how, charge, deposit_back: ticked(f, "deposit_back") };
  return after(await change("store_special_step", { p_special: special, p_to: to, p }), STEPS[to as keyof typeof STEPS]);
}
