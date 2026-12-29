"use server";
import { getMe } from "@core/supabase/server";
import { FIELD } from "../config/limits";
import { type FormResult, str } from "../domain/connect-actions-shared";
import { backInLine } from "../services/back-in-line";
import { readQueueLater } from "../services/read-queue-later";

/** One more try for the member's own paper whose tries are used up. It keeps what it is to become, so the reader files it by itself. */
export async function tryOnceMoreAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = str(f, "upload", FIELD.id);
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in again." };
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(await backInLine(me.userId, [id]))) return { ok: false, message: "It isn't in line to be read. Try again in a minute." };
  await readQueueLater();
  return { ok: true, message: "It's in line to be read again. You'll get a notice when it's done." };
}
