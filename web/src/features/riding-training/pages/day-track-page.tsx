import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";

export const dayTrackMetadata: Metadata = { title: "Sort this track" };

export async function DayTrackPage() {
  return <PageHeader title="Sort this track" />;
}
