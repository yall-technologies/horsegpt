import { supabaseBrowser } from "@core/supabase/client";
import { withoutLocation } from "@core/photos/strip-location";
import { PAPER } from "../config/limits";

const BASE36 = 36;
/** Puts the picked files in the member's private folder and swaps them for where they went. Gives back what went wrong, or null. */
export async function sendPapers(f: FormData): Promise<string | null> {
  const files = f.getAll("files").filter((x): x is File => x instanceof File && x.size > 0);
  f.delete("files");
  if (!files.length) return null;
  if (files.length > PAPER.most) return `Add up to ${PAPER.most} files at a time.`;
  const big = files.find((x) => x.size > PAPER.bytes);
  if (big) return `${big.name} is too big. Keep each file under 15 MB.`;
  const sb = supabaseBrowser(), { data } = await sb.auth.getUser();
  if (!data.user) return "Sign in again to save.";
  for (const [i, file] of files.entries()) {
    const path = `${data.user.id}/brands/${Date.now().toString(BASE36)}-${i}-${file.name.replace(/[^\w.-]+/g, "_").slice(-PAPER.name)}`;
    const up = await sb.storage.from("records").upload(path, await withoutLocation(file), { contentType: file.type || undefined, upsert: false });
    if (up.error) return `${file.name} didn't upload. Photos and PDFs work. Nothing was saved: try again.`;
    f.append("file_path", path); f.append("file_name", file.name); f.append("file_mime", file.type); f.append("file_size", String(file.size));
  }
  return null;
}
