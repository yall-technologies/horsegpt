export type Seen = { posts: string[]; seconds?: number; watched?: boolean; finished?: boolean };

/** Tells the server what was seen. It keeps going when the page closes, and a miss is never worth an error. */
export function sendSeen(seen: Seen) {
  void fetch("/api/posts/seen", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify(seen) }).catch(() => undefined);
}
/** Adds time the feed was open today. Only the member sees it. */
export function sendOpenTime(open: number) {
  void fetch("/api/posts/seen", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ posts: [], open }) }).catch(() => undefined);
}
