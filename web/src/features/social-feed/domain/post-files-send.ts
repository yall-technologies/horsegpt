import { supabaseBrowser } from "@core/supabase/client";

export const POST_FILES_BUCKET = "post-files";
const NAME_LENGTH = 80;
const KEY_LENGTH = 8;
const MB = 1_048_576;

/** Sends one long video, sound or document to a folder and answers with its place. */
export async function sendPostFile(folder: string, file: File | Blob, name: string, maxMb: number): Promise<string> {
  if (file.size > maxMb * MB) throw new Error(`That file is too big. The most is ${maxMb} MB.`);
  const path = `${folder}/${crypto.randomUUID().slice(0, KEY_LENGTH)}-${name.replace(/[^\w.-]+/g, "_").slice(-NAME_LENGTH)}`;
  const { error } = await supabaseBrowser().storage.from(POST_FILES_BUCKET).upload(path, file, { contentType: file.type.split(";")[0], upsert: false });
  if (error) throw new Error(/mime|type/i.test(error.message) ? "That kind of file can't go on a post. Use a sound, a video, a PDF, or a Word, Excel or PowerPoint file." : `${name} didn't upload. Check your signal and try again.`);
  return path;
}
