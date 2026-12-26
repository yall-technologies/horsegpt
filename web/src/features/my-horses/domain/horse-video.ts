import { TEXT } from "../config/limits.ts";

export type HorseVideo = { id: string; day: string; what: string; result_id: string | null; mine: boolean };
export type ReadVideo = { ok: true; values: { day: string; what: string; path: string; result: string | null } } | { ok: false; message: string };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The screen the app already has for a ride video: play it, comment at a moment, draw on it, ask the AI. */
export const videoPage = (id: string) => `/video/${id}`;

/** A video's details. The file has to be in the member's own folder. */
export function readVideo(form: FormData, today: string, me: string): ReadVideo {
  const text = (key: string) => String(form.get(key) ?? "").trim();
  const [day, path, result] = [text("day"), text("path"), text("result")];
  const what = text("what").replace(/\s+/g, " ").slice(0, TEXT.video);
  const [folder, kind, file, more] = path.split("/");
  if (folder !== me || kind !== "video" || more !== undefined || !/^[0-9a-f-]{36}\.(mp4|mov)$/i.test(file ?? "")) return { ok: false, message: "The video didn't upload. Try again." };
  if (!what) return { ok: false, message: "Type what the video shows." };
  if (!DAY.test(day) || Number.isNaN(Date.parse(day)) || day > today) return { ok: false, message: "Pick the day it was filmed. It can't be in the future." };
  return { ok: true, values: { day, what, path, result: UUID.test(result) ? result : null } };
}
