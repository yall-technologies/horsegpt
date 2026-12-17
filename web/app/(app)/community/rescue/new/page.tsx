import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { ListingForm } from "@/components/community/rescue-forms";
import { BackLink, Hint } from "@/components/community/view";
import { myId, myPages } from "@/lib/data/community-board";

export const metadata: Metadata = { title: "List a horse" };

export default async function NewListingPage() {
  const [pages, me] = await Promise.all([myPages(), myId()]);
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/community/rescue">Rescue and rehoming</BackLink>
      <PageHeader title="List a horse" sub="Members can ask you about the horse. Mark it adopted when it has a new home." />
      <div className="mb-5"><Hint>Be honest about health and behavior. It finds the right home faster and keeps horses safe.</Hint></div>
      <ListingForm pages={pages.rows} userId={me ?? ""} />
    </div>
  );
}
