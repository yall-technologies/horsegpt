// Pure helpers for the sale results and auction screens (no server code, safe to unit-test and use in client components).

export const PLATFORMS = [
  { key: "heritageplace", label: "Heritage Place" },
  { key: "arqana", label: "Arqana" },
  { key: "pinkbuckle", label: "Pink Buckle" },
  { key: "westernbloodstock", label: "Western Bloodstock" },
  { key: "fasigtipton", label: "Fasig-Tipton" },
  { key: "keeneland", label: "Keeneland" },
] as const;
export type PlatformKey = (typeof PLATFORMS)[number]["key"];

export function platformLabel(key: string | null | undefined): string {
  if (!key) return "Sale company";
  return PLATFORMS.find((p) => p.key === key.toLowerCase())?.label ?? key;
}
export const isPlatform = (s: string): s is PlatformKey => PLATFORMS.some((p) => p.key === s);

// Price with its own currency: never converted, never mixed (Arqana sells in euros).
export function money(amount: number | null | undefined, currency: string | null | undefined = "USD"): string {
  if (amount == null || !Number.isFinite(Number(amount))) return "No price";
  const cur = /^[A-Z]{3}$/.test(String(currency ?? "").toUpperCase()) ? String(currency).toUpperCase() : "USD";
  try {
    return Number(amount).toLocaleString(cur === "EUR" ? "en-IE" : "en-US", { style: "currency", currency: cur, maximumFractionDigits: 0 });
  } catch {
    return `${cur} ${Math.round(Number(amount)).toLocaleString("en-US")}`;
  }
}
export const cents = (c: number | null | undefined) => money(c == null ? null : Number(c) / 100, "USD");

export type Outcome = "sold" | "rna" | "out";
// Sale companies write the outcome many ways: "Sold", "RNA", "Not sold", "No sale", "Out", "Scratched", "Withdrawn".
export function outcomeOf(status: string | null | undefined, price: number | null | undefined): Outcome {
  const s = String(status ?? "").toLowerCase();
  if (/(^|\b)(out|scratch|withdr|vet out|not offered)/.test(s)) return "out";
  if (/rna|not sold|no sale|no bid|pass|buy ?back|bought back|reserve not/.test(s)) return "rna";
  if (/sold/.test(s)) return "sold";
  return price && Number(price) > 0 ? "sold" : "out";
}
export const OUTCOME_LABEL: Record<Outcome, string> = { sold: "Sold", rna: "RNA (not sold)", out: "Out" };
export const OUTCOME_SHORT: Record<Outcome, string> = { sold: "Sold", rna: "RNA", out: "Out" };

const SEX: Record<string, string> = { c: "Colt", f: "Filly", g: "Gelding", m: "Mare", s: "Stallion", h: "Stallion", r: "Ridgling" };
export function sexLabel(s: string | null | undefined): string {
  if (!s) return "";
  const t = s.trim();
  if (t.length === 1) return SEX[t.toLowerCase()] ?? t;
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
}

export function saleDay(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export const yearOf = (iso: string | null | undefined): number | null => {
  const m = /^(\d{4})/.exec(String(iso ?? ""));
  return m ? Number(m[1]) : null;
};

// Text inputs for the search: trimmed, capped, LIKE wildcards stripped (the backend strips them too).
export function cleanQuery(s: unknown, max = 80): string {
  return String(s ?? "").replace(/[%_\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
export function cleanYear(s: unknown): number | null {
  const n = Number(s);
  return Number.isInteger(n) && n >= 1950 && n <= 2100 ? n : null;
}
