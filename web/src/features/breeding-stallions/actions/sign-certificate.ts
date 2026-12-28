"use server";
import { id, refuse, type Result } from "../domain/form";
import { NAME_FIRST, signedName } from "../domain/signed-name";
import { act } from "../services/act";

export async function signCertificate(_: Result, f: FormData): Promise<Result> {
  const booking = id(f, "booking"), name = signedName(f);
  if (!booking || !name) return refuse(NAME_FIRST);
  return act("breeding_certificate_sign", { p_breeding: booking, p_name: name }, "Certificate signed. The mare's side was told.");
}
