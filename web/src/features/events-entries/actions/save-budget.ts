"use server";
import { writeBudget } from "../data/budget";
import { isBudget, isBudgetYear } from "../domain/budget";
import { after } from "../services/after";
import { cents, LOST, say, type FormResult } from "../domain/form";

export async function saveBudgetAction(_: FormResult, f: FormData): Promise<FormResult> {
  const year = Number(f.get("year")), clear = f.get("clear") === "1", amount = clear ? null : cents(f, "budget");
  if (!isBudgetYear(year)) return say(false, LOST);
  if (!clear && !isBudget(amount)) return say(false, "Add an amount above zero, like 1500.");
  return after(await writeBudget(year, amount), clear ? "Budget cleared." : "Budget saved.", "/events/mine");
}
