"use server";
import { change } from "../data/call";
import { id, type FormResult } from "../domain/form";
import { after } from "../services/after";

export async function removeWordAction(_: FormResult, f: FormData): Promise<FormResult> {
  return after(await change("stock_word_remove", { p_id: id(f, "id") }), "Taken off your list. Animals that use it keep it.");
}
