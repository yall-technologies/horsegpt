import "server-only";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@core/data/db";
import { ButtonLink, ConfirmButton, EmptyState, PageHeader } from "@core/ui";
import { MarketNav, Notice } from "@/components/market/bits";
import { usd } from "@/lib/market/core";
import { answerAsParent } from "../actions/parent-answer";
import { readRows } from "../data/call";
import { AdActForm } from "./ad-act-form";
import { ChildActivity } from "./child-activity";
import { Box, linkClass, Section } from "./section";
import { VisitCard, type Visit } from "./visit-card";

type Waiting = { what: "ad" | "offer" | "accept" | "order" | "paper"; id: string; listing_id: string | null; title: string; cents: number | null; child: string; who: string | null; note: string | null; seen: string | null };
type Child = { user_id: string; display_name: string };

const WANTS = { ad: "Wants to post an ad", offer: "Wants to make an offer", accept: "Wants to accept an offer", order: "Wants to order from a shop", paper: "Has a paper for you to read and sign" } as const;
const PRICE = { ad: "Asking price", offer: "Offer", accept: "Offer", order: "Order total", paper: "Price" } as const;

/** What a linked child is waiting on a parent to say yes or no to. */
export async function ParentPage({ searchParams }: { searchParams: Promise<{ done?: string; child?: string }> }) {
  const { done, child } = await searchParams;
  const { userId } = await db();
  if (!userId) redirect("/sign-in?next=/market/parent");
  const [{ rows, failed }, visits, kids] = await Promise.all([
    readRows<Waiting>("market_parent_waiting"), readRows<Visit>("market_visits_list", { p_kids: true }), readRows<Child>("guardian_my_teens"),
  ]);
  const picked = kids.rows.find((k) => k.user_id === child);

  return (
    <div className="mx-auto grid max-w-[760px] gap-4">
      <div className="grid gap-1">
        <PageHeader title="Waiting for your yes" sub="Your child's ads, offers, shop orders and papers wait here until you answer." />
        <MarketNav current="browse" />
      </div>
      {done === "yes" && <Notice>You said yes.</Notice>}
      {done === "no" && <Notice tone="gold">You said no.</Notice>}
      {failed && <p role="alert">This didn&rsquo;t load. Refresh to try again.</p>}
      {!failed && !rows.length && <EmptyState icon="check" title="Nothing is waiting for you" body="When a child linked to your account wants to post, offer or order, it shows here." />}
      <ul className="grid gap-3" aria-label="Waiting for your answer">
        {rows.map((w) => (
          <li key={w.id} aria-label={w.title}>
            <Box>
              <p className="text-[18px] font-semibold long-text" data-no-translate>{w.child}</p>
              <p className="font-semibold">{WANTS[w.what]}</p>
              <p className="long-text" data-no-translate>{w.title}</p>
              {w.cents !== null && <p><span className="text-muted">{PRICE[w.what]}</span> <span className="font-bold num">{usd(Number(w.cents))}</span></p>}
              {w.who && <p><span className="text-muted">Buyer</span> <span data-no-translate>{w.who}</span></p>}
              {w.what === "accept" && w.note && <p><span className="text-muted">Buyer said</span> <span className="whitespace-pre-line long-text" data-no-translate>{w.note}</span></p>}
              {w.what === "accept" && <p>If you say yes, a deal opens at this price. Until then nothing is agreed.</p>}
              {w.listing_id && <Link href={`/market/${w.listing_id}`} className={`${linkClass} inline-flex min-h-11 items-center`}>See the ad</Link>}
              {w.what === "paper" ? <div><ButtonLink href={`/deal-papers/${w.id}`} variant="primary">Read and sign</ButtonLink></div> : <AdActForm action={answerAsParent} className="grid gap-2">
                <input type="hidden" name="what" value={w.what} />
                <input type="hidden" name="item" value={w.id} />
                {w.seen && <input type="hidden" name="seen" value={w.seen} />}
                {/* A changed ad starts the two taps over. */}
                <ConfirmButton key={w.seen ?? "yes"} className="btn btn-primary" name="answer" value="yes" label="Say yes" confirmLabel="Confirm yes" />
                <ConfirmButton className="btn btn-secondary" name="answer" value="no" label="Say no" confirmLabel="Confirm no" />
              </AdActForm>}
            </Box>
          </li>
        ))}
      </ul>
      {(visits.failed || visits.rows.length > 0) && (
        <Section id="visits" title="Your child's visits and trials" sub="You read and write the notes. You can answer for your child or call a visit off.">
          {visits.failed && <p role="alert">The visits didn&rsquo;t load. Refresh to try again.</p>}
          <ul className="grid gap-3" aria-label="Your child's visits and trials">{visits.rows.map((v) => <VisitCard key={v.id} visit={v} words />)}</ul>
        </Section>
      )}
      {kids.rows.length > 0 && (
        <Section id="activity" title="What your child does here" sub="Their ads, offers, deals, questions and visits. Open a deal to read and write its messages.">
          <p className="flex flex-wrap gap-x-4">{kids.rows.map((k) => <Link key={k.user_id} href={`/market/parent?child=${k.user_id}#activity`} aria-current={k === picked ? "true" : undefined} className={`${linkClass} inline-flex min-h-11 items-center`} data-no-translate>{k.display_name}</Link>)}</p>
          {picked && <ChildActivity child={picked.user_id} />}
        </Section>
      )}
    </div>
  );
}
