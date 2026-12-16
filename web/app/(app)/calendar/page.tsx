import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Calendar" };

// Placeholder: this screen is being built in the current rebuild.
export default function CalendarPage() {
  return (
    <>
      <PageHeader title="Calendar" />
      <EmptyState icon="calendar" title="Coming in this rebuild"
        body="Shows, vet and farrier visits, entries and reminders on one calendar. Until then, ask the chat anything."
        action={{ label: "Ask HorseGPT", href: "/chat" }} />
    </>
  );
}
