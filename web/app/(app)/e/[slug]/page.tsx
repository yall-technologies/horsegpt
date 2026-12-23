import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { canonicalPathFor, normalizeSlug } from "@core/graph/canonical-slugs";
import { resolveCanonicalSlug } from "@core/graph/resolve-canonical-slug";
import { supabaseServer } from "@core/supabase/server";
import { Card, EmptyState, PageShell, parsePageShellTab } from "@core/ui";
import { day } from "@/components/results/format";

export const metadata: Metadata = { title: "Event" };

type EventRow = {
  id: string;
  slug: string | null;
  name: string;
  city: string | null;
  state: string | null;
  starts_at: string | null;
  ends_at: string | null;
  summary: string | null;
  owner_id: string | null;
};

export default async function CanonicalEventPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const decision = await resolveCanonicalSlug("event", slug);
  if (decision.action === "redirect") {
    permanentRedirect(decision.location);
  }

  const activeSlug = decision.action === "render" ? decision.canonicalSlug : normalizeSlug(slug);
  if (!activeSlug) notFound();

  const tab = parsePageShellTab(sp.tab);
  const canonicalHref = canonicalPathFor("event", activeSlug);
  const sb = await supabaseServer();

  const { data } = await sb
    .from("events")
    .select("id,slug,name,city,state,starts_at,ends_at,summary,owner_id")
    .eq("slug", activeSlug)
    .maybeSingle();

  const ev = data as EventRow | null;
  if (!ev) notFound();

  const location = [ev.city, ev.state].filter(Boolean).join(", ");
  const dates = [ev.starts_at ? day(ev.starts_at) : null, ev.ends_at ? day(ev.ends_at) : null]
    .filter(Boolean)
    .join(" – ");
  const subtitle = [dates, location].filter(Boolean).join(" · ") || "Equine Event";
  const entityUuid = decision.action === "render" ? decision.thingUuid : ev.id;
  const isClaimed = Boolean(ev.owner_id);

  return (
    <PageShell
      entityType="event_show"
      entityUuid={entityUuid}
      title={ev.name}
      subtitle={subtitle}
      entityPill="Event"
      role="Producer"
      claimed={isClaimed}
      verified={isClaimed}
      canonicalHref={canonicalHref}
      activeTab={tab}
      aboutContent={
        <Card>
          <p className="text-[15px] text-ink">{ev.summary || "No event overview posted yet."}</p>
          {dates ? <p className="mt-2 text-[14px] text-muted">Schedule: {dates}</p> : null}
          {location ? <p className="mt-1 text-[14px] text-muted">Location: {location}</p> : null}
        </Card>
      }
      recordsContent={
        <EmptyState
          icon="ribbon"
          title="Entries and results"
          body="Open the live event hub for entries, draw sheets, and results."
          action={{ label: "Open event hub", href: `/events/${ev.slug ?? activeSlug}` }}
        />
      }
      connectionsContent={
        <Card>
          <p className="text-[15px] text-muted">
            Competitors, producers, and venues linked to{" "}
            <Link href={`/events/${ev.slug ?? activeSlug}`} className="font-semibold underline">
              {ev.name}
            </Link>{" "}
            appear here as results are posted.
          </p>
        </Card>
      }
    />
  );
}
