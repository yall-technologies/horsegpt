import type { Metadata } from "next";
import { requireAdmin } from "@features/admin-support/server";
import { StaffPage } from "@features/directory-services/server";

export const metadata: Metadata = { title: "Directory: waiting for staff" };
export default async function DirectoryWaitingPage() {
  await requireAdmin();
  return <StaffPage />;
}
