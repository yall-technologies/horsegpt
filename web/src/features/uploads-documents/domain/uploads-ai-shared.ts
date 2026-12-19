import "server-only";
import type { FileRead } from "./extract-core.ts";

export const blank = () => ({ value: null, confidence: null, region: "", quote: "" });

export function mediaOnly(kind: FileRead["document_kind"], title: string): FileRead {
  return {
    document_kind: kind, document_title: title, report_date: null, readable: true, retake_tip: null,
    horse: { name: blank(), reg_no: blank(), breed: blank(), color: blank(), sex: blank(), foal_date: blank(), foaled_in: blank(), conception: blank() },
    ancestors: [], people: [], earnings_by_year: [], earnings_total: null, placings: [],
  };
}


/** A PDF with no words and almost no bytes is empty, not unreadable: say so plainly instead of "couldn't read". */
export const EMPTY_PDF_TITLE = "Empty PDF";

export const IMAGE_TYPES: Record<string, string> = { heic: "image/heic", heif: "image/heif", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
