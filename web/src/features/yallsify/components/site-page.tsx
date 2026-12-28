import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SITE } from "@core/config/search-host";
import { myDeskPages } from "@core/desk/pages";
import { getMe } from "@core/supabase/server";
import { publicSite } from "../data/public-site";
import { hasStallion } from "../data/stallion";
import { countVisit } from "../services/count-visit";
import { AskPart } from "./public/ask-part";
import { BlocksPart } from "./public/blocks-part";
import { ContactPart } from "./public/contact-part";
import { EventsPart } from "./public/events-part";
import { HorsesPart } from "./public/horses-part";
import { NewsPart } from "./public/news-part";
import { AnswersPart } from "./public/answers-part";
import { OffersPart } from "./public/offers-part";
import { PlacePart } from "./public/place-part";
import { SalesPart } from "./public/sales-part";
import { SiteTop } from "./public/site-top";

const DESCRIPTION_MAX = 160;
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string; ask?: string }> };

export async function siteMetadata({ params }: Props): Promise<Metadata> {
  const site = await publicSite((await params).slug);
  if (!site) return { title: "Website not found" };
  return { title: site.title, description: (site.tagline || site.blocks[0]?.body || `${site.title} on HorseGPT`).slice(0, DESCRIPTION_MAX) };
}

/** A ranch's public website. Anybody may open it, with or without an account. */
export async function SitePage({ params, searchParams }: Props) {
  const [{ slug }, { from, ask }] = await Promise.all([params, searchParams]);
  const [site, me] = await Promise.all([publicSite(slug), getMe()]);
  if (!site) notFound();
  if (!ask && !(me && (await myDeskPages()).some((p) => p.slug === site.page_slug))) await countVisit(site.slug, from);
  const member = Boolean(me), stallion = member && (await hasStallion(site.id));
  return (
    <main id="main" className="mx-auto grid max-w-[760px] grid-cols-[minmax(0,1fr)] gap-8 p-4">
      <SiteTop site={site} />
      <BlocksPart blocks={site.blocks} />
      <HorsesPart horses={site.horses} />
      <SalesPart sales={site.sales} member={member} />
      <OffersPart offers={site.offers} />
      <EventsPart events={site.events} member={member} />
      <NewsPart news={site.news} />
      <AnswersPart answers={site.answers} />
      <PlacePart hours={site.hours} address={site.address} />
      {site.contact_form && <ContactPart slug={site.slug} />}
      {stallion && <AskPart site={site.id} slug={site.slug} ask={ask} />}
      <footer className="border-t border-line pt-4 text-center text-muted"><a href={SITE} className="inline-flex min-h-12 items-center">Made with HorseGPT</a></footer>
    </main>
  );
}
