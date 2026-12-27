import "server-only";
import { plainPath } from "@core/supabase/plain-path";
import type { supabaseService } from "@core/supabase/service";
import { cogginsLines } from "../domain/coggins-lines";
import type { ReadField } from "../domain/fields-from-read";
import { BUCKET } from "../domain/uploads-data-shared";
import { aiNotNow } from "./ai-not-now";
import { askCoggins } from "./ask-coggins";
import { cogginsContent } from "./coggins-content";
import { kindOf } from "./kind-of";

type Service = NonNullable<ReturnType<typeof supabaseService>>;

/** Reads a waiting Coggins again with its own form. When that read fails its lines stay blank, for the member to type.
 * Null when the AI was down or paused: the paper goes back in line instead, so its result is still read. */
export async function cogginsLinesFor(sb: Service, path: string, mediaType: string): Promise<ReadField[] | null> {
  if (!plainPath(path)) return cogginsLines(null);
  try {
    const { data, error } = await sb.storage.from(BUCKET).download(path);
    if (error || !data) throw new Error(`file not downloaded: ${error?.message ?? "empty"}`);
    const content = await cogginsContent({ bytes: new Uint8Array(await data.arrayBuffer()), isPdf: kindOf(mediaType, path) === "pdf", mediaType });
    const reading = content ? await askCoggins(content) : null;
    return cogginsLines(reading?.is_coggins ? reading : null);
  } catch (e) {
    if (aiNotNow(e)) return null;
    console.error("[uploads] Coggins form:", (e as Error).message);
    return cogginsLines(null);
  }
}
