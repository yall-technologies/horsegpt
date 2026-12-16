import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "All areas" };

// Placeholder: this screen is being built in the current rebuild.
export default function AllAreasPage() {
  return (
    <>
      <PageHeader title="All areas" />
      <EmptyState icon="areas" title="Coming in this rebuild"
        body="Every part of running horses (health, feed, farrier, training, travel, money and more) in one list. Until then, ask the chat anything."
        action={{ label: "Ask HorseGPT", href: "/chat" }} />
    </>
  );
}
