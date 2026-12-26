import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";

export const routeMetadata: Metadata = { title: "Route" };

export async function RoutePage() {
  return <PageHeader title="Route" />;
}
