"use server";
import { runSave } from "@features/money/server";
import { cents, id as idIn, pick, typedButBad, words, type FormResult } from "@core/forms/read";
import { BOXES } from "../config/cover-limits";

/** The agent's one answer to a request: a price in words, or "can't quote this one". */
export async function quoteAnswerAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id"), yes = pick(f, "yes", ["yes", "no"] as const) === "yes", premium = cents(f, "premium");
  if (!id) return { ok: false, message: "That request is gone. Reload the page." };
  if (typedButBad(f, "premium", premium)) return { ok: false, message: "Type each amount as dollars, like 500 or 500.50." };
  return runSave("quote answer", async (sb) => {
    const { error } = await sb.rpc("cover_quote_answer", { p_id: id, p_yes: yes, p_words: words(f, "answer", BOXES.answer), p_premium_cents: premium });
    return { error, message: "Sent." };
  });
}
