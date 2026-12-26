import { parseVideoUrl, watchUrl, type VideoRef } from "../../../../lib/learn-core.ts";
import { TEXT } from "../config/limits.ts";

export type HorseVideo = { id: string; day: string; what: string; result_id: string | null; mine: boolean; link: VideoRef | null };
type Facts = { day: string; what: string; result: string | null } & ({ path: string; link: null } | { path: null; link: VideoRef });
export type ReadVideo = { ok: true; values: Facts } | { ok: false; message: string };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Where a video plays: our own screen for an uploaded one, its own site for a linked one. */
export const videoPage = (v: Pick<HorseVideo, "id" | "link">) => (v.link ? watchUrl(v.link) : `/video/${v.id}`);

const ownFile = (path: string, me: string): boolean => {
  const [folder, kind, file, more] = path.split("/");
  return folder === me && kind === "video" && more === undefined && /^[0-9a-f-]{36}\.(mp4|mov)$/i.test(file ?? "");
};

/** A video's details. It is a file in the member's own folder, or a link to YouTube or Vimeo. */
export function readVideo(form: FormData, today: string, me: string): ReadVideo {
  const text = (key: string) => String(form.get(key) ?? "").trim();
  const [day, path, typed, result] = [text("day"), text("path"), text("link"), text("result")];
  const what = text("what").replace(/\s+/g, " ").slice(0, TEXT.video);
  const link = typed && !path ? parseVideoUrl(typed) : null;
  if (typed && !path && !link) return { ok: false, message: "Paste a YouTube or Vimeo link, starting with https." };
  if (!link && !ownFile(path, me)) return { ok: false, message: "The video didn't upload. Try again." };
  if (!what) return { ok: false, message: "Type what the video shows." };
  if (!DAY.test(day) || Number.isNaN(Date.parse(day)) || day > today) return { ok: false, message: "Pick the day it was filmed. It can't be in the future." };
  const facts = { day, what, result: UUID.test(result) ? result : null };
  return { ok: true, values: link ? { ...facts, path: null, link } : { ...facts, path, link: null } };
}
