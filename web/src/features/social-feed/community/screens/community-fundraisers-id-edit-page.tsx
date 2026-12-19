import { socialLimits } from "../../config/limits";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@core/ui";
import { FundraiserForm } from "../fundraiser-forms";
import { BackLink, LoadFailed, NotOnYet } from "../view";
import { getFundraiser, myId, myPages, photoUrls } from "../community-board";

export const communityFundraisersIdEditMetadata: Metadata = { title: "Edit fundraiser" };

export async function CommunityFundraisersIdEditScreen({ params }: { params: Promise<{ id: string }> }) {
  const L = await socialLimits();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [r, pages, me] = await Promise.all([getFundraiser(id), myPages(), myId()]);
  if (r.state === "missing") return <NotOnYet what="Fundraisers" />;
  if (r.state === "error") return <LoadFailed what="This fundraiser" href={`/community/fundraisers/${id}/edit`} />;
  const f = r.rows[0];
  if (!f) notFound();
  const photos = await photoUrls([f.photo_path]);
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={`/community/fundraisers/${id}`}>Back to the fundraiser</BackLink>
      <PageHeader title="Edit fundraiser" />
      {pages.rows.some((p) => p.id === f.profile_id) ? (
        <FundraiserForm pages={pages.rows} userId={me ?? ""} photoMb={L.social_photo_mb} existing={f} photoUrl={f.photo_path ? photos.get(f.photo_path) : null} />
      ) : <EmptyState icon="lock" title="Only the page's admins can edit this" />}
    </div>
  );
}
