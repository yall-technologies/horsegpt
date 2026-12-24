import { cache } from "react";
import { pageTitle } from "@core/data/page-title";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, ButtonLink, Card, Icon, PageHeader } from "@core/ui";
import { StatusButtons } from "@/components/community/bits";
import { EnquiryForm } from "@/components/community/rescue-forms";
import { ReportMember } from "@/components/community/safety";
import { BackLink, Facts, LoadFailed, NotOnYet, PhotoBox, Saved, STATUS_BADGE } from "@/components/community/view";
import { listingStatusAction } from "../../actions";
import { place, sexLabel } from "@/lib/community";
import { getListing, listingEnquiries, myEnquiry, myId, myPages, photoUrls } from "@/lib/data/community-board";

const readListing = cache(getListing);
export const generateMetadata = pageTitle<{ id: string }>("Horse for adoption", async ({ id }) => (await readListing(id)).rows[0]?.horse_name);

export default async function ListingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const r = await readListing(id);
  if (r.state === "missing") return <NotOnYet what="Rescue listings" icon="horse" />;
  if (r.state === "error") return <LoadFailed what="This horse" href={`/community/rescue/${id}`} />;
  const l = r.rows[0];
  if (!l) notFound();
  const [me, pages, photos] = await Promise.all([myId(), myPages(), photoUrls([l.photo_path])]);
  const mine = l.owner_id === me || (l.profile_id != null && pages.rows.some((p) => p.id === l.profile_id));
  const [enquiries, mineQ] = await Promise.all([mine ? listingEnquiries(id) : null, mine ? null : myEnquiry(id)]);
  const [tone, label] = STATUS_BADGE[l.status];
  return (
    <div className="mx-auto max-w-5xl">
      <BackLink href={mine ? "/community/rescue?show=mine" : "/community/rescue"}>Rescue and rehoming</BackLink>
      <Saved show={sp.saved === "1"}>Saved. Members can see this horse now.</Saved>
      <PageHeader title={l.horse_name}
        sub={l.kind === "adoption" ? <>For adoption from {l.profile ? <Link href={`/profiles/${l.profile.slug}`}>{l.profile.name}</Link> : "a rescue"}</> : "Rehoming by the owner"}
        action={mine ? <ButtonLink href={`/community/rescue/${id}/edit`} icon="pencil">Edit</ButtonLink> : undefined}>
        <p className="mt-2"><Badge tone={tone}>{label}</Badge></p>
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid content-start gap-5">
          <PhotoBox url={l.photo_path ? photos.get(l.photo_path) : null} alt={`Photo of ${l.horse_name}`} className="h-64 w-full rounded-[16px] border border-line md:h-80" />
          <Card>
            <Facts items={[
              ["Breed", l.breed], ["Sex", l.sex !== "unknown" ? sexLabel(l.sex) : null], ["Age", l.age_years != null ? `${l.age_years} years` : null],
              ["Height", l.height_hh != null ? `${l.height_hh} hands` : null], ["Color", l.color], ["Where", place(l.city, l.state)],
              ["Fee", l.fee_text], ["Best for", l.suited_for],
            ]} />
          </Card>
          <Card><h2 className="mb-2 text-[18px]">About {l.horse_name}</h2><p className="long-text whitespace-pre-line">{l.story}</p></Card>
          {mine && (
            <Card>
              <h2 className="mb-3 text-[18px]">Questions from members</h2>
              {!enquiries || enquiries.state === "error" ? <LoadFailed what="Questions" href={`/community/rescue/${id}`} />
                : enquiries.rows.length === 0 ? <p className="text-muted">No questions yet.</p> : (
                  <ul className="grid divide-y divide-line" aria-label="Questions">
                    {enquiries.rows.map((q) => (
                      <li key={q.id} className="grid gap-1.5 py-3">
                        <p className="font-semibold">{q.name}</p>
                        <p className="long-text whitespace-pre-line text-[15.5px]">{q.message}</p>
                        <p><Link href={`/messages/new?to=${q.sender_id}`} className="inline-flex min-h-11 items-center gap-1.5 font-semibold"><Icon name="chat" size={18} />Message {q.name}</Link></p>
                      </li>
                    ))}
                  </ul>
                )}
            </Card>
          )}
        </div>
        <div className="grid content-start gap-4">
          {mine ? (
            <Card tone="cream">
              <h2 className="mb-2 text-[17px]">Your listing</h2>
              <p className="mb-3 text-[15px] text-muted">Keep the status up to date so people don&rsquo;t ask about a horse that&rsquo;s gone.</p>
              <StatusButtons action={listingStatusAction} id={id} buttons={[
                ...(l.status !== "adopted" ? [{ op: "adopted", label: "Mark adopted", pending: "Saving…", variant: "primary" as const }] : []),
                ...(l.status === "available" ? [{ op: "pending", label: "Adoption pending", pending: "Saving…" }] : [{ op: "available", label: "Available again", pending: "Saving…" }]),
                { op: "delete", label: "Remove", pending: "Removing…", variant: "danger" as const, confirm: "Remove this listing and its questions?" },
              ]} />
            </Card>
          ) : l.status === "adopted" ? (
            <Card tone="cream"><p className="font-semibold">{l.horse_name} has a new home.</p><p className="text-muted">Look at other horses looking for one.</p></Card>
          ) : (
            <Card>
              <h2 className="mb-3 text-[18px]">Ask about {l.horse_name}</h2>
              <EnquiryForm id={id} sent={mineQ?.message ?? null} name={l.horse_name} />
            </Card>
          )}
          {!mine && <ReportMember userId={l.owner_id} what="this listing" back={`/community/rescue/${id}`} />}
        </div>
      </div>
    </div>
  );
}
