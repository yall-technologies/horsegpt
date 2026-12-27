"use server";
import { after, runDoor } from "@core/data/rows";
import type { Words } from "@core/forms/problems";
import { cents, id, LOST, say, text, typedButBad, type FormResult } from "@core/forms/read";
import { FIELD, TERMS_LEAST } from "../config/limits";

const WORDS: Words = [[/HG_ADULT/, "The person adopting has to be an adult."], [/HG_PLACED/, "This horse isn't looking for a home now. Change its stage first."]];
export async function sendAgreement(_: FormResult, f: FormData): Promise<FormResult> {
  const horse = id(f, "case_id"), handle = text(f, "handle", FIELD.handle), fee = cents(f, "fee"), terms = text(f, "terms", FIELD.terms);
  if (!horse) return say(false, LOST);
  if (!handle) return say(false, "Type the adopter's @name.");
  if (typedButBad(f, "fee", fee)) return say(false, "Type the money as a number.");
  if (terms.length < TERMS_LEAST) return say(false, "Write what you both agree to.");
  return after(await runDoor("safe_agreement_send", { p_case: horse, p_handle: handle, p_fee: fee, p_terms: terms }, WORDS), "Sent. You'll be told when they answer.", "/rescue/office", "/rescue/office/[id]");
}
