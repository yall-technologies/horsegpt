import type { Metadata } from "next";
import { InviteOnlyPage } from "@features/accounts-signin/server";

export const metadata: Metadata = { title: "This test is invite-only" };
export default InviteOnlyPage;
