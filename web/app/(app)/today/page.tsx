import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Today" };

// Placeholder: this screen is being built in the current rebuild.
export default function TodayPage() {
  return (
    <>
      <PageHeader title="Today" />
      <EmptyState icon="today" title="Coming in this rebuild"
        body="Due today and this week across all your horses, in one place. Until then, ask the chat anything."
        action={{ label: "Ask HorseGPT", href: "/chat" }} />
    </>
  );
}
