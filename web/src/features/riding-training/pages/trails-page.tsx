import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";

export const trailsMetadata: Metadata = { title: "Trail reports" };

export async function TrailsPage() {
  return <PageHeader title="Trail reports" />;
}
