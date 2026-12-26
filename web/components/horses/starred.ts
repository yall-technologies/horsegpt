// Stars live on the member's account. This phone keeps a copy, so every horse list can show them first without asking the server.
const KEY = "hg.horses.starred";
const SENT = "hg.horses.starred.sent";

export function readStarred(): string[] {
  try { const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(kept) ? kept.filter((id) => typeof id === "string") : []; } catch { return []; }
}
export function keepStarred(ids: string[]) {
  try { localStorage.setItem(KEY, JSON.stringify(ids)); localStorage.setItem(SENT, "1"); } catch { /* private mode */ }
}
/** Stars made before they were kept on the account, once. */
export function unsentStars(): string[] {
  try { return localStorage.getItem(SENT) ? [] : readStarred(); } catch { return []; }
}
