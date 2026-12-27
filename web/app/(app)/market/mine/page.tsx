import type { Metadata } from "next";
import Link from "next/link";
import { myLeads, myListings } from "@/lib/data/market";
import { INQUIRY_LABEL, isFeatured, LEAD_STATUSES, nextStatuses, priceLabel, sinceLabel, sinceWords, STATUS_LABEL, usd, type LeadStatus } from "@/lib/market/core";
import { Badge, ButtonLink, EmptyState, Icon, PageHeader, cx } from "@core/ui";
import { Failed, MarketNav, NotOn, Notice, PhotoBox } from "@/components/market/bits";
import { MineAdTools, MineStillForSale, MySales, type MineNumbers, type MinePrivate } from "@features/marketplace/server";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { readLiveFlag } from "@core/policy/live-flag";
import { myGroups } from "@/lib/data/groups";
import { FeatureForm, LeadStatusForm, StatusButtons } from "@/components/market/forms";

export const metadata: Metadata = { title: "My ads" };

const TONE: Record<string, "ok" | "warn" | "neutral" | "teal"> = { active: "ok", pending: "warn", sold: "teal", draft: "neutral", withdrawn: "neutral", expired: "neutral" };

// The seller's side: my ads (status, views, questions), the leads they bring, and featuring an ad.
export default async function MyAdsPage({ searchParams }: { searchParams: Promise<{ tab?: string; saved?: string; featured?: string; ask?: string; done?: string }> }) {
  const sp = await searchParams;
  const tab = sp.tab === "leads" ? "leads" : "ads";
  const { sb } = await db();
  const [boardsOn, timeZone] = await Promise.all([readLiveFlag("market_group_boards"), getTz()]);
  const [ads, leads, numbers, secrets, onBoards, groups] = await Promise.all([
    myListings(), myLeads(), sb.rpc("my_ad_numbers"), sb.from("listing_private").select("listing_id, min_offer_cents, auto_reply, note"),
    sb.from("listing_groups").select("listing_id, group_id"), boardsOn ? myGroups() : Promise.resolve(null),
  ]);
  const byAd = new Map(((numbers.data ?? []) as MineNumbers[]).map((n) => [n.listing_id, n]));
  const secretBy = new Map(((secrets.data ?? []) as MinePrivate[]).map((p) => [p.listing_id, p]));
  const boards = (onBoards.data ?? []) as { listing_id: string; group_id: string }[];
  const myBoards = groups ? groups.rows.filter((g) => g.my_status === "active").map(({ id, name }) => ({ id, name })) : null;
  const perAd = new Map<string, number>();
  for (const q of leads.rows) perAd.set(q.listing_id, (perAd.get(q.listing_id) ?? 0) + 1);
  const newLeads = leads.rows.filter((q) => (q.lead_status ?? "new") === "new").length;

  return (
    <div className="mx-auto grid max-w-[900px] gap-1">
      <PageHeader title="My ads" sub="Your ads, the questions and offers they bring, and where each buyer stands." action={<span className="hidden md:block"><ButtonLink href="/market/new" variant="primary" icon="plus">Post an ad</ButtonLink></span>} />
      <MarketNav current="mine" />
      {sp.saved === "draft" && <div className="mb-3"><Notice tone="gold">Draft saved. Publish it when you&rsquo;re ready.</Notice></div>}
      {sp.saved === "photos" && <div className="mb-3"><Notice tone="gold">Your ad is saved as a draft. One of its photos is already in another member&rsquo;s ad, so HorseGPT staff will look at both and let you know. To go live now, use different photos.</Notice></div>}
      {sp.featured && <div className="mb-3"><Notice>Thanks. Your ad is featured as soon as the payment goes through.</Notice></div>}
      <div className="mb-3 empty:hidden"><MineStillForSale ad={ads.rows.find((a) => a.id === sp.ask)} asked={Boolean(sp.ask)} done={sp.done} /></div>
      {numbers.error && <p role="alert" className="mb-3">Some numbers didn&rsquo;t load. Refresh to try again.</p>}
      <MySales />
      <nav aria-label="My ads sections" className="mb-4 flex gap-2">
        {([["ads", `Ads (${ads.rows.length})`], ["leads", `Questions and leads${newLeads ? ` (${newLeads} new)` : ""}`]] as const).map(([k, l]) => (
          <Link key={k} href={k === "ads" ? "/market/mine" : "/market/mine?tab=leads"} aria-current={tab === k ? "page" : undefined}
            className={cx("inline-flex min-h-11 items-center rounded-full border-[1.5px] px-4 text-[15px] font-semibold no-underline",
              tab === k ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink")}>{l}</Link>
        ))}
      </nav>

      {tab === "ads" ? (
        ads.state === "error" ? <Failed what="your ads" href="/market/mine" />
          : ads.state === "missing" ? <NotOn what="The marketplace" />
          : !ads.rows.length ? <EmptyState icon="farm" title="You haven't posted an ad yet" body="Sell or lease a horse, rehome one, or list tack, a trailer or property. It takes about two minutes." action={{ label: "Post an ad", href: "/market/new" }} />
          : (
            <ul className="grid gap-3" aria-label="Your ads">
              {ads.rows.map((a) => (
                <li key={a.id} className="grid gap-3 rounded-[16px] border border-line bg-card p-3 md:grid-cols-[140px_1fr] md:p-4">
                  <PhotoBox url={a.photo_url} alt="" className="aspect-[4/3] rounded-[12px]" sizes="140px" />
                  <div className="grid min-w-0 gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={TONE[a.status] ?? "neutral"}>{STATUS_LABEL[a.status] ?? a.status}</Badge>
                      {isFeatured(a.featured_until) && <Badge tone="gold">Featured until {new Date(a.featured_until!).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone })}</Badge>}
                    </div>
                    <h2 className="text-[18px] long-text"><Link href={`/market/${a.id}`} className="text-ink">{a.title}</Link></h2>
                    <p className="text-[15px] text-muted num">{priceLabel(a.price_cents, a.price_mode, a.kind)} · {a.views.toLocaleString()} views · {perAd.get(a.id) ?? 0} messages · posted {sinceWords(a.created_at)}</p>
                    <div className="flex flex-wrap gap-2">
                      <ButtonLink href={`/market/${a.id}/edit`} size="sm" icon="pencil">Edit</ButtonLink>
                      {(perAd.get(a.id) ?? 0) > 0 && <ButtonLink href="/market/mine?tab=leads" size="sm" variant="ghost">See questions</ButtonLink>}
                    </div>
                    <StatusButtons id={a.id} options={nextStatuses(a.status)} taken={Boolean(byAd.get(a.id)?.taken)} />
                    {a.status === "active" && !isFeatured(a.featured_until) && <div><FeatureForm id={a.id} title={a.title} /></div>}
                    <MineAdTools ad={a} numbers={byAd.get(a.id)} secret={secretBy.get(a.id)} groups={myBoards} onGroups={new Set(boards.filter((b) => b.listing_id === a.id).map((b) => b.group_id))} />
                  </div>
                </li>
              ))}
            </ul>
          )
      ) : (
        leads.state === "error" ? <Failed what="your questions and leads" href="/market/mine?tab=leads" />
          : leads.state === "missing" ? <NotOn what="Questions and leads" />
          : !leads.rows.length ? <EmptyState icon="envelope" title="No questions yet" body="When a buyer asks a question, requests a trial ride or makes an offer, it shows here and in your Messages." action={{ label: "See your ads", href: "/market/mine" }} />
          : (
            <ul className="grid gap-3" aria-label="Questions and leads">
              {leads.rows.map((q) => (
                <li key={q.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={q.kind === "offer" ? "gold" : "teal"}>{INQUIRY_LABEL[q.kind] ?? "Question"}</Badge>
                    {(q.lead_status ?? "new") === "new" && <Badge tone="warn">New</Badge>}
                    <span className="text-[15px] text-muted">{sinceLabel(q.created_at)}</span>
                  </div>
                  <p className="font-semibold long-text">{q.buyer_label} about <Link href={`/market/${q.listing_id}`} className="underline">{q.listing_title}</Link></p>
                  {q.offer_cents != null && <p className="text-[18px] font-bold num">Offer: {usd(q.offer_cents)}</p>}
                  <p className="max-w-prose whitespace-pre-line text-[15.5px] long-text">{q.body}</p>
                  <div className="flex flex-wrap gap-2">
                    {q.dm_thread_id && <ButtonLink href={`/messages/${q.dm_thread_id}`} size="sm" variant="primary" icon="envelope">Reply in Messages</ButtonLink>}
                  </div>
                  {q.lead_id ? <LeadStatusForm leadId={q.lead_id} status={(q.lead_status ?? "new") as LeadStatus} label={q.buyer_label} />
                    : <p className="text-[14.5px] text-muted">Status: {LEAD_STATUSES.find(([k]) => k === q.lead_status)?.[1] ?? "New"}</p>}
                </li>
              ))}
            </ul>
          )
      )}
      <p className="mt-4 flex items-center gap-2 text-[14.5px] text-muted"><Icon name="lock" size={16} />Buyers see your farm or business page name, or your member number. Never your email or phone unless you share it.</p>
    </div>
  );
}
