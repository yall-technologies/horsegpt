// Offline video (SO-ST-117): pure rules shared by the phone-side store and its tests. A saved video is two cache
// entries, its file and a small card (title, edit, who saved it), both under this member's own key so another
// member on the same phone never sees them. Plays made with no signal wait in a queue and go out when it returns.
export const OFFLINE_CACHE = "corral-offline-videos-v1";
export const WATCH_QUEUE_KEY = "corral-offline-watch-v1";

export type OfflineCard = {
  id: string; member: string; title: string; savedAt: string; trim_start: number; trim_end: number | null; speed: number;
  overlay_text: string | null; captions_vtt: string | null;
};
export type QueuedWatch = { id: string; seconds: number; finished: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const safe = (s: string) => encodeURIComponent(s);

export function fileKey(member: string, id: string): string { return `/offline-video/${safe(member)}/${safe(id)}/file`; }
export function cardKey(member: string, id: string): string { return `/offline-video/${safe(member)}/${safe(id)}/card`; }
export function isCardKey(url: string, member: string): boolean {
  return new URL(url, "http://x").pathname.startsWith(`/offline-video/${safe(member)}/`) && url.endsWith("/card");
}

export function parseCard(raw: unknown): OfflineCard | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  if (typeof c.id !== "string" || !UUID.test(c.id) || typeof c.member !== "string" || typeof c.title !== "string") return null;
  const n = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return {
    id: c.id, member: c.member, title: c.title, savedAt: typeof c.savedAt === "string" ? c.savedAt : "",
    trim_start: Math.max(0, n(c.trim_start, 0)), trim_end: typeof c.trim_end === "number" ? c.trim_end : null, speed: n(c.speed, 1) || 1,
    overlay_text: typeof c.overlay_text === "string" ? c.overlay_text : null, captions_vtt: typeof c.captions_vtt === "string" ? c.captions_vtt : null,
  };
}

/** The queue as kept on the phone; anything unreadable is dropped rather than blocking the rest. */
export function parseQueue(raw: string | null): QueuedWatch[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(list)) return [];
    return list.flatMap((w) => {
      const q = w as Record<string, unknown>;
      return typeof q.id === "string" && UUID.test(q.id) && typeof q.seconds === "number" && Number.isFinite(q.seconds)
        ? [{ id: q.id, seconds: Math.max(0, Math.round(q.seconds)), finished: q.finished === true }] : [];
    });
  } catch { return []; }
}

/** Saved videos the server no longer shows this member (deleted, hidden, audience changed) leave the phone. */
export function toRemove(saved: string[], stillVisible: string[]): string[] {
  const keep = new Set(stillVisible.map((s) => s.toLowerCase()));
  return saved.filter((id) => !keep.has(id.toLowerCase()));
}
