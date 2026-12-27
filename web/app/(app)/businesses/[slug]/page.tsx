import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getBusiness } from "@/lib/directory";
import {
  CLAIM_MESSAGES, DIRECTORY_KIND_LABEL, typeLabel, directionsHref, ratingText, shortDate, smsHref, HORSE_TIE_ROLES, LINK_KIND_LABEL, LINK_ROLES, LINK_ROLE_COUNT, LINK_ROLE_LABEL, mailHref, NON_EQUINE_LABEL, safeWebsite, telHref, websiteLabel,
  TYPE_TO_PRO_KIND, type ListingLinks,
  type LinkRole, type Listing, PRECISION_TEXT, placeFromAddress,
} from "@/lib/directory-core";
import { BusinessMap } from "@/components/businesses/business-map";
import { TrackOnView } from "@features/admin-support";
import { trackAttrs } from "@features/admin-support";
import { claimBusiness, linkMe, tieHorse, unlinkMe } from "@/lib/data/business-directory";
import { getProfileBySlug } from "@/lib/data/page-people";
import { getMe, supabaseServer } from "@core/supabase/server";
import { US_STATES } from "@core/config/states";
import { Badge, Button, ButtonLink, Card, EntityShell, Icon } from "@core/ui";
import { HorseOptions } from "@/components/horses/horse-options";

import { BusinessParts, bizPage, withOwnFacts } from "@features/directory-services/server";

export const metadata: Metadata = { title: "Business" };

const stateName = (c: string | null) => US_STATES.find(([k]) => k === c)?.[1] ?? c;
type Summary = { role: LinkRole; confirmed: number; mine_status: string | null; mine_id: string | null };

