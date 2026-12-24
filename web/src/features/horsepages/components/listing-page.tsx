import { ButtonLink, Card, PageShell, parsePageShellTab } from "@core/ui";
import type { Listing } from "../services/load-listing";

const KIND_LABELS: Record<string, string> = { business: "Business", ranch: "Ranch", person: "Person", horse: "Horse" };

/** A published HorsePage. It only shows for a record that has no fuller page of its own. */
export function ListingPage({ listing, href, tab }: { listing: Listing; href: string; tab?: string }) {
  return (
    <PageShell
      entityType={listing.kind === "horse" ? "animal" : listing.kind === "person" ? "person" : "organization"}
      entityUuid={listing.entity_uuid}
      title={listing.title}
      subtitle={listing.town}
      entityPill={KIND_LABELS[listing.kind] ?? "Page"}
      claimed={listing.claim_status === "claimed"}
      canonicalHref={href}
      activeTab={parsePageShellTab(tab)}
      followSlot={<ButtonLink href="/crm/follow" variant="primary">Follow or subscribe</ButtonLink>}
      aboutContent={<Card><p>{listing.town ? `Based in ${listing.town}.` : "The owner hasn't added details yet."}</p></Card>}
    />
  );
}
