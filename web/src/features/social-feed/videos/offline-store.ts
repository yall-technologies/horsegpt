import { cardKey, fileKey, isCardKey, OFFLINE_CACHE, parseCard, type OfflineCard } from "../domain/offline-video";

// The phone side of offline video: the file and its card in the browser's Cache Storage. Browser storage limits
// are the only cap; when the phone refuses (full), the member is told plainly.
const open = () => caches.open(OFFLINE_CACHE);
export const offlineSupported = () => typeof window !== "undefined" && "caches" in window;

export async function saveOffline(card: OfflineCard, url: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(url);
    if (!res.ok) return { ok: false, error: "The video didn't download. Check your signal and try again." };
    const c = await open();
    await c.put(fileKey(card.member, card.id), new Response(await res.blob(), { headers: { "content-type": res.headers.get("content-type") ?? "video/mp4" } }));
    await c.put(cardKey(card.member, card.id), new Response(JSON.stringify(card), { headers: { "content-type": "application/json" } }));
    return { ok: true };
  } catch (err) {
    const full = err instanceof DOMException && err.name === "QuotaExceededError";
    return { ok: false, error: full ? "This phone is out of room. Remove a saved video and try again." : "The video didn't save. Try again." };
  }
}

export async function offlineFile(member: string, id: string): Promise<Blob | null> {
  if (!offlineSupported()) return null;
  const hit = await (await open()).match(fileKey(member, id));
  return hit ? hit.blob() : null;
}

export async function listOffline(member: string): Promise<OfflineCard[]> {
  if (!offlineSupported()) return [];
  const c = await open();
  const keys = (await c.keys()).filter((r) => isCardKey(r.url, member));
  const cards = await Promise.all(keys.map(async (k) => parseCard(await (await c.match(k))?.json().catch(() => null))));
  return cards.filter((x): x is OfflineCard => x !== null).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export async function removeOffline(member: string, id: string): Promise<void> {
  const c = await open();
  await Promise.all([c.delete(fileKey(member, id)), c.delete(cardKey(member, id))]);
}

/** Sign-out: every saved video leaves this phone (wired from the app shell at join-up). */
export async function forgetOfflineVideos(): Promise<void> {
  if (offlineSupported()) await caches.delete(OFFLINE_CACHE);
}
