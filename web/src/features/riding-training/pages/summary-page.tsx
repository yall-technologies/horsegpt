import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";

export const summaryMetadata: Metadata = { title: "Your riding summary" };

export async function SummaryPage() {
  return <PageHeader title="Your riding summary" />;
}
