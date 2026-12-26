import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";

export const devicesMetadata: Metadata = { title: "Straps and tags" };

export async function DevicesPage() {
  return <PageHeader title="Straps and tags" />;
}
