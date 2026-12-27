import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { getMyListing, myProfiles } from "@/lib/data/market";
import { isUuid, KIND_LABEL, STATUS_LABEL } from "@/lib/market/core";
import { Badge, EmptyState, Icon, PageHeader } from "@core/ui";
import { Failed } from "@/components/market/bits";
import { AdForm } from "@/components/market/ad-form";
import { AdHeldNote, adOwnState, adSettingList } from "@features/marketplace/server";

export const metadata: Metadata = { title: "Edit ad" };

export default async function EditAdPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await getMe();
  if (!me) redirect(`/sign-in?next=/market/${id}/edit`);
  const back = <Link href="/market/mine" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />My ads</Link>;
  if (!isUuid(id)) return <div className="mx-auto max-w-[760px]">{back}<NotYours /></div>;
  const [{ listing: l, state }, profiles, breeds, disciplines, held] = await Promise.all([getMyListing(id), myProfiles(), adSettingList("market_breeds"), adSettingList("market_disciplines"), adOwnState(id)]);
  if (state === "error") return <div className="mx-auto max-w-[760px]">{back}<Failed what="this ad" href={`/market/${id}/edit`} /></div>;
  if (!l) return <div className="mx-auto max-w-[760px]">{back}<NotYours /></div>;
  const s = (v: unknown) => (v == null ? "" : String(v));
  return (
    <div className="mx-auto grid max-w-[760px] gap-1">
      {back}
      <PageHeader title="Edit your ad" sub={<span className="inline-flex flex-wrap items-center gap-2">{KIND_LABEL[l.kind]} <Badge>{STATUS_LABEL[l.status]}</Badge></span>} />
      <AdHeldNote parentOk={held.parent_ok} held={Boolean(held.held_at)} taken={Boolean(held.hidden_at)} />
      <AdForm breeds={breeds} disciplines={disciplines} kind={l.kind} userId={me.userId} listingId={l.id} newId={l.id} horses={[]} profiles={profiles}
        photos={l.photos.map((p) => ({ path: p.path, url: p.url ?? null }))}
        values={{
          title: l.title, description: l.description ?? "", price: l.price_cents == null ? "" : String(l.price_cents / 100), price_mode: l.price_mode ?? "",
          breed: s(l.breed), sex: s(l.sex), color: s(l.color), foal_year: s(l.foal_year), height: s(l.height_hands), disciplines: l.disciplines, sire: s(l.sire),
          dam: s(l.dam), city: s(l.city), state: s(l.state), video_url: s(l.video_url), share_records: l.share_records, animal_id: s(l.animal_id),
          registry_horse_id: s(l.registry_horse_id), profile_id: s(l.profile_id), details: l.details,
        }} />
    </div>
  );
}

function NotYours() {
  return <EmptyState icon="search" title="That ad isn't one of yours" body="You can edit ads you posted. They're all under My ads." action={{ label: "Go to My ads", href: "/market/mine" }} />;
}
