import { withoutLocation } from "@core/photos/strip-location";
import { supabaseBrowser } from "@core/supabase/client";

// The newer Word, Excel and PowerPoint files go up under their older names, which storage takes. The file itself is unchanged.
const OFFICE: [RegExp, string][] = [[/wordprocessingml/, "application/msword"], [/spreadsheetml/, "application/vnd.ms-excel"], [/presentationml/, "application/vnd.ms-powerpoint"]];
const typeOf = (type: string) => OFFICE.find(([k]) => k.test(type))?.[1] ?? type.split(";")[0];
export const POST_FILES_BUCKET = "post-files";
const NAME_LENGTH = 80;
const KEY_LENGTH = 8;
const MB = 1_048_576;

/** Sends one long video, sound or document to a folder, without the spot it was made at, and answers with its place in storage. */
export async function sendPostFile(folder: string, file: File | Blob, name: string, maxMb: number): Promise<string> {
  if (file.size > maxMb * MB) throw new Error(`That file is too big. The most is ${maxMb} MB.`);
  const path = `${folder}/${crypto.randomUUID().slice(0, KEY_LENGTH)}-${name.replace(/[^\w.-]+/g, "_").slice(-NAME_LENGTH)}`;
  const { error } = await supabaseBrowser().storage.from(POST_FILES_BUCKET).upload(path, new Blob([await withoutLocation(file)], { type: typeOf(file.type) }), { contentType: typeOf(file.type), upsert: false });
  if (error) throw new Error(/mime|type/i.test(error.message) ? "That kind of file can't go on a post. Use a sound, a video, a PDF, or a Word, Excel or PowerPoint file." : `${name} didn't upload. Check your signal and try again.`);
  return path;
}
