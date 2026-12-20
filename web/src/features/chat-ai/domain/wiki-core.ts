// Horse wiki screen helpers that need no database (unit tested in tests/unit/wiki-core.test.mjs).

const BARE_5 = 5;
const BARE_10 = 10;
export const WIKI_KINDS = ["horse", "person", "event"] as const;
export type WikiKind = (typeof WIKI_KINDS)[number];
export const isWikiKind = (s: unknown): s is WikiKind => s === "horse" || s === "person" || s === "event";
export const KIND_LABEL: Record<WikiKind, { one: string; many: string }> = {
  horse: { one: "Horse", many: "Horses" }, person: { one: "Rider or person", many: "Riders and people" }, event: { one: "Event", many: "Events" },
};

// The fact book counts trust 1 (one member's word) to 5 (registry or association). Plain words for each.
export const FACT_TRUST: Record<number, { name: string; what: string }> = {
  5: { name: "Registry or association", what: "From the registry or the association that runs it." },
  4: { name: "Our results, official source", what: "From HorseGPT's results database, copied from the association's own results." },
  3: { name: "Published results or 2+ sites", what: "From HorseGPT's results database, an official site, or two different sites that agree." },
  2: { name: "One web page", what: "Found on one web page. Shown with the page so you can check it." },
  1: { name: "Unproven", what: "One person's word with no proof yet." },
};
export const trustName = (n: number) => FACT_TRUST[Math.min(BARE_5, Math.max(1, Math.round(n)))]?.name ?? "Unproven";

export const STATUS_WORDS: Record<string, string> = {
  official: "Stands", pending: "Waiting for a check", disputed: "Being checked", corrected: "Corrected", upheld: "Checked, stands",
  final: "Final", retired: "Replaced",
};

// "sale_price_2024" -> "Sale price 2024"; "rank_01" -> "Rank 1"; "open_1d_place_1" -> "Open 1d place 1".
export function fieldLabel(field: string): string {
  const t = field.replace(/_0*(\d)/g, " $1").replace(/_/g, " ").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : field;
}

// Subject in a link: kind + the exact name, encoded.
export const wikiHref = (kind: string, subject: string) =>
  `/wiki/${kind === "result" ? "event" : kind}/${encodeURIComponent(subject)}`;

export function host(url: string): string {
  const m = /^https?:\/\/([^/?#:]+)/i.exec(url);
  return (m?.[1] ?? url).toLowerCase().replace(/^www\./, "");
}

export function day(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso.length === BARE_10 ? iso + "T00:00:00Z" : iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

// Clean free text for search (keeps letters, numbers, spaces, ' and -).
export function cleanQ(s: unknown, max = 80): string {
  return String(s ?? "").replace(/[^\p{L}\p{N} '&.-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
