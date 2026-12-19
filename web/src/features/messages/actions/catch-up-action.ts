"use server";
import { isUuid } from "../domain/is-uuid";
import type { CatchUpPoint } from "../domain/ai-chat";
import { makeCatchUp } from "../services/make-catch-up";

export type CatchUpState = { points?: CatchUpPoint[]; error?: string };

// "Catch me up" on a chat's card: the points come back to the card only; nothing is stored.
export async function catchUpAction(_: CatchUpState, form: FormData): Promise<CatchUpState> {
  const thread = String(form.get("thread") ?? "");
  if (!isUuid(thread)) return { error: "Reload the page and try again." };
  const since = String(form.get("since") ?? "");
  return makeCatchUp(thread, since && !Number.isNaN(Date.parse(since)) ? since : null);
}
