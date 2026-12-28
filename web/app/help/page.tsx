import type { Metadata } from "next";
import { HelpPage } from "@features/trust-safety/server";

export const metadata: Metadata = { title: "Help" };
// Read on each visit: a page made at build time kept showing "didn't load" when the articles couldn't be read then.
export const dynamic = "force-dynamic";
export default HelpPage;
