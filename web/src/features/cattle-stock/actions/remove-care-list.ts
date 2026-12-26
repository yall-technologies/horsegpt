"use server";
import { change } from "../data/call";
import { id, type FormResult } from "../domain/form";
import { after } from "../services/after";

export async function removeCareListAction(_: FormResult, f: FormData): Promise<FormResult> {
  return after(await change("stock_care_list_remove", { p_id: id(f, "id") }), "Taken off.");
}
