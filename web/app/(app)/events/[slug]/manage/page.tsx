import { notFound, redirect } from "next/navigation";
import { eventIdForSlug } from "@/lib/data/event-slug";

// Run an event (tickets, streams, map, timing files): the event's manage screen. It checks who may run it.
export default async function EventManage({ params }: { params: Promise<{ slug: string }> }) {
  const id = await eventIdForSlug((await params).slug);
  if (!id) notFound();
  redirect(`/event/${id}/manage`);
}
