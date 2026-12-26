import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";

export const sessionsMetadata: Metadata = { title: "Timed sessions" };

export async function SessionsPage() {
  return <PageHeader title="Timed sessions" />;
}
