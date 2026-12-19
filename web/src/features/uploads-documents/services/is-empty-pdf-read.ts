import "server-only";
import type { FileRead } from "../domain/extract-core";
import { EMPTY_PDF_TITLE } from "../domain/uploads-ai-shared";

export const isEmptyPdfRead = (r: FileRead) => !r.readable && r.document_title === EMPTY_PDF_TITLE;
