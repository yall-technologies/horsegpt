import { socialLimits } from "../../config/limits";
import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { ListingForm } from "../rescue-forms";
import { BackLink, Hint } from "../view";
import { myId, myPages } from "../community-board";

export const communityRescueNewMetadata: Metadata = { title: "List a horse" };

export async function CommunityRescueNewScreen() {
  const L = await socialLimits();
  const [pages, me] = await Promise.all([myPages(), myId()]);
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/community/rescue">Rescue and rehoming</BackLink>
      <PageHeader title="List a horse" sub="Members can ask you about the horse. Mark it adopted when it has a new home." />
      <div className="mb-5"><Hint>Be honest about health and behavior. It finds the right home faster and keeps horses safe.</Hint></div>
      <ListingForm pages={pages.rows} userId={me ?? ""} photoMb={L.social_photo_mb} />
    </div>
  );
}
