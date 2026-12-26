import type { Metadata } from "next";
import { PageHeader } from "@core/ui/page-header";

export const feedMetadata: Metadata = { title: "Others' rides" };

export async function FeedPage() {
  return <PageHeader title="Others' rides" />;
}
