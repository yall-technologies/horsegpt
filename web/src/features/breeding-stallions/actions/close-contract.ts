"use server";
import { TEXT } from "../config/limits";
import { id, text, refuse, type Result } from "../domain/form";
import { act } from "../services/act";

export async function closeContract(_: Result, f: FormData): Promise<Result> {
  const contract = id(f, "contract");
  return contract ? act("breeding_contract_close", { p_contract: contract, p_note: text(f, "note", TEXT.note) }, "Closed. The other side was told.") : refuse("That contract wasn't found.");
}
