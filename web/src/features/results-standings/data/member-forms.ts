import "server-only";
import type { ActionResult } from "@/components/community/action-form";
import { readTarget, type FollowTarget } from "../domain/follow";
import { readRunName, type RunName } from "../domain/run-key";

// Shared by the actions that save what members add to published results. The database functions hold the Admin limits.
export const SIGN_IN: ActionResult = { ok: false, message: "Sign in first." };
export const LOST: ActionResult = { ok: false, message: "We can't find that run any more. Go back and open it again." };
export const NO_ANSWER: ActionResult = { ok: false, message: "The results didn't answer. Try again in a minute." };
const WORD_MAX = 200;

export const text = (f: FormData, k: string, max = WORD_MAX) => String(f.get(k) ?? "").trim().slice(0, max);
export const runIn = (f: FormData): RunName | null => readRunName(String(f.get("run") ?? ""));

export function sorry(what: string, e: { message: string }): ActionResult {
  if (e.message.includes("HG_RATE_LIMIT")) return { ok: false, message: "That's as many as one member can add for now. Try again tomorrow, or remove some first." };
  if (e.message.includes("HG_NOT_YOURS")) return { ok: false, message: "Pick one of your own horses." };
  console.error(what, e.message);
  return { ok: false, message: "That didn't save. Try again in a minute." };
}

export const targetIn = (f: FormData): FollowTarget | null => readTarget(text(f, "kind"), text(f, "src"), text(f, "ref"));
