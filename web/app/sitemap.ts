import type { MetadataRoute } from "next";
import { legalSlugs } from "@features/trust-safety/server";
import { SEARCH_PAGES } from "@core/config/search-pages";
import { SITE, searchIsOpen } from "@core/config/search-host";

export const dynamic = "force-dynamic";

// Lists only pages that open without signing in. Empty until an admin lets search engines in.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!(await searchIsOpen())) return [];
  return [...SEARCH_PAGES, ...legalSlugs().map(({ slug }) => `/legal/${slug}`)].map((path) => ({ url: `${SITE}${path}` }));
}
