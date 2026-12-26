import "server-only";
import { LOST, type ActionResult } from "../domain/action-result";

/** Runs one action and turns a crash or a lost connection into plain words, so a form never fails without saying so. */
export async function runAction<T extends ActionResult>(work: () => Promise<T>): Promise<T | ActionResult> {
  try { return await work(); } catch (e) {
    console.error("[today] action:", e instanceof Error ? e.message : e);
    return LOST;
  }
}
