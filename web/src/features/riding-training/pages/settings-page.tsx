import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";

export const rideSettingsMetadata: Metadata = { title: "Riding settings" };

export async function RideSettingsPage() {
  return <PageHeader title="Riding settings" />;
}
