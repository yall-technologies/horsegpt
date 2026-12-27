import type { Metadata } from "next";
import { LinkedInvoicePage } from "@features/money/server";

export const metadata: Metadata = { title: "Invoice", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default LinkedInvoicePage;
