import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CardForm, CardList } from "@features/my-horses";
import { cardRules, loadCards, loadTag } from "@features/my-horses/server";
import { BackLink } from "@/components/entities/bits";
import { todayIn } from "@/lib/care-dates";
import { getHorse, getHorseAccess } from "@/lib/data/horses";
import { listContacts } from "@features/tools/server";
import { getTz } from "@core/config/tz";
import { siteUrl } from "@core/email/send";
import { EmptyState, PageHeader } from "@core/ui";

export const metadata: Metadata = { title: "Horse cards" };

export default async function CardsPage({ params }: { params: Promise<{ id: string }> }) {
  const ref = decodeURIComponent((await params).id);
  const [access, { horse }] = await Promise.all([getHorseAccess(ref), getHorse(ref)]);
  const id = access.animalId;
  if (!id || !horse) notFound();
  const today = todayIn(await getTz());
  const [{ canManage }, cards, contacts, rules, site] = await Promise.all([loadTag(id), loadCards(id, today), listContacts(), cardRules(), siteUrl()]);
  const name = horse.callName || horse.name;
  return (
    <div className="mx-auto grid w-full max-w-[720px] gap-8">
      <div className="grid gap-5"><BackLink href={`/horses/${encodeURIComponent(ref)}`}>Back to the horse</BackLink>
        <PageHeader title="Share a card" sub={`One page about ${name} for a hauler, a buyer or a friend. They don't need an account, and it closes by itself.`} /></div>
      {!canManage ? <EmptyState icon="lock" title="Only owners share cards" body="Ask an owner of this horse to make one." />
        : !rules.on ? <EmptyState icon="lock" title="Cards are switched off" body="No card opens right now." />
        : <>
            {(cards.state === "error" || contacts.failed) && <p role="alert" className="error-box">Part of this page didn&rsquo;t load. Reload it before you make a card.</p>}
            <section aria-labelledby="open-cards" className="grid gap-3"><h2 id="open-cards">Open cards</h2><CardList cards={cards.rows} site={site} /></section>
            <section aria-labelledby="new-card" className="grid gap-3"><h2 id="new-card">Make a card</h2>
              <CardForm key={cards.rows[0]?.id ?? "none"} animalId={id} today={today} daysFirst={rules.daysFirst} daysMax={rules.daysMax} contacts={contacts.rows.map((c) => ({ id: c.id, label: `${c.name}${c.relation ? ` (${c.relation})` : ""}, ${c.phone}` }))} /></section>
          </>}
    </div>
  );
}
