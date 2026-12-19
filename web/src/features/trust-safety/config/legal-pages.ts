import data from "./legal-pages.json";

// HorseGPT legal pages. Content lives in pages.json (also copied to Google Docs for the attorney).
export type LegalBlock = { text: string } | { list: string[] };
export type LegalSection = { heading: string; blocks: LegalBlock[] };
export type LegalPage = { slug: string; title: string; group: string; summary: string; sections: LegalSection[] };

export const LEGAL_UPDATED: string = data.updated;
export const LEGAL_GROUPS: string[] = data.groups;
export const LEGAL_PAGES: LegalPage[] = data.pages as LegalPage[];

export function legalPage(slug: string): LegalPage | undefined {
  return LEGAL_PAGES.find((p) => p.slug === slug);
}
