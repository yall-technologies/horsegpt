"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, text, ticked, type FormResult } from "@core/forms/read";
import { FIELD, NAME_LEAST } from "../config/limits";

/** The adopter's yes, with their typed name, or their no. */
export async function answerAgreement(_: FormResult, f: FormData): Promise<FormResult> {
  const a = id(f, "id"), yes = ticked(f, "yes"), name = text(f, "typed_name", FIELD.name);
  if (!a) return say(false, LOST);
  if (yes && name.length < NAME_LEAST) return say(false, "Type your full name to say yes.");
  return after(await runDoor("safe_agreement_answer", { p_agreement: a, p_yes: yes, p_name: yes ? name : null }), "Your answer is sent.", "/rescue/office", "/rescue/office/agreements/[id]");
}
