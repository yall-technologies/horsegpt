"use server";
import { revalidatePath } from "next/cache";
import { deleteComment } from "../data/comments";
import { UUID, str } from "../domain/form";
import { ID_MAX } from "../domain/units";

export async function deleteCommentAction(f: FormData): Promise<void> {
  const id = str(f, "id", ID_MAX);
  const logId = str(f, "log", ID_MAX);
  if (!UUID.test(id)) return;
  await deleteComment(id);
  if (UUID.test(logId)) revalidatePath(`/video/${logId}`);
}
