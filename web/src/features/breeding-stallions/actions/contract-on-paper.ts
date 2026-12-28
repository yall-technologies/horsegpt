"use server";
import { id, refuse, type Result } from "../domain/form";
import { NAME_FIRST, signedName } from "../domain/signed-name";
import { act } from "../services/act";

export async function contractOnPaper(_: Result, f: FormData): Promise<Result> {
  const booking = id(f, "booking"), name = signedName(f);
  if (!booking || !name) return refuse(NAME_FIRST);
  return act("breeding_contract_paper", { p_breeding: booking, p_name: name }, "Noted: signed on paper.");
}
