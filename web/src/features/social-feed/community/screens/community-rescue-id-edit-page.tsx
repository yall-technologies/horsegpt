import { socialLimits } from "../../config/limits";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@core/ui";
import { ListingForm } from "../rescue-forms";
import { BackLink, LoadFailed, NotOnYet } from "../view";
import { getListing, myId, myPages, photoUrls } from "../community-board";

export const communityRescueIdEditMetadata: Metadata = { title: "Edit listing" };

export async function CommunityRescueIdEditScreen({ params }: { params: Promise<{ id: string }> }) {
  const L = await socialLimits();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [r, pages, me] = await Promise.all([getListing(id), myPages(), myId()]);
  if (r.state === "missing") return <NotOnYet what="Rescue listings" icon="horse" />;
  if (r.state === "error") return <LoadFailed what="This horse" href={`/community/rescue/${id}/edit`} />;
  const l = r.rows[0];
  if (!l) notFound();
  const mine = l.owner_id === me || (l.profile_id != null && pages.rows.some((p) => p.id === l.profile_id));
  const photos = await photoUrls([l.photo_path]);
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={`/community/rescue/${id}`}>Back to {l.horse_name}</BackLink>
      <PageHeader title="Edit listing" />
      {mine ? <ListingForm pages={pages.rows} userId={me ?? ""} photoMb={L.social_photo_mb} existing={l} photoUrl={l.photo_path ? photos.get(l.photo_path) : null} />
        : <EmptyState icon="lock" title="Only the person or rescue that listed this horse can edit it" />}
    </div>
  );
}
