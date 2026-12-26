"use server";
import { TEXT } from "../config/limits";
import { id, text, ticked, refuse, type Result } from "../domain/form";
import { NAME_FIRST, signedName } from "../domain/signed-name";
import { act } from "../services/act";

/** The stallion's side sends the contract, signed with their typed name. */
export async function sendContract(_: Result, f: FormData): Promise<Result> {
  const booking = id(f, "booking"), body = text(f, "body", TEXT.contract), name = signedName(f);
  if (!booking || !body) return refuse("Add the contract's wording.");
  if (!name) return refuse(NAME_FIRST);
  return act("breeding_contract_send", { p_breeding: booking, p_body: body, p_name: name, p_keep: ticked(f, "keep") }, "Sent. They were told it's ready to sign.");
}
