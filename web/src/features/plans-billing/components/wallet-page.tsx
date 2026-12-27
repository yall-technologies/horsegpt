import "server-only";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { getTz } from "@core/config/tz";
import { gate2Stage, payoutReleaseAllowed } from "../domain/lane4-gate2";
import { cashHistory } from "../services/cash-history";
import { openCash } from "../services/open-cash";
import { waitingCash } from "../services/waiting-cash";
import { loadPayout } from "../services/load-payout";
import { CashSummary } from "./cash-summary";
import { CashEarningsCard } from "./cash-earnings-card";
import { CashWaitingList } from "./cash-waiting-list";
import { CashHistoryList } from "./cash-history-list";
import { CashClosed } from "./cash-closed";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function WalletPage({ searchParams }: { searchParams: Promise<{ before?: string; line?: string }> }) {
  const { before, line } = await searchParams;
  const paged = Boolean(before && line && UUID.test(line) && !Number.isNaN(Date.parse(before)));
  const { cash, off } = await openCash();
  if (!cash) return <CashClosed off={off} />;
  const [waiting, history, payout, tz] = await Promise.all([waitingCash(), cashHistory(paged ? before! : null, paged ? line! : null), loadPayout(), getTz()]);
  const row = payout?.row ?? null;
  const nowMs = payout?.nowMs ?? 0;
  const stage = row ? gate2Stage(row, nowMs) : "pending";
  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader title="Yalls Cash" sub="Ask for money, split a bill, and see what you've earned." />
      <CashSummary cash={cash} tz={tz} />
      <section aria-labelledby="waiting" className="grid gap-3">
        <h2 id="waiting">Waiting</h2>
        {waiting.state !== "ok" ? <ErrorState title="Requests didn't load" body="Reload the page to try again." />
          : waiting.rows.length === 0 ? <EmptyState icon="clock" title="Nobody is waiting on anybody" body="Money you ask for, and money people ask you for, shows here until it's settled." />
          : <CashWaitingList rows={waiting.rows} tz={tz} canPay={cash.money_on && cash.set_up && cash.old_enough} now={nowMs} />}
      </section>
      <section aria-labelledby="earned" className="grid gap-3">
        <h2 id="earned">What you&rsquo;ve earned</h2>
        <CashEarningsCard cash={cash} row={row} stage={stage} payoutId={row && payoutReleaseAllowed(row, nowMs) ? payout!.payoutId : null} />
      </section>
      <section aria-labelledby="history" className="grid gap-3">
        <h2 id="history">History</h2>
        {history.state !== "ok" ? <ErrorState title="History didn't load" body="Reload the page to try again." />
          : history.rows.length === 0 ? <EmptyState icon="wallet" title="No history yet" body="Payments, answered requests and earnings will be listed here." />
          : <CashHistoryList rows={history.rows} next={history.next} paged={paged} tz={tz} />}
      </section>
    </div>
  );
}
