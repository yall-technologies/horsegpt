import type { Metadata } from "next";
import { CopyrightNotice } from "@features/trust-safety/server";

export const metadata: Metadata = { title: "Send a copyright notice" };
export const dynamic = "force-dynamic";
export default CopyrightNotice;
