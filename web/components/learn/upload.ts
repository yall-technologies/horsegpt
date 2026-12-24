"use client";
import { supabaseBrowser } from "@core/supabase/client";
import { uploadFile, uploadProblem } from "@core/uploads";
import { LEARN_BUCKET, fileProblem, learnPath, type FileKind } from "@/lib/learn-core";

// Puts a picked or recorded file in the member's own folder of the private learn-media bucket.
// Returns the stored path, or a plain-words problem.
export async function uploadLearnFile(file: File | Blob, name: string, kind: FileKind, area: "audio" | "video" | "pattern" | "voice",
  onProgress?: (part: number, waiting: boolean) => void):
  Promise<{ path: string } | { error: string }> {
  const problem = fileProblem(kind, { type: file.type, size: file.size });
  if (problem) return { error: problem };
  const sb = supabaseBrowser();
  const { data } = await sb.auth.getUser();
  if (!data.user) return { error: "Sign in again, then try once more." };
  const path = learnPath(data.user.id, area, name, crypto.randomUUID().slice(0, 8));
  try {
    return { path: await uploadFile(sb, { bucket: LEARN_BUCKET, path, file, type: file.type.split(";")[0] ?? file.type, onProgress }) };
  } catch (e) {
    return { error: uploadProblem(e, "the file", "File storage for Learn isn't switched on yet, so the file wasn't saved.") };
  }
}
