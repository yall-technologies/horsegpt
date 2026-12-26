import type { Metadata } from "next";
import { PaperPage } from "@features/stablebook/server";

export const metadata: Metadata = { title: "Check HorseGPT papers", robots: { index: false, follow: false } };
export default PaperPage;
