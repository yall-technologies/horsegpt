import { permanentRedirect, redirect } from "next/navigation";
import { resolveCanonicalSlug } from "@core/graph/resolve-canonical-slug";

// Short address. An event has one page, /events/<slug>, so this goes there.
export default async function EventAddress({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const found = await resolveCanonicalSlug("event", slug);
  if (found.action === "redirect") permanentRedirect(found.location);
  redirect(`/events/${encodeURIComponent(slug)}`);
}
