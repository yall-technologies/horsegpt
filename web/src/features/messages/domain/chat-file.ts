import type { FileKind } from "./types";

const MB_BYTES = 1_048_576;
const DOCUMENTS = ["application/pdf"];
const PLAIN = /[^a-zA-Z0-9._-]+/g;
const NAME_MAX = 80;

export const fileKindOf = (type: string): FileKind | null =>
  type.startsWith("image/") ? "photo" : type.startsWith("video/") ? "video" : type.startsWith("audio/") ? "voice" : DOCUMENTS.includes(type) ? "file" : null;
/** Why this file can't go in a message, or null when it can. */
export function fileProblem(file: { type: string; size: number }, maxMb: number): string | null {
  if (!fileKindOf(file.type)) return "Send a photo, a video, a voice message or a PDF.";
  return file.size > maxMb * MB_BYTES ? `That file is over ${maxMb} MB. Send a smaller one.` : null;
}
/** Each file sits in the chat's own folder, under the person who sent it, so only this chat can open it. */
export const filePath = (chat: string, me: string, name: string, id: string) => `${chat}/${me}/${id}-${name.replace(PLAIN, "-").slice(-NAME_MAX)}`;
export const secondsText = (s: number) => `${Math.floor(s / MINUTE)}:${String(Math.floor(s % MINUTE)).padStart(2, "0")}`;
const MINUTE = 60;
