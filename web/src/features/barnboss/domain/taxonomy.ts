export type TaxonKind = "feed" | "breed" | "discipline" | "goal";

export function normalizeFreeText(raw: string, aliases: { raw: string; canonical: string; kind: TaxonKind }[], kind: TaxonKind): string {
  const needle = raw.trim().toLowerCase();
  const hit = aliases.find((row) => row.kind === kind && row.raw.toLowerCase() === needle);
  return hit?.canonical ?? raw.trim();
}
