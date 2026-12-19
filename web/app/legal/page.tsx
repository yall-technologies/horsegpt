import type { Metadata } from "next";
import { LegalIndex } from "@features/trust-safety/server";

export const metadata: Metadata = { title: "Legal" };
export const dynamic = "force-static";
export default LegalIndex;
