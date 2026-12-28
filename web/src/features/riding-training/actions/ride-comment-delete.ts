"use server";
import { revalidatePath } from "next/cache";
import { rideSwitchOn } from "../data/load-rules";
import { deleteRideComment } from "../data/ride-talk";
import { str, uuidOrNull } from "../data/action-shared";
import { ID_CHARS } from "../config/limits";

export async function rideCommentDeleteAction(f: FormData): Promise<void> {
  const id = uuidOrNull(str(f, "id", ID_CHARS));
  if (id && (await rideSwitchOn("social"))) await deleteRideComment(id);
  revalidatePath("/ride/[id]", "page");
}
