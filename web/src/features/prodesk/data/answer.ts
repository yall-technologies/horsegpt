import "server-only";
import { revalidatePath } from "next/cache";
import { plainProblem, TRY_AGAIN } from "@core/desk/words";
import type { Answer } from "../domain/visit-item";

/** What the phone does with a waiting item: it's done, it will never be taken, or try again later. */
export function answerOf(r: { ok: true } | { ok: false; error: string }, done: string): Answer {
  if (r.ok) {
    revalidatePath("/pro", "layout");
    return { state: "ok", message: done };
  }
  const later = r.error === TRY_AGAIN || r.error === plainProblem("HG_OFF");
  return { state: later ? "later" : "refused", message: r.error };
}
