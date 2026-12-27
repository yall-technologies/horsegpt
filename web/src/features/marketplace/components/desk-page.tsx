import "server-only";
import Link from "next/link";
import { ButtonLink, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { usd } from "@/lib/market/money";
import type { CaseNote, Deal } from "../domain/deal-state";
import { readRows } from "../data/call";
import { readHeldAds } from "../data/held-ads";
import { readDeals } from "../services/deal-read";
import { dealWhen } from "../services/deal-when";
import { CaseTalk } from "./case-talk";
import { NoteForm } from "./deal-forms";
import { CardDecision, CloseForm } from "./desk-forms";
import { Box, Section, linkClass } from "./section";

/** Staff only: open problems on deals, and the ads that wait on the staff reports page. */
export async function DeskPage() {
  const me = await getMe();
  if (!me?.isAdmin) return <EmptyState icon="lock" title="This page isn't for you" body="Only HorseGPT staff can open the staff desk." action={{ label: "Go to the Marketplace", href: "/market" }} />;
  const [cases, held, when] = await Promise.all([readDeals(null, true), readHeldAds(), dealWhen()]);
  return (
    <div className="mx-auto grid max-w-[760px] gap-6">
      <PageHeader title="Marketplace staff desk" sub="Problems waiting on a decision, and ads hidden until staff look." />
      <Section id="cases" title="Open problems">
        {cases.failed ? <ErrorState title="The problems didn't load" body="Refresh to try again." />
          : !cases.rows.length ? <p>No open problems.</p>
          : cases.rows.map((d) => <Case key={d.id} deal={d} when={when} />)}
      </Section>
      <Section id="reports" title="Reported ads">
        {held.failed ? <ErrorState title="The reported ads didn't load" body="Refresh to try again." />
          : !held.rows.length ? <p>No ad is hidden because of reports.</p>
          : (
            <>
              <p>Enough members reported these, so nobody else sees them until you decide.</p>
              <ul className="grid gap-1">
                {held.rows.map((a) => <li key={a.id}><Link href={`/market/${a.id}`} className={`${linkClass} inline-flex min-h-11 items-center long-text`}>{a.title}</Link></li>)}
              </ul>
            </>
          )}
        <div><ButtonLink href="/admin/reports" icon="flag">Open the reports page</ButtonLink></div>
      </Section>
    </div>
  );
}

// One problem: what was reported, the talk, and the decision that fits how it was paid.
async function Case({ deal, when }: { deal: Deal; when: (iso: string) => string }) {
  const notes = await readRows<CaseNote>("market_case_list", { p_order: deal.id });
  const party = deal.side !== "staff";
  return (
    <Box>
      <h3 className="text-[17px] long-text"><Link href={`/market/deals/${deal.id}`} className={linkClass}>{deal.title}</Link></h3>
      <p><span className="num font-semibold">{usd(deal.amount_cents)}</span> <span>{deal.other_name}</span></p>
      <p>{deal.status === "paid" || deal.status === "settled" ? "Paid by card" : "Paid outside HorseGPT"}</p>
      {deal.problem_reason && <p className="whitespace-pre-line long-text">{deal.problem_reason}</p>}
      {notes.failed ? <p role="alert">The talk didn&rsquo;t load. Refresh to try again.</p> : <CaseTalk notes={notes.rows} when={when} />}
      {party ? <p className="font-semibold">This is your own sale, so another admin decides it.</p>
        : deal.refund_due_at ? <p className="font-semibold">Refund decided. The money still has to be sent back from the card account.</p>
        : (
          <>
            {deal.problem_at && <NoteForm order={deal.id} />}
            {deal.status === "open" ? <CloseForm order={deal.id} /> : <CardDecision order={deal.id} held={deal.status === "paid"} />}
          </>
        )}
    </Box>
  );
}
