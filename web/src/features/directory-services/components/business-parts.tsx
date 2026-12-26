import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { bizPage } from "../data/pages";
import { bizSwitches } from "../data/switches";
import { bizTerms } from "../data/terms";
import { ContactRow, FactsPart } from "./biz-facts-part";
import { BizActions } from "./biz-actions";
import { BizBadges, factsOf } from "./biz-badges";
import { DealsPart, PhotosPart, ServicesPart, TravelPart } from "./biz-offer-parts";
import { CountView } from "./count-view";
import { FixForm } from "./fix-form";
import { ReviewsPart } from "./reviews-part";

const wholeNumber = (v: string | undefined) => (v && /^\d{1,4}$/.test(v) ? Number(v) : 0);

/**
 * Everything the directory knows about one business: how to hire it, prices, photos, papers and reviews. The same part sits on a
 * member's page and on a public listing, so nothing is built twice. A listing nobody has touched yet has no page id.
 */
export async function BusinessParts({ pageId, listing, slug, name, kind, state, skip, contacts = true }: { pageId: string | null; listing?: string; slug: string | null; name: string; kind?: string | null; state?: string | null; skip?: string; contacts?: boolean }) {
  const [p, on, terms] = await Promise.all([pageId ? bizPage(pageId) : null, bizSwitches(), bizTerms()]);
  if (pageId && !p) return null;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {p && !p.runs && <CountView page={p.id} />}
      {p?.closed && <p role="status" className="notice">This business is closed for good.</p>}
      {p && <BizBadges f={factsOf(p)} />}
      {p?.runs && (p.edits?.length ?? 0) > 0 && <p className="notice">{p.edits?.length} suggested {p.edits?.length === 1 ? "fix is" : "fixes are"} waiting for you. <ButtonLink href={`/directory/pro/${p.id}/page#fixes`} size="sm">Look at them</ButtonLink></p>}
      <BizActions page={p} slug={slug} listing={listing} canVote={Boolean(kind && state)} />
      {!p?.claimed && on.quotes && <div className="grid gap-2"><Badge tone="neutral" className="justify-self-start">Nobody runs this page on HorseGPT yet</Badge><p className="text-[15px] text-muted">You can call them, or send one request to pros near you who do answer here.</p><ButtonLink href={`/directory/ask?${new URLSearchParams({ fits: kind ?? "", state: state ?? "" })}`} size="sm" className="justify-self-start">Ask pros near me</ButtonLink></div>}
      {p && <>{contacts && <ContactRow p={p} />}<DealsPart p={p} /><ServicesPart p={p} terms={terms} /><TravelPart p={p} quotes={on.quotes} /><PhotosPart p={p} /><FactsPart p={p} terms={terms} /></>}
      {on.reviews && <ReviewsPart p={p} listing={listing} terms={terms} name={name} slug={slug} skip={wholeNumber(skip)} />}
      {!p?.runs && <FixForm page={p?.id} listing={listing} />}
    </div>
  );
}
