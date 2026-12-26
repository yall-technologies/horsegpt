import { ButtonLink } from "@core/ui/button";
import { bizSwitches } from "../data/switches";
import { votedFor } from "../data/people";
import { saveToMyPros } from "../actions/save-to-my-pros";
import { vote } from "../actions/vote";
import type { BizPage } from "../domain/types";
import { BizForm } from "./biz-form";
import { SharePage } from "./share-page";

/** What a visitor can do with a business: ask, book, message, save, share and vote. The business gets its own tools instead. */
export async function BizActions({ page, slug, listing, canVote }: { page: BizPage | null; slug: string | null; listing?: string; canVote?: boolean }) {
  if (page?.runs) {
    return (
      <div className="flex flex-wrap gap-2">
        <ButtonLink href={`/directory/pro/${page.id}`} variant="primary" icon="gauge">Run my business</ButtonLink>
        <ButtonLink href={`/directory/pro/${page.id}/page`} icon="pencil">Change what this says</ButtonLink>
        {slug && <SharePage path={`/profiles/${slug}`} />}
      </div>
    );
  }
  const on = await bizSwitches();
  const voted = page && on.faves && canVote ? await votedFor(page.id) : false;
  const where = { page: page?.id, listing };
  return (
    <div className="flex flex-wrap items-start gap-2">
      {on.quotes && page?.takes_quotes && <ButtonLink href={`/directory/ask?page=${page.id}`} variant="primary" icon="doc">Ask for a quote</ButtonLink>}
      {page?.offers[0] && <ButtonLink href={page.offers.length === 1 ? `/book/${page.offers[0].id}` : "#services"} variant={page.takes_quotes && on.quotes ? "secondary" : "primary"} icon="calendar">Book a time</ButtonLink>}
      {page?.claimed && slug && <ButtonLink href={`/messages/new?profile=${encodeURIComponent(slug)}`} icon="envelope">Message</ButtonLink>}
      {page?.saved ? <ButtonLink href="/directory/saved" variant="ghost" icon="check">In my pros</ButtonLink> : <BizForm action={saveToMyPros} submit="Save to my pros" hidden={where} variant="secondary" icon="plus" after="done" />}
      {page && on.faves && canVote && <BizForm key={String(voted)} action={vote} submit={voted ? "Take my vote back" : "Vote Barn Fave"} hidden={{ page: page.id }} variant="ghost" icon="trophy" after="done" />}
      {slug && <SharePage path={`/profiles/${slug}`} />}
    </div>
  );
}
