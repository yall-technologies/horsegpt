import { socialLimits } from "../../config/limits";
import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@core/ui";
import { FundraiserForm } from "../fundraiser-forms";
import { BackLink, LoadFailed } from "../view";
import { myId, myPages } from "../community-board";

export const communityFundraisersNewMetadata: Metadata = { title: "Start a fundraiser" };

export async function CommunityFundraisersNewScreen() {
  const L = await socialLimits();
  const [pages, me] = await Promise.all([myPages(), myId()]);
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href="/community/fundraisers">Fundraisers</BackLink>
      <PageHeader title="Start a fundraiser" sub="For a farm, rescue or club page you run. Members give through Stripe; the money goes to the page." />
      {pages.state === "error" ? <LoadFailed what="Your pages" href="/community/fundraisers/new" />
        : pages.rows.length === 0 ? (
          <EmptyState icon="farm" title="You need a page first" body="Fundraisers come from a farm, rescue or club page, so members know who they're giving to." action={{ label: "Make a page", href: "/profiles/new" }} />
        ) : <FundraiserForm pages={pages.rows} userId={me ?? ""} photoMb={L.social_photo_mb} />}
    </div>
  );
}
