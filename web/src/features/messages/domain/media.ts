// Pure helpers for photos, videos and voice in Messages (no browser, no server).
export const MEDIA_TABS = [
  { key: "media", label: "Photos and videos" }, { key: "files", label: "Files" }, { key: "voice", label: "Voice" }, { key: "links", label: "Links" },
] as const;
export type MediaTab = (typeof MEDIA_TABS)[number]["key"];
export const isMediaTab = (v: unknown): v is MediaTab => MEDIA_TABS.some((t) => t.key === v);

// Playback speeds offered on voice and video (one, one and a half, two times).
const ONE_AND_HALF = 1.5;
export const MS_PER_SECOND = 1000;

export const SPEEDS = [1, ONE_AND_HALF, 2] as const;

// Width and height that fit inside a square of `max` pixels, keeping the shape (never made larger).
export function fitBox(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// "#t=1.5,4" so the browser plays only the kept part of a trimmed voice or video.
export function trimFragment(startMs?: number, endMs?: number): string {
  if (startMs === undefined && endMs === undefined) return "";
  const s = (ms: number) => String(ms / MS_PER_SECOND);
  return `#t=${s(startMs ?? 0)}${endMs !== undefined ? `,${s(endMs)}` : ""}`;
}

// A live photo arrives as a still and a short clip with the same name (IMG_1.HEIC + IMG_1.MOV): pair them.
export function pairLive<T extends { name: string; type: string }>(files: T[]): { still: T; motion?: T }[] {
  const base = (n: string) => n.replace(/\.[^.]+$/, "").toLowerCase();
  const clips = new Map(files.filter((f) => f.type.startsWith("video/")).map((f) => [base(f.name), f]));
  const used = new Set<T>();
  const out: { still: T; motion?: T }[] = [];
  for (const f of files) {
    if (!f.type.startsWith("image/")) continue;
    const motion = clips.get(base(f.name));
    if (motion) used.add(motion);
    out.push(motion ? { still: f, motion } : { still: f });
  }
  for (const f of files) if (!f.type.startsWith("image/") && !used.has(f)) out.push({ still: f });
  return out;
}
