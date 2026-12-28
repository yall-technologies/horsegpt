"use client";
import { withoutLocation } from "@core/photos/strip-location";
import { supabaseBrowser } from "@core/supabase/client";

const BUCKET = "records";
/** Sends a small file (a still picture or a voice note) to the member's own private folder. Answers with its path. */
export async function uploadSmall(file: Blob, folder: "video" | "voice", ext: string): Promise<string> {
  const sb = supabaseBrowser();
  const { data } = await sb.auth.getSession();
  if (!data.session) throw new Error("Sign in again to send this.");
  const path = `${data.session.user.id}/${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, await withoutLocation(file), { contentType: file.type.split(";")[0], upsert: false });
  if (error) throw new Error("That didn't send. Check your signal and try again.");
  return path;
}
