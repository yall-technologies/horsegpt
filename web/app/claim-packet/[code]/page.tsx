import type { Metadata } from "next";
import { LinkedPacketPage } from "@features/insurance/server";

export const metadata: Metadata = { title: "Claim packet", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default LinkedPacketPage;
