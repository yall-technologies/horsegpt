// Where a clip plays. Only https addresses are ever used.
export type ClipPlay = { kind: "video" | "page"; href: string } | null;

export function clipPlay(address: string, start: number, end: number): ClipPlay {
  let url: URL;
  try { url = new URL(address); } catch { return null; }
  if (url.protocol !== "https:") return null;
  if (/\.(mp4|webm)$/i.test(url.pathname)) {
    url.hash = `t=${start},${end}`;
    return { kind: "video", href: url.href };
  }
  const at = String(Math.floor(start));
  if (/(^|\.)(youtube\.com|youtu\.be)$/i.test(url.hostname)) url.searchParams.set("t", at);
  else if (!url.hash) url.hash = `t=${at}`;
  return { kind: "page", href: url.href };
}
