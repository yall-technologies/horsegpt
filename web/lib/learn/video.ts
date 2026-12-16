// Training videos are links to YouTube or Vimeo only. We never host or upload video.
// Players use the privacy-friendly hosts: youtube-nocookie.com and player.vimeo.com (dnt=1).

export type VideoProvider = "youtube" | "vimeo";
export type VideoRef = { provider: VideoProvider; key: string };

export const LEVELS = ["all", "beginner", "intermediate", "advanced"] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_LABEL: Record<Level, string> = { all: "All levels", beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };
export const isLevel = (s: unknown): s is Level => typeof s === "string" && (LEVELS as readonly string[]).includes(s);

export const DISCIPLINES = [
  "Barrel racing", "Breeding", "Cutting", "Dressage", "Driving", "Endurance", "Eventing", "Groundwork", "Horse care",
  "Hunter/jumper", "Ranch riding", "Reining", "Roping", "Trail", "Western pleasure", "Other",
] as const;

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{6,12}$/;

/** Reads a YouTube or Vimeo link (watch, share, embed, shorts) into provider + id. Anything else is null. */
export function parseVideoUrl(input: string): VideoRef | null {
  const raw = input.trim();
  if (!raw || raw.length > 500) return null;
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, "");
  const parts = u.pathname.split("/").filter(Boolean);
  if (host === "youtu.be") {
    const id = parts[0] ?? "";
    return YT_ID.test(id) ? { provider: "youtube", key: id } : null;
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    let id = "";
    if (parts[0] === "watch") id = u.searchParams.get("v") ?? "";
    else if (["embed", "shorts", "live", "v"].includes(parts[0] ?? "")) id = parts[1] ?? "";
    return YT_ID.test(id) ? { provider: "youtube", key: id } : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = host === "player.vimeo.com" ? (parts[0] === "video" ? parts[1] ?? "" : "") : [...parts].reverse().find((p) => VIMEO_ID.test(p)) ?? "";
    return VIMEO_ID.test(id) ? { provider: "vimeo", key: id } : null;
  }
  return null;
}

/** The player address for an iframe. Only these two hosts are ever embedded. */
export function embedUrl(v: VideoRef): string {
  return v.provider === "youtube"
    ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.key)}?rel=0`
    : `https://player.vimeo.com/video/${encodeURIComponent(v.key)}?dnt=1`;
}

/** Where to watch it on the source site. */
export function watchUrl(v: VideoRef): string {
  return v.provider === "youtube" ? `https://www.youtube.com/watch?v=${encodeURIComponent(v.key)}` : `https://vimeo.com/${encodeURIComponent(v.key)}`;
}

/** A still picture for the list (YouTube only; Vimeo needs an API call, so it shows an icon). */
export function thumbUrl(v: VideoRef): string | null {
  return v.provider === "youtube" ? `https://i.ytimg.com/vi/${encodeURIComponent(v.key)}/hqdefault.jpg` : null;
}

/** Tags typed as "groundwork, young horse" -> ["groundwork", "young horse"]: trimmed, lower case, unique, at most 10. */
export function parseTags(input: string): string[] {
  const out: string[] = [];
  for (const t of input.split(/[,#\n]/)) {
    const tag = t.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 30);
    if (tag && !out.includes(tag)) out.push(tag);
    if (out.length === 10) break;
  }
  return out;
}

/** Simple search across title, discipline, tags and notes: every word has to match somewhere. */
export function matchesSearch(v: { title: string; discipline: string | null; tags: string[]; notes: string | null }, q: string): boolean {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [v.title, v.discipline ?? "", v.tags.join(" "), v.notes ?? ""].join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}
