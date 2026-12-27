import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, ButtonLink, Card, EmptyState, Icon, PageHeader } from "@core/ui";
import { DonateForm } from "@/components/community/fundraiser-forms";
import { StatusButtons } from "@/components/community/bits";
import { BackLink, LoadFailed, NotOnYet, PhotoBox, ProgressBar, Saved } from "@/components/community/view";
import { fundraiserStatusAction } from "../../actions";
import { endsLabel, money } from "@/lib/community";
import { fundraiserDonors, fundraiserProgress, getFundraiser, myPages, photoUrls } from "@/lib/data/community-board";
import { giftPaymentsReady, saleTakesCards } from "@features/plans-billing/server";

export const metadata: Metadata = { title: "Fundraiser" };

export default async function FundraiserPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; canceled?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const r = await getFundraiser(id);
  if (r.state === "missing") return <NotOnYet what="Fundraisers" />;
  if (r.state === "error") return <LoadFailed what="This fundraiser" href={`/community/fundraisers/${id}`} />;
  const f = r.rows[0];
  if (!f) notFound();
  const [progress, donors, pages, photos] = await Promise.all([fundraiserProgress([id]), fundraiserDonors(id), myPages(), photoUrls([f.photo_path])]);
  const p = progress.get(id) ?? { raised_cents: 0, donors: 0 };
  const admin = pages.rows.some((pg) => pg.id === f.profile_id);
  const today = new Date().toISOString().slice(0, 10);
  const ends = endsLabel(f.ends_on, today);
  const open = f.status === "open" && ends !== "Ended";
  const payments = giftPaymentsReady();
  const paused = open && payments && !(await saleTakesCards("gift", id));
  return (
    <div className="mx-auto max-w-5xl">
      <BackLink href="/community/fundraisers">Fundraisers</BackLink>
      <Saved show={sp.saved === "1"}>Saved. Members can see this fundraiser now.</Saved>
      {sp.canceled === "1" && <p role="status" className="notice mb-4">Checkout was cancelled. Nothing was charged.</p>}
      <PageHeader title={f.title} sub={<>By {f.profile ? <Link href={`/profiles/${f.profile.slug}`}>{f.profile.name}</Link> : "a member page"}{ends ? ` · ${ends}` : ""}</>}
        action={admin ? <ButtonLink href={`/community/fundraisers/${id}/edit`} icon="pencil">Edit</ButtonLink> : undefined}>
        {!open && <Badge tone="neutral" className="mt-2">Closed</Badge>}
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid content-start gap-5">
          <PhotoBox url={f.photo_path ? photos.get(f.photo_path) : null} alt={`Photo for ${f.title}`} className="h-56 w-full rounded-[16px] border border-line md:h-72" />
          <Card><h2 className="mb-2 text-[18px]">The story</h2><p className="long-text whitespace-pre-line">{f.story}</p></Card>
          <Card>
            <h2 className="mb-3 text-[18px]">Donors</h2>
            {donors.state === "error" ? <LoadFailed what="The donor list" href={`/community/fundraisers/${id}`} />
              : donors.rows.length === 0 ? <p className="text-muted">No gifts yet. Be the first.</p> : (
                <ul className="grid divide-y divide-line" aria-label="Donors">
                  {donors.rows.map((d) => (
                    <li key={d.id} className="flex items-start gap-3 py-3">
                      <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-side text-teal"><Icon name="heart" size={18} /></span>
                      <span className="grid min-w-0 flex-1">
                        <span className="font-semibold">{d.name ?? "Anonymous"}{d.mine && <span className="font-normal text-muted"> (you)</span>}</span>
                        {d.message && <span className="long-text text-[15px] text-muted">{d.message}</span>}
                      </span>
                      <span className="font-semibold">{money(d.amount_cents)}</span>
                    </li>
                  ))}
                </ul>
              )}
          </Card>
        </div>
        <div className="grid content-start gap-4">
          <Card><ProgressBar raised={p.raised_cents} goal={f.goal_cents} donors={p.donors} big /></Card>
          {open ? <Card><h2 className="mb-3 text-[18px]">Give</h2>{paused ? <p role="status" className="notice">Card gifts are paused for this fundraiser.</p> : <DonateForm id={id} payments={payments} />}</Card>
            : <EmptyState icon="heart" title="This fundraiser is closed" body={f.thank_you ?? "Thank you to everyone who gave."} />}
          {admin && (
            <Card tone="cream">
              <h2 className="mb-2 text-[17px]">For page admins</h2>
              <p className="mb-3 text-[15px] text-muted">Closing stops new gifts. The page and donor list stay up.</p>
              <StatusButtons action={fundraiserStatusAction} id={id} buttons={[
                f.status === "open" ? { op: "close", label: "Close fundraiser", pending: "Closing…" } : { op: "open", label: "Open again", pending: "Opening…" },
                ...(p.donors === 0 ? [{ op: "delete", label: "Delete", pending: "Deleting…", variant: "danger" as const, confirm: "Delete this fundraiser? This can't be undone." }] : []),
              ]} />
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
