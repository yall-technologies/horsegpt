// What a message can carry (horsegpt.dm_attachments_ok): photo, video, file or voice, stored in the dm-media bucket
// under <conversation>/<sender>/.
export type AttachmentKind = "photo" | "video" | "file" | "voice";
export type Attachment = { kind: AttachmentKind; path: string; name?: string; seconds?: number };

export function kindOfFile(type: string): AttachmentKind {
  if (type.startsWith("image/")) return "photo";
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("audio/")) return "voice";
  return "file";
}

export function isAttachment(v: unknown): v is Attachment {
  if (!v || typeof v !== "object") return false;
  const a = v as Record<string, unknown>;
  return typeof a.path === "string" && ["photo", "video", "file", "voice"].includes(String(a.kind));
}

const BYTES_PER_KB = 1024;
export const BYTES_PER_MB = BYTES_PER_KB * BYTES_PER_KB;
export const MS_PER_SECOND = 1000;
