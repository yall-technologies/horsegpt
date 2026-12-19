import "server-only";

// The file types the records bucket and uploads table accept. Phones sometimes send no type: go by the name.
const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", heic: "image/heic", heif: "image/heif", webp: "image/webp",
  mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", pdf: "application/pdf", doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", csv: "text/csv",
};

const ALLOWED = new Set(Object.values(MIME_BY_EXT));

export function mimeOf(type: string, name: string): string | null {
  if (ALLOWED.has(type)) return type;
  return MIME_BY_EXT[name.split(".").pop()?.toLowerCase() ?? ""] ?? null;
}
