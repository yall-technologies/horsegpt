import type { Metadata } from "next";
import { ParentAccounts } from "@features/trust-safety/server";

export const metadata: Metadata = { title: "Accounts for riders under 13" };
export const dynamic = "force-dynamic";
export default ParentAccounts;
