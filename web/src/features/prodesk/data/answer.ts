import "server-only";
import { revalidatePath } from "next/cache";
import { plainProblem, TRY_AGAIN } from "@core/desk/words";
import { db } from "@core/data/db";
import { OTHER_LOGIN, type Answer } from "../domain/visit-item";

/** Work kept on a phone is only ever sent as the member who wrote it. Anybody else, or nobody, signed in: it waits. */
export async function heldFor(member: string): Promise<Answer | null> {
  const { userId } = await db();
  return userId === member ? null : { state: "later", message: OTHER_LOGIN };
}

/** What the phone does with a waiting item: it's done, it will never be taken, or try again later. */
export function answerOf(r: { ok: true } | { ok: false; error: string }, done: string): Answer {
  if (r.ok) {
    revalidatePath("/pro", "layout");
    return { state: "ok", message: done };
  }
  const later = r.error === TRY_AGAIN || r.error === plainProblem("HG_OFF") || r.error === plainProblem("HG_SIGNED_OUT");
  return { state: later ? "later" : "refused", message: r.error };
}
