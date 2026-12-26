import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";

export const drillsMetadata: Metadata = { title: "Drills" };

export async function DrillsPage() {
  return <PageHeader title="Drills" />;
}
