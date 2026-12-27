"use server";
import { answerHaul } from "../data/haul-requests";
import { no, text, uuidOrNull, type FormResult } from "../domain/form";
import { isKey } from "../domain/words";
import { refresh } from "../server/haul-shared";

const ANSWERED = { accept: "You agreed to the haul.", decline: "Done. They've been told.", cancel: "The haul is called off.", done: "You marked it done." } as const;
export async function answerHaulAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "request");
  const what = text(f, "what");
  if (!id || !isKey(ANSWERED, what)) return no("That isn't there any more.");
  const r = await answerHaul(id, what);
  if (!r.ok) return no(r.error);
  refresh();
  return { ok: true, message: ANSWERED[what] };
}
