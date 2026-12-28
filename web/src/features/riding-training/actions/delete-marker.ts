"use server";
import { revalidatePath } from "next/cache";
import { db, savedError } from "@core/data/db";
import { str, uuidOrNull } from "../data/action-shared";
import { rideSwitchOn } from "../data/load-rules";
import { ID_CHARS } from "../config/limits";

export async function deleteMarkerAction(f: FormData): Promise<void> {
  const { sb, userId } = await db();
  const id = uuidOrNull(str(f, "markerId", ID_CHARS));
  if (!userId || !id || !(await rideSwitchOn("markers"))) return;
  const { error } = await sb.from("ride_markers").delete().eq("id", id).eq("user_id", userId);
  if (error) savedError(error, "deleteMarker");
  revalidatePath("/ride/arena/[id]", "page");
}
