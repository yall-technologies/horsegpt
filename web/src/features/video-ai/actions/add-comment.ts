"use server";
import { revalidatePath } from "next/cache";
import { addComment } from "../data/comments";
import { parseDrawing } from "../domain/drawing";
import { UUID, str, type FormResult } from "../domain/form";
import { ID_MAX, HOURS_4_MS } from "../domain/units";

const NUMBER_MAX = 12, WORDS_MAX = 2000, DRAWING_MAX = 60_000;

export async function addCommentAction(_: FormResult, f: FormData): Promise<FormResult> {
  const logId = str(f, "log", ID_MAX);
  if (!UUID.test(logId)) return { ok: false, message: "That video isn't available to you." };
  const parent = str(f, "parent", ID_MAX);
  const voicePath = str(f, "voice_path") || null;
  const voiceMs = voicePath ? Math.round(Number(str(f, "voice_ms", NUMBER_MAX))) : null;
  const atMs = Math.round(Number(str(f, "at", NUMBER_MAX)));
  const body = str(f, "body", WORDS_MAX) || (voicePath ? "Voice note" : "");
  const drawing = parseDrawing(String(f.get("drawing") ?? "").slice(0, DRAWING_MAX));
  if (!Number.isFinite(atMs) || atMs < 0 || atMs > HOURS_4_MS) return { ok: false, message: "Pause the video where the comment goes, then try again." };
  if (!body) return { ok: false, message: drawing ? "Add a few words to go with your drawing." : "Type your comment first." };
  const r = await addComment({ logId, atMs, body, drawing, parentId: UUID.test(parent) ? parent : null, voicePath, voiceMs });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/video/${logId}`);
  return { ok: true, message: "Comment added." };
}
