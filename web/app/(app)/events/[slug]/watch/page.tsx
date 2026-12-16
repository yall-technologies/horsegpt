import { notFound, redirect } from "next/navigation";
import { eventIdForSlug } from "@/lib/data/event-slug";

// Watch an event's live stream and replays: the event's Watch tab.
export default async function EventWatch({ params }: { params: Promise<{ slug: string }> }) {
  const id = await eventIdForSlug((await params).slug);
  if (!id) notFound();
  redirect(`/event/${id}?tab=watch`);
}
