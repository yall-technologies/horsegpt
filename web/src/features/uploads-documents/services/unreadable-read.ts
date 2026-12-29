import "server-only";
import type { FileRead } from "../domain/extract-core";
import { WAITING_NOTE, mediaOnly } from "../domain/uploads-ai-shared";

/** A file that was kept but the reader couldn't open: it still shows in the review (with a retake tip) and is counted. */
export function unreadableRead(name: string, noAi = false): FileRead {
  return { ...mediaOnly("other", name), readable: false,
    retake_tip: noAi ? `${name} is saved in your Uploads. ${WAITING_NOTE}` : `${name} is saved in your Uploads, but I couldn't read it just now. Try "Read again" later, or send a clearer photo or the original PDF.` };
}
