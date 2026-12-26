"use server";
import { id, refuse, type Result } from "../domain/form";
import { NAME_FIRST, signedName } from "../domain/signed-name";
import { act } from "../services/act";

export async function signContract(_: Result, f: FormData): Promise<Result> {
  const contract = id(f, "contract"), name = signedName(f);
  if (!contract || !name) return refuse(NAME_FIRST);
  return act("breeding_contract_sign", { p_contract: contract, p_name: name }, "Signed. Both sides have a copy here.");
}
