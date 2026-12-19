// What a message can carry (horsegpt.dm_attachment_ok): photo, video, file, voice or round video note, stored in the
// dm-media bucket under <conversation>/<sender>/, or a sticker from an Admin-run pack (stickers bucket). Extra fields:
// quality (hd or standard), preview (small copy for low-data mode), live (motion part of a live photo), alt (photo
// description), trim_start_ms / trim_end_ms (where a voice or video plays from and to).
export const ATTACHMENT_KINDS = ["photo", "video", "file", "voice", "video_note", "sticker"] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];
export type Attachment = {
  kind: AttachmentKind; path: string; name?: string; seconds?: number; alt?: string; quality?: "hd" | "standard";
  preview?: string; live?: string; sticker?: string; trim_start_ms?: number; trim_end_ms?: number;
};

export function kindOfFile(type: string): AttachmentKind {
  if (type.startsWith("image/")) return "photo";
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("audio/")) return "voice";
  return "file";
}

const optional = (a: Record<string, unknown>, key: string, type: "string" | "number") => a[key] === undefined || typeof a[key] === type;

export function isAttachment(v: unknown): v is Attachment {
  if (!v || typeof v !== "object") return false;
  const a = v as Record<string, unknown>;
  return typeof a.path === "string" && (ATTACHMENT_KINDS as readonly string[]).includes(String(a.kind))
    && ["name", "alt", "preview", "live", "sticker"].every((k) => optional(a, k, "string"))
    && ["seconds", "trim_start_ms", "trim_end_ms"].every((k) => optional(a, k, "number"))
    && (a.quality === undefined || a.quality === "hd" || a.quality === "standard");
}

// Every stored path a piece points at in the message bucket (the file, its small copy, its motion part).
export const storedPaths = (a: Attachment) => (a.kind === "sticker" ? [] : [a.path, a.preview, a.live].filter((p): p is string => Boolean(p)));

const BYTES_PER_KB = 1024;
export const BYTES_PER_MB = BYTES_PER_KB * BYTES_PER_KB;
