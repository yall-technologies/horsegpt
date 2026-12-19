import "server-only";
import type { FileInfo } from "../domain/extract-core";

export function kindOf(type: string, name: string): FileInfo["kind"] {
  if (type.startsWith("image/") || /\.(heic|heif|jpe?g|png|webp)$/i.test(name)) return "photo";
  if (type === "application/pdf" || /\.pdf$/i.test(name)) return "pdf";
  if (type.startsWith("video/") || /\.(mp4|mov|m4v)$/i.test(name)) return "video";
  if (/csv|excel|spreadsheet/.test(type) || /\.(csv|xlsx?)$/i.test(name)) return "sheet";
  return "other";
}
