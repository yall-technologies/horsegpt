"use server";
import { revalidatePath } from "next/cache";
import { db, savedError } from "@core/data/db";
import { str, uuidOrNull } from "../data/action-shared";
import { rideSwitchOn } from "../data/load-rules";
import { ID_CHARS } from "../config/limits";

/** "That's a run" (answer=yes) keeps it; "Not a run" removes it. Also removes a saved drill. */
export async function confirmRunAction(f: FormData): Promise<void> {
  const { sb, userId } = await db();
  const id = uuidOrNull(str(f, "runId", ID_CHARS));
  if (!userId || !id || !(await rideSwitchOn("markers"))) return;
  const runs = sb.from("ride_runs");
  const { error } = str(f, "answer", ID_CHARS) === "yes"
    ? await runs.update({ confirmed: true }).eq("id", id).eq("user_id", userId)
    : await runs.delete().eq("id", id).eq("user_id", userId);
  if (error) savedError(error, "confirmRun");
  revalidatePath("/ride/arena/[id]", "page");
  revalidatePath("/ride/drills");
}
