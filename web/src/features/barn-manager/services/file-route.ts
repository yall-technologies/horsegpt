import "server-only";
import { stripLocation } from "@core/photos/strip-location";
import { supabaseService } from "@core/supabase/service";
import { myBarns } from "@/lib/data/barn-team";
import { barnOn } from "../data/barn-on";
import { isId } from "../domain/parse-form";

const MAX_BYTES = 4_000_000; // what the web server takes in one go
const KINDS: Readonly<Record<string, string>> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "application/pdf": "pdf" };
const say = (error: string, status: number) => Response.json({ error }, { status });

/** Puts one photo or PDF in the barn's own folder. Anybody on the barn may add one; who can open it is the storage rule's business. */
export async function fileRoute(req: Request): Promise<Response> {
  if (!(await barnOn())) return say("Barn is switched off right now. Nothing was saved.", 503);
  const form = await req.formData().catch(() => null);
  const barn = form?.get("barn"), file = form?.get("file");
  if (!isId(barn) || !(file instanceof File)) return say("Pick a photo or a PDF.", 400);
  const ext = KINDS[file.type];
  if (!ext) return say("Send a photo (JPEG, PNG or WebP) or a PDF.", 400);
  if (file.size > MAX_BYTES) return say("That file is over 4 MB. Try a smaller one.", 413);
  if (!(await myBarns()).rows.some((b) => b.barn_id === barn)) return say("Only people at this barn can add photos.", 403);
  const sb = supabaseService();
  if (!sb) return say("Photo storage isn't switched on yet.", 503);
  const path = `barn/${barn}/${crypto.randomUUID()}.${ext}`;
  const up = await sb.storage.from("care-files").upload(path, stripLocation(new Uint8Array(await file.arrayBuffer())).bytes, { contentType: file.type });
  if (up.error) { console.error("[barn] file:", up.error.message); return say("The file didn't upload. Check your signal and try again.", 502); }
  return Response.json({ path });
}