export default async function BusinessPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ msg?: string; reviews?: string }> }) {
  const { slug } = await params;
  const { msg, reviews } = await searchParams;
  let listed: Listing | null = null;
  let failed = false;
  try {
    listed = await getBusiness(slug);
  } catch {
    failed = true;
  }
  if (failed) {
    return <p role="alert" className="error-box mx-auto max-w-[760px]">This business didn&rsquo;t load. Check your signal and reload the page.</p>;
  }
  if (!listed) {
    const { profile } = await getProfileBySlug(slug); // a page made in HorseGPT lives under /profiles, the listings we hold live here
    if (profile) redirect(`/profiles/${slug}`);
    notFound();
  }

  const me = await getMe();
  const sb = await supabaseServer();
  const { data: pages } = await sb.rpc("directory_pages_for", { p_refs: [listed.listing_id] });
  const hg = ((pages ?? []) as { slug: string; claim_status: string }[])[0] ?? null;
  const claimed = hg?.claim_status === "claimed" || hg?.claim_status === "verified";
  const pending = hg?.claim_status === "pending";
  let summary: Summary[] = [];
  let own: Awaited<ReturnType<typeof bizPage>> = null;
  let pageId: string | null = null;
  if (hg) {
    const { data: pg } = await sb.from("profiles").select("id").eq("slug", hg.slug).maybeSingle();
    if (pg) {
      pageId = pg.id as string;
      own = await bizPage(pageId);
      const { data } = await sb.rpc("business_link_summary", { p_page: pg.id });
      summary = ((data ?? []) as Summary[]).map((s) => ({ ...s, confirmed: Number(s.confirmed) }));
    }
  }
  const b = withOwnFacts(listed, own);
  const { data: horses } = me
    ? await sb.from("animals").select("id,name").eq("owner_id", me.userId).is("hidden_at", null).order("name").limit(200)
    : { data: [] };
  const myHorses = (horses ?? []) as { id: string; name: string }[];
  const siteRaw = safeWebsite(b.website);
  const site = b.website_dead ? null : siteRaw; // domain gone (DNS check Dec 16): no link
  const phones = (b.phones ?? []).slice(0, 5);
  const emails = (b.emails ?? []).slice(0, 5);
  const links = (Object.keys(LINK_KIND_LABEL) as (keyof ListingLinks)[])
    .flatMap((k) => (b.links?.[k] ?? []).slice(0, 3).map((u) => ({ k, u: safeWebsite(u) })))
    .filter((l): l is { k: keyof ListingLinks; u: string } => Boolean(l.u));
  const fromAddr = b.city ? null : placeFromAddress(b.address);
  const place = [b.city || fromAddr?.city, stateName(b.state || fromAddr?.state || null)].filter(Boolean).join(", ");
  const call = phones.map(telHref).find(Boolean) ?? null;
  const text = phones.map(smsHref).find(Boolean) ?? null;
  const email = emails.map(mailHref).find(Boolean) ?? null;
  const directions = directionsHref(b);
  const rating = ratingText(b);
  const asOf = shortDate(b.google_as_of);
  const services = (b.services ?? []).filter(Boolean);
  const people = (b.people ?? []).filter((p) => p && p.name).slice(0, 12);
  const actionCls = "inline-flex min-h-[48px] flex-1 items-center justify-center rounded-[12px] border-[1.5px] border-line bg-card px-4 font-semibold text-ink no-underline hover:bg-soft hover:text-ink";
  const flash = msg ? CLAIM_MESSAGES[msg] : undefined;
  const confirmed = summary.filter((s) => s.confirmed > 0);
  const mine = summary.filter((s) => s.mine_status);

  return (
    <article className="mx-auto grid max-w-[760px] gap-6">
      <Link href="/businesses" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" />Business directory</Link>
      <header className="grid gap-2">
        <p className="flex flex-wrap gap-2">
          <Badge>{typeLabel(b.main_type) ?? b.type_label ?? DIRECTORY_KIND_LABEL[b.page_kind]}</Badge>
          {b.listing_group === "non_equine" && <Badge tone="neutral">{NON_EQUINE_LABEL}</Badge>}
          {claimed ? <Badge tone="ok"><Icon name="check" size={14} />Claimed by the business</Badge>
            : pending ? <Badge tone="warn">Claim being checked</Badge>
            : <Badge tone="neutral">Not claimed yet</Badge>}
        </p>
        <h1 className="long-text">{b.name}</h1>
        {place && <p className="flex items-center gap-1.5 text-muted"><Icon name="pin" size={18} />{place}</p>}
        {rating && <p className="text-[16px]"><span className="font-semibold">{rating}</span><span className="block text-[14.5px] text-muted">{asOf ? `Google rating as of ${asOf}` : "Google rating"}</span></p>}
        {b.closed && <p role="status" className="notice">Permanently closed (per Google)</p>}
      </header>

      <nav aria-label="Contact this business" className="flex flex-wrap gap-2">
        {call && <a href={call} className={actionCls} {...trackAttrs("directory_contact_tap", { listing_id: b.listing_id, action: "call" })}>Call</a>}
        {text && <a href={text} className={actionCls} {...trackAttrs("directory_contact_tap", { listing_id: b.listing_id, action: "text" })}>Text</a>}
        {email && <a href={email} className={actionCls} {...trackAttrs("directory_contact_tap", { listing_id: b.listing_id, action: "email" })}>Email</a>}
        {directions && <a href={directions} target="_blank" rel="noopener noreferrer" className={actionCls} {...trackAttrs("directory_contact_tap", { listing_id: b.listing_id, action: "directions" })}>Directions</a>}
        {site && <a href={site} target="_blank" rel="noopener noreferrer nofollow ugc" className={actionCls} {...trackAttrs("directory_contact_tap", { listing_id: b.listing_id, action: "website" })}>Website</a>}
      </nav>

      <BusinessParts pageId={pageId} listing={b.slug} slug={hg?.slug ?? null} name={b.name} kind={TYPE_TO_PRO_KIND[b.main_type ?? "unsure"]} state={b.state} skip={reviews} contacts={false} />

      <TrackOnView event="directory_listing_view" props={{ listing_id: b.listing_id, kind: b.page_kind, type: b.main_type ?? null, state: b.state ?? null }} />
      {(msg === "approved" || msg === "pending") && <TrackOnView event="directory_claim_finished" props={{ listing_id: b.listing_id, outcome: msg }} />}
      {flash && (flash.error ? <p role="alert" className="error-box">{flash.text}</p> : <p role="status" className="notice">{flash.text}</p>)}

      <Card className="grid gap-3">
        <h2>About this business</h2>
        <dl className="grid gap-2 text-[16px]">
          <div className="grid grid-cols-[8.5rem_1fr] gap-2"><dt className="text-muted">Type</dt><dd>{typeLabel(b.main_type) ?? "Not sure yet"}{(b.type_tags ?? []).length > 0 && <span className="text-muted">{" · also "}{(b.type_tags ?? []).map(typeLabel).filter(Boolean).join(", ").toLowerCase()}</span>}</dd></div>
          {b.type_label && <div className="grid grid-cols-[8.5rem_1fr] gap-2"><dt className="text-muted">Listed as</dt><dd>{b.type_label}</dd></div>}
          <div className="grid grid-cols-[8.5rem_1fr] gap-2"><dt className="text-muted">Town</dt><dd>{place || "Not listed"}</dd></div>
          <div className="grid grid-cols-[8.5rem_1fr] gap-2"><dt className="text-muted">Disciplines</dt><dd>{b.disciplines?.length ? b.disciplines.join(", ") : "Not listed yet"}</dd></div>
          {(b.breeds?.length ?? 0) > 0 && <div className="grid grid-cols-[8.5rem_1fr] gap-2"><dt className="text-muted">Breeds</dt><dd>{b.breeds!.join(", ")}</dd></div>}
          <div className="grid grid-cols-[8.5rem_1fr] gap-2"><dt className="text-muted">Website</dt>
            <dd>{site ? <a href={site} target="_blank" rel="noopener noreferrer nofollow ugc" className="underline long-text">{websiteLabel(site)}</a>
              : siteRaw ? <span className="long-text">{websiteLabel(siteRaw)} <span className="text-muted">(not reachable when checked Dec 16, 2026)</span></span>
              : "Not listed"}</dd></div>
          <div className="grid grid-cols-[8.5rem_1fr] gap-2"><dt className="text-muted">Phone</dt>
            <dd>{phones.length ? <ul className="grid gap-1">{phones.map((ph) => {
              const tel = telHref(ph);
              return <li key={ph}>{tel ? <a href={tel} className="underline">{ph}</a> : ph}</li>;
            })}</ul> : "Not listed"}</dd></div>
          <div className="grid grid-cols-[8.5rem_1fr] gap-2"><dt className="text-muted">Email</dt>
            <dd>{emails.length ? <ul className="grid gap-1">{emails.map((em) => {
              const mail = mailHref(em);
              return <li key={em} className="long-text">{mail ? <a href={mail} className="underline">{em}</a> : em}</li>;
            })}</ul> : "Not listed"}</dd></div>
          <div className="grid grid-cols-[8.5rem_1fr] gap-2"><dt className="text-muted">Address</dt><dd className="long-text">{b.address || "Not listed"}</dd></div>
          {b.hours && <div className="grid grid-cols-[8.5rem_1fr] gap-2"><dt className="text-muted">Hours</dt><dd className="long-text">{b.hours}</dd></div>}
          {links.length > 0 && <div className="grid grid-cols-[8.5rem_1fr] gap-2"><dt className="text-muted">Online</dt>
            <dd><ul className="grid gap-1">{links.map((l) => (
              <li key={l.u}><a href={l.u} target="_blank" rel="noopener noreferrer nofollow ugc" className="underline long-text">{LINK_KIND_LABEL[l.k]}: {websiteLabel(l.u)}</a></li>
            ))}</ul></dd></div>}
        </dl>
        {b.lat != null && b.lng != null && (
          <div className="grid gap-1">
            <BusinessMap single={{ lat: Number(b.lat), lng: Number(b.lng), name: b.name, exact: b.geo_precision === "street" || b.geo_precision === "admin" }} />
            {b.geo_precision && <p className="text-[14.5px] text-muted">{PRECISION_TEXT[b.geo_precision]}. <Link href={`/businesses?lat=${Number(b.lat).toFixed(2)}&lng=${Number(b.lng).toFixed(2)}&mi=25`} className="underline">More businesses near here</Link></p>}
          </div>
        )}
        {b.description && <p className="text-[16px] long-text">{b.description}</p>}
        {claimed && hg && <ButtonLink href={`/profiles/${hg.slug}`} icon="arrowRight" className="w-full sm:w-auto sm:justify-self-start">Open their HorseGPT page</ButtonLink>}
        <p className="text-[14.5px] text-muted">From public business information (business websites and public maps). Is this your business? Claim it below to fix or hide any of it. To ask for removal, use <Link href="/legal/requests" className="underline" {...trackAttrs("directory_removal_request", { listing_id: b.listing_id })}>the remove-my-info form</Link>.</p>
      </Card>

      {services.length > 0 && (
        <section aria-labelledby="services-h" className="grid gap-2">
          <h2 id="services-h">Services</h2>
          <ul className="flex flex-wrap gap-2">{services.map((s) => <li key={s}><Badge tone="neutral">{s}</Badge></li>)}</ul>
        </section>
      )}

      {people.length > 0 && (
        <section aria-labelledby="people-h" className="grid gap-2">
          <h2 id="people-h">People</h2>
          <Card><ul className="grid gap-1 text-[16px]">
            {people.map((p) => <li key={`${p.name}-${p.role}`}><span className="font-semibold">{p.name}</span>{p.role ? <span className="text-muted"> · {p.role}</span> : null}</li>)}
          </ul></Card>
        </section>
      )}

      <section aria-labelledby="link-h" id="link" className="grid gap-2">
        <h2 id="link-h">Riders and horses</h2>
        <Card className="grid gap-3">
          {confirmed.length ? (
            <ul className="grid gap-1 text-[16px]">
              {confirmed.map((s) => <li key={s.role}>{s.confirmed} {s.confirmed === 1 ? "member" : "members"} {LINK_ROLE_COUNT[s.role]}</li>)}
            </ul>
          ) : <p className="text-[16px]">No members linked yet.</p>}
          {mine.length > 0 && (
            <ul className="grid gap-2">
              {mine.map((s) => (
                <li key={s.role} className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-line px-3 py-2">
                  <span>{LINK_ROLE_LABEL[s.role]} · {s.mine_status === "active" ? "confirmed" : s.mine_status === "declined" ? "not confirmed" : "waiting for the business"}</span>
                  <form action={unlinkMe}>
                    <input type="hidden" name="slug" value={b.slug} /><input type="hidden" name="link" value={s.mine_id ?? ""} />
                    <Button type="submit" variant="ghost" size="sm">Remove</Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <form action={linkMe} {...trackAttrs("directory_rider_link", { listing_id: b.listing_id })} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <input type="hidden" name="slug" value={b.slug} />
            <div className="field">
              <label htmlFor="role">Link yourself</label>
              <select id="role" name="role" defaultValue="rides_for" className="input min-h-14 md:min-h-12">
                {LINK_ROLES.map((r) => <option key={r} value={r}>{LINK_ROLE_LABEL[r]}</option>)}
              </select>
            </div>
            <Button type="submit" variant="secondary" className="w-full sm:w-auto">Link me</Button>
          </form>
          <p className="text-[14.5px] text-muted">The business says yes before a link shows. Only counts show here, never names.</p>
        </Card>
        <Card className="grid gap-3" id="horses">
          {myHorses.length ? (
            <form action={tieHorse} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="slug" value={b.slug} />
              <div className="field">
                <label htmlFor="animal">Your horse</label>
                <select id="animal" name="animal" className="input min-h-14 md:min-h-12">
                  <HorseOptions horses={myHorses} />
                </select>
              </div>
              <div className="field">
                <label htmlFor="tie-role">How it&rsquo;s connected</label>
                <select id="tie-role" name="role" defaultValue="lives_at" className="input min-h-14 md:min-h-12">
                  {HORSE_TIE_ROLES.map(([r, label]) => <option key={r} value={r}>{label}</option>)}
                </select>
              </div>
              <Button type="submit" variant="secondary" className="w-full sm:col-span-2 sm:w-auto sm:justify-self-start">Link my horse</Button>
            </form>
          ) : (
            <p className="text-[16px]">Add a horse first, then link it here. <Link href="/horses" className="underline">Go to your horses</Link></p>
          )}
        </Card>
      </section>

      <section aria-labelledby="claim-h" id="claim" className="grid gap-2">
        <h2 id="claim-h">{claimed ? "Work here?" : "Is this your business?"}</h2>
        <Card className="grid gap-3">
          {claimed ? (
            <>
              <p className="text-[16px]">This business already has an owner on HorseGPT. Ask them to add you from their page.</p>
              {hg && <ButtonLink href={`/profiles/${hg.slug}/claim`} className="w-full sm:w-auto sm:justify-self-start">Ask to be added</ButtonLink>}
            </>
          ) : (
            <>
              <p className="text-[16px]">Claim it with your cell phone. If your phone number is one of the numbers listed for this business, it&rsquo;s yours right away. If not, HorseGPT staff check it, usually within a day.</p>
              <p className="text-[14.5px] text-muted">Your phone must be confirmed with a text code first.</p>
              <form action={claimBusiness} {...trackAttrs("directory_claim_started", { listing_id: b.listing_id })}>
                <input type="hidden" name="slug" value={b.slug} />
                <Button type="submit" variant="primary" className="w-full sm:w-auto">Claim this business</Button>
              </form>
            </>
          )}
        </Card>
      </section>
      <EntityShell entityType="organization" entityUuid={b.listing_id} title={b.name} role="Producer" claimed={claimed} />
    </article>
  );
}
