import { BYTES } from "../config/limits.ts";

export function sizeWords(bytes: number | null): string {
  if (bytes === null) return "Size not known";
  return bytes >= BYTES.mb ? `${(bytes / BYTES.mb).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / BYTES.kb))} KB`;
}

export function fileTypeWords(mime: string | null): string {
  if (mime?.startsWith("image/")) return "Picture";
  return mime === "application/pdf" ? "PDF" : "Other file";
}
