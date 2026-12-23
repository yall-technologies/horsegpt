import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { canonicalPathFor, isValidSlug, normalizeSlug } from "@core/graph/canonical-slugs";
import { resolveCanonicalSlug } from "@core/graph/resolve-canonical-slug";
import { supabaseServer } from "@core/supabase/server";
import { ButtonLink, Card, EmptyState, PageShell, parsePageShellTab } from "@core/ui";
import { FollowButton } from "@/components/profiles/follow-button";
import { getFollowing, getPageFollowCount } from "@/lib/data/profiles";

export const metadata: Metadata = { title: "Page" };

type ProfileRow = {
  id: string;
  slug: string;
  name: string;
  kind: string;
  city: string | null;
  state: string | null;
  about: string | null;
  owner_id: string | null;
};

type ListingRow = {
  id: string;
  entity_uuid: string;
  title: string;
  kind: string;
  claim_status: string;
  town: string | null;
};

export default async function CanonicalEntityPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const decision = await resolveCanonicalSlug("page", slug);
  if (decision.action === "redirect") {
    permanentRedirect(decision.location);
  }

  const activeSlug = decision.action === "render" ? decision.canonicalSlug : normalizeSlug(slug);
  if (!activeSlug || !isValidSlug(activeSlug)) notFound();

  const tab = parsePageShellTab(sp.tab);
  const canonicalHref = canonicalPathFor("page", activeSlug);
  const sb = await supabaseServer();

  const { data: profileData } = await sb
    .from("profiles")
    .select("id,slug,name,kind,city,state,about,owner_id")
    .eq("slug", activeSlug)
    .maybeSingle();

  const profile = profileData as ProfileRow | null;
  if (profile) {
    const [followers, follow] = await Promise.all([getPageFollowCount(profile.id), getFollowing(profile.id)]);
    const location = [profile.city, profile.state].filter(Boolean).join(", ");
    const entityUuid = decision.action === "render" ? decision.thingUuid : profile.id;
    const isClaimed = Boolean(profile.owner_id);

    return (
      <PageShell
        entityType="organization"
        entityUuid={entityUuid}
        title={profile.name}
        subtitle={location || "Farm, Business, or Club on HorseGPT"}
        entityPill={profile.kind || "Page"}
        role="Producer"
        claimed={isClaimed}
        verified={isClaimed}
        followerCount={followers ?? undefined}
        canonicalHref={canonicalHref}
        activeTab={tab}
        followSlot={follow.open ? <FollowButton profileId={profile.id} following={follow.following} label={profile.name} /> : null}
        aboutContent={
          <Card>
            <p className="text-[15px] text-ink">{profile.about || "No bio added yet."}</p>
            {location ? <p className="mt-2 text-[14px] text-muted">{location}</p> : null}
          </Card>
        }
        connectionsContent={
          <Card>
            <p className="text-[15px] text-muted">
              View linked horses and team members on the{" "}
              <Link href={`/profiles/${profile.slug}`} className="font-semibold underline">
                full profile directory
              </Link>
              .
            </p>
          </Card>
        }
      />
    );
  }

  const { data: listingData } = decision.action === "render"
    ? await sb
        .from("horsepages_listings")
        .select("id,entity_uuid,title,kind,claim_status,town")
        .eq("entity_uuid", decision.thingUuid)
        .maybeSingle()
    : { data: null };

  const listing = listingData as ListingRow | null;
  if (!listing) notFound();

  return (
    <PageShell
      entityType="organization"
      entityUuid={listing.entity_uuid}
      title={listing.title}
      subtitle={listing.town ?? "HorseGPT Page"}
      entityPill={listing.kind || "Business"}
      role="Producer"
      claimed={listing.claim_status === "claimed"}
      verified={listing.claim_status === "claimed"}
      canonicalHref={canonicalHref}
      activeTab={tab}
      followSlot={<ButtonLink href="/crm/follow" variant="primary">Follow or subscribe</ButtonLink>}
      aboutContent={
        <EmptyState
          icon="profiles"
          title="About this page"
          body={listing.town ? `Based in ${listing.town}.` : "Details will appear here once updated by the page owner."}
        />
      }
    />
  );
}
