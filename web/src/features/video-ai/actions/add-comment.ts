"use server";
import { revalidatePath } from "next/cache";
import { addComment } from "../data/comments";
import { parseDrawing } from "../domain/drawing";
import { UUID, str, type FormResult } from "../domain/form";

export async function addCommentAction(_: FormResult, f: FormData): Promise<FormResult> {
  const logId = str(f, "log", 40);
  if (!UUID.test(logId)) return { ok: false, message: "That video isn't available to you." };
  const parent = str(f, "parent", 40);
  const voicePath = str(f, "voice_path") || null;
  const voiceMs = voicePath ? Math.round(Number(str(f, "voice_ms", 12))) : null;
  const atMs = Math.round(Number(str(f, "at", 12)));
  const body = str(f, "body", 2000) || (voicePath ? "Voice note" : "");
  const drawing = parseDrawing(String(f.get("drawing") ?? "").slice(0, 60000));
  if (!Number.isFinite(atMs) || atMs < 0 || atMs > 4 * 3600_000) return { ok: false, message: "Pause the video where the comment goes, then try again." };
  if (!body) return { ok: false, message: drawing ? "Add a few words to go with your drawing." : "Type your comment first." };
  const r = await addComment({ logId, atMs, body, drawing, parentId: UUID.test(parent) ? parent : null, voicePath, voiceMs });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/video/${logId}`);
  return { ok: true, message: "Comment added." };
}
