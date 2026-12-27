import "server-only";
import Link from "next/link";
import { Badge, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { usd } from "@/lib/market/money";
import type { CaseNote, Deal } from "../domain/deal-state";
import { readRows } from "../data/call";
import { REPORT_REASONS } from "../domain/report-reasons";
import { readDeals } from "../services/deal-read";
import { dealWhen } from "../services/deal-when";
import { CaseTalk } from "./case-talk";
import { NoteForm } from "./deal-forms";
import { CardDecision, CloseForm, ReportDecision } from "./desk-forms";
import { Box, Section, linkClass } from "./section";

type Report = { listing_id: string; title: string; seller: string; hidden: boolean; reports: number; reasons: string[]; notes: string[]; first_at: string };
const WHY = new Map<string, string>(REPORT_REASONS);

/** Staff only: open problems on deals, and reported ads. */
export async function DeskPage() {
  const me = await getMe();
  if (!me?.isAdmin) return <EmptyState icon="lock" title="This page isn't for you" body="Only HorseGPT staff can open the staff desk." action={{ label: "Go to the Marketplace", href: "/market" }} />;
  const [cases, reports, when] = await Promise.all([readDeals(null, true), readRows<Report>("listing_reports_open"), dealWhen()]);
  return (
    <div className="mx-auto grid max-w-[760px] gap-6">
      <PageHeader title="Marketplace staff desk" sub="Problems waiting on a decision, and ads members reported." />
      <Section id="cases" title="Open problems">
        {cases.failed ? <ErrorState title="The problems didn't load" body="Refresh to try again." />
          : !cases.rows.length ? <p>No open problems.</p>
          : cases.rows.map((d) => <Case key={d.id} deal={d} when={when} />)}
      </Section>
      <Section id="reports" title="Reported ads">
        {reports.failed ? <ErrorState title="The reports didn't load" body="Refresh to try again." />
          : !reports.rows.length ? <p>No reported ads.</p>
          : reports.rows.map((r) => (
            <Box key={r.listing_id}>
              <h3 className="text-[17px] long-text"><Link href={`/market/${r.listing_id}`} className={linkClass}>{r.title}</Link></h3>
              <p><span>Seller:</span> <span>{r.seller}</span></p>
              <p><span>Reports:</span> <span className="num">{r.reports}</span></p>
              {r.hidden && <p><Badge tone="warn">Hidden for now</Badge></p>}
              <ul className="list-disc pl-5">{r.reasons.map((k) => <li key={k}>{WHY.get(k) ?? "Something else"}</li>)}</ul>
              {r.notes.map((n, i) => <p key={i} className="whitespace-pre-line long-text">{n}</p>)}
              <ReportDecision listing={r.listing_id} />
            </Box>
          ))}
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
