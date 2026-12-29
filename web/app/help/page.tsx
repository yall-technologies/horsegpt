import type { Metadata } from "next";
import { HelpPage } from "@features/trust-safety/server";

export const metadata: Metadata = { title: "Help" };
export const dynamic = "force-static";
export default HelpPage;
