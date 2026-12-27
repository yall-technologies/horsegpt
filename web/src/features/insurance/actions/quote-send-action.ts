"use server";
import { runSave } from "@features/money/server";
import { cents, id as idIn, typedButBad, words, type FormResult } from "@core/forms/read";
import { BOXES } from "../config/cover-limits";
import { FACT_KEYS } from "../domain/quote";

/** Asks one insurance agent for a price, with only the horse facts the member ticked. */
export async function quoteSendAction(f: FormData): Promise<FormResult> {
  const agent = idIn(f, "agent_page"), reach = words(f, "reach", BOXES.reach), covers = cents(f, "covers");
  if (!agent) return { ok: false, message: "Pick an agent." };
  if (!reach) return { ok: false, message: "Say how the agent can reach you." };
  if (typedButBad(f, "covers", covers)) return { ok: false, message: "Type each amount as dollars, like 500 or 500.50." };
  const p = { agent_page_id: agent, animal_id: idIn(f, "horse"), kind_key: words(f, "kind", BOXES.stamp), covers_cents: covers, words: words(f, "words", BOXES.quote), reach, share: FACT_KEYS.filter((k) => f.getAll("share").includes(k)) };
  return runSave("quote send", async (sb) => {
    const { error } = await sb.rpc("cover_quote_send", { p });
    return { error, message: "Sent. You'll get a notice when they answer." };
  });
}
