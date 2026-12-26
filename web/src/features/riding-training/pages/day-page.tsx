import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";

export const dayMetadata: Metadata = { title: "My day" };

export async function DayPage() {
  return <PageHeader title="My day" />;
}
