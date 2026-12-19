import { ISO_DAY } from "../../config/caps";
import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, EmptyState, PageHeader, Tabs } from "@core/ui";
import { LoadFailed, NotOnYet, PhotoBox, ProgressBar, Saved } from "../view";
import { endsLabel } from "../../domain/community";
import { fundraiserProgress, listFundraisers, myPages, photoUrls } from "../community-board";

export const communityFundraisersMetadata: Metadata = { title: "Fundraisers" };

// Open fundraisers from farms, rescues and clubs; "Yours" shows the ones for pages you run.
export async function CommunityFundraisersScreen({ searchParams }: { searchParams: Promise<{ tab?: string; deleted?: string }> }) {
  const sp = await searchParams;
  const tab = sp.tab === "mine" ? "mine" : sp.tab === "closed" ? "closed" : "open";
  const pages = await myPages();
  const list = await listFundraisers(tab === "mine" ? { profileIds: pages.rows.map((p) => p.id) } : { status: tab });
  const [progress, photos] = await Promise.all([fundraiserProgress(list.rows.map((f) => f.id)), photoUrls(list.rows.map((f) => f.photo_path))]);
  const today = new Date().toISOString().slice(0, ISO_DAY);
  const canStart = pages.rows.length > 0;
  return (
    <>
      <PageHeader title="Fundraisers" sub="Farms, rescues and clubs raising money for their horses. Every gift shows on the page."
        action={<ButtonLink href="/community/fundraisers/new" variant="primary" icon="plus">Start one</ButtonLink>} />
      <Saved show={sp.deleted === "1"}>Fundraiser deleted.</Saved>
      <Tabs label="Fundraisers" current={tab} items={[
        { key: "open", label: "Open", href: "/community/fundraisers" },
        { key: "closed", label: "Closed", href: "/community/fundraisers?tab=closed" },
        { key: "mine", label: "Yours", href: "/community/fundraisers?tab=mine" },
      ]} />
      {list.state === "missing" ? <NotOnYet what="Fundraisers" /> : list.state === "error" ? <LoadFailed what="Fundraisers" href={`/community/fundraisers?tab=${tab}`} /> : list.rows.length === 0 ? (
        tab === "mine" ? (
          <EmptyState icon="heart" title="No fundraisers from your pages yet"
            body={canStart ? "Raise money for hay, vet bills or a new arena. It takes two minutes." : "Fundraisers come from a farm, rescue or club page. Make a page first, then start one."}
            action={canStart ? { label: "Start a fundraiser", href: "/community/fundraisers/new" } : { label: "Make a page", href: "/profiles/new" }} />
        ) : <EmptyState icon="heart" title={tab === "closed" ? "No closed fundraisers yet" : "No open fundraisers right now"} body="When a farm, rescue or club starts one, it shows here." />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.rows.map((f) => {
            const p = progress.get(f.id) ?? { raised_cents: 0, donors: 0 };
            const ends = f.status === "closed" ? "Closed" : endsLabel(f.ends_on, today);
            return (
              <li key={f.id} className="overflow-hidden rounded-[16px] border border-line bg-card">
                <PhotoBox url={f.photo_path ? photos.get(f.photo_path) : null} alt="" className="h-36 w-full" />
                <div className="grid gap-3 p-4">
                  <div>
                    <h2 className="text-[18px]"><Link href={`/community/fundraisers/${f.id}`} className="text-ink no-underline hover:underline">{f.title}</Link></h2>
                    <p className="text-[14.5px] text-muted">{f.profile?.name ?? "A member page"}{ends ? ` · ${ends}` : ""}</p>
                  </div>
                  <ProgressBar raised={p.raised_cents} goal={f.goal_cents} donors={p.donors} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
