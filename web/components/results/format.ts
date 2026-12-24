// Small formatting helpers for published-results screens (safe on server and client).
export const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n % 1 ? 2 : 0, minimumFractionDigits: n % 1 ? 2 : 0 });
export const count = (n: number) => n.toLocaleString("en-US");

export function day(iso: string | null | undefined): string {
  if (!iso) return "Date not listed";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

// "/results/horse/barrel/famous%20effort%20bug"
// name (optional) rides along as ?n= so the page can still show the name when we hold no result rows for it (e.g. standings-only horses).
export const historyHref = (kind: "horse" | "rider", src: string, ref: string, name?: string | null) =>
  `/results/${kind}/${src}/${encodeURIComponent(ref)}${name ? `?n=${encodeURIComponent(name.slice(0, 120))}` : ""}`;
export const eventHref = (src: string, ref: string) => `/results/event/${src}/${encodeURIComponent(ref)}`;

// Every event we hold for one producer, venue or town ("Town, ST").
export const atHref = (what: "producer" | "venue" | "town", name: string) => `/results/events/${what}/${encodeURIComponent(name)}`;

// Route params can arrive still encoded; decode once, safely.
export function param(raw: string): string {
  try { return decodeURIComponent(raw); } catch { return raw; }
}

export const SRC_LABEL: Record<string, string> = { barrel: "Barrel results", prca: "PRCA", equine: "Published results" };

// WPRA repeats of a wpra.com run come back with money null: the run is real, its money is counted on the other row.
export const isRepeat = (money: number | null, source: string | null) => money == null && /^(wpra|wpra\.com_archive)$/i.test(source ?? "");

export function timeOrScore(time: number | null, score: number | null): string | null {
  if (time != null && time > 0) return `${time.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")} s`;
  if (score != null) return `${score} pts`;
  return null;
}
