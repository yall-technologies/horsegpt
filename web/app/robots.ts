import type { MetadataRoute } from "next";
import { SITE, searchIsOpen } from "@core/config/search-host";

export const dynamic = "force-dynamic";

// robots.txt follows the Admin switch. Pages that need a sign-in are kept out by a header from proxy.ts, so they need no list here.
export default async function robots(): Promise<MetadataRoute.Robots> {
  if (!(await searchIsOpen())) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" }, sitemap: `${SITE}/sitemap.xml` };
}
