import "server-only";
import type { FileRead } from "../domain/extract-core";
import { EMPTY_PDF_TITLE, mediaOnly } from "../domain/uploads-ai-shared";

export function emptyPdfRead(name: string): FileRead {
  return { ...mediaOnly("other", EMPTY_PDF_TITLE), readable: false,
    retake_tip: `${name} looks empty: it has no words or pictures in it. Check it's the right file, or send the original PDF.` };
}
