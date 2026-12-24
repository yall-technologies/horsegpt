// The pages anyone can open without signing in and a search engine may list once the seo_indexing_enabled switch is on.
// Each legal document (/legal/<name>) counts too; sitemap.ts adds them from the legal list. Everything else stays out.
export const SEARCH_PAGES = ["/", "/help", "/help/install", "/privacy", "/terms", "/legal"] as const;
export const LEGAL_DOCUMENT = /^\/legal\/[a-z0-9-]+$/;
export const NO_SEARCH = "noindex, nofollow";

export const isSearchPage = (path: string) => (SEARCH_PAGES as readonly string[]).includes(path) || LEGAL_DOCUMENT.test(path);
