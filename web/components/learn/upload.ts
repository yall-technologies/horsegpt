"use client";
import { supabaseBrowser } from "@core/supabase/client";
import { LEARN_BUCKET, fileProblem, learnPath, type FileKind } from "@/lib/learn-core";
import { withoutLocation } from "@core/photos/strip-location";

// Puts a picked or recorded file in the member's own folder of the private learn-media bucket.
// Returns the stored path, or a plain-words problem.
export async function uploadLearnFile(file: File | Blob, name: string, kind: FileKind, area: "audio" | "video" | "pattern" | "voice"):
  Promise<{ path: string } | { error: string }> {
  const problem = fileProblem(kind, { type: file.type, size: file.size });
  if (problem) return { error: problem };
  const sb = supabaseBrowser();
  const { data } = await sb.auth.getUser();
  if (!data.user) return { error: "Sign in again, then try once more." };
  const path = learnPath(data.user.id, area, name, crypto.randomUUID().slice(0, 8));
  const { error } = await sb.storage.from(LEARN_BUCKET).upload(path, await withoutLocation(file), { contentType: file.type.split(";")[0], upsert: false });
  if (error) {
    return { error: /not found|bucket/i.test(error.message)
      ? "File storage for Learn isn't switched on yet, so the file wasn't saved."
      : "The file didn't upload. Check your signal and try again." };
  }
  return { path };
}
