import "server-only";
import type { FileRead } from "../domain/extract-core";
import { mediaOnly } from "../domain/uploads-ai-shared";

/** A file that was kept but the reader couldn't open: it still shows in the review (with a retake tip) and is counted. */
export function unreadableRead(name: string, kind: FileRead["document_kind"] = "other"): FileRead {
  return { ...mediaOnly(kind, name), readable: false,
    retake_tip: `${name} is saved in your Uploads, but I couldn't read it just now. Try "Read again" later, or send a clearer photo or the original PDF.` };
}
