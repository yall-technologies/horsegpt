import type { Metadata } from "next";
import { LegalPageView, legalMetadata, legalSlugs } from "@features/trust-safety/server";

export const dynamicParams = false;
export function generateStaticParams() {
  return legalSlugs();
}
export function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return legalMetadata(props);
}
export default LegalPageView;
