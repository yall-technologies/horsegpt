import { Badge, ButtonLink, Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { requireAdmin } from "../server/admin";
import { loadAdminCash, type AdminCash } from "../server/load-cash";
import { DataTable, NotOnYet, Section, StatTile, td, usd, when } from "./bits";
import { InviteSplit } from "./invite-split";
import { RetryPaymentButton } from "./retry-payment-button";
import { ReverseSale } from "./reverse-sale";

const WHAT = { sale: "Sale", payment: "Member payment", undo: "Undo of a sale", other: "Other" } as const;

function Money({ cash }: { cash: AdminCash }) {
  const n = (label: string, value: number | string, sub?: string) => <StatTile label={label} n={value} state="ok" sub={sub} />;
  return (
    <>
      <Card tone="cream" className="mb-6 grid justify-items-start gap-3">
        <Badge tone={cash.money_on ? "ok" : "warn"}>{cash.money_on ? "Sending is switched on" : "Sending is switched off"}</Badge>
        <p className="max-w-prose">
          No payment company is connected yet, so no money can be held or sent, even with the switch on. Asking for money and splitting bills work without one.
        </p>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/admin/settings#yalls-cash" size="sm" icon="settings">Limits and rules</ButtonLink>
          <ButtonLink href="/admin/switches" size="sm">Switches</ButtonLink>
        </div>
      </Card>
      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {n("Wallets opened", cash.wallets, `${cash.set_up} set up to hold money`)}
        {n("Requests waiting", cash.open_requests, `${usd(cash.open_cents)} asked for`)}
        {n("Sent between members", usd(cash.sent_cents))}
        {n("Books that don't balance", cash.uneven_books, cash.uneven_books === 0 ? "Every entry adds up" : "Needs a look")}
      </div>
    </>
  );
}

export async function AdminCashPage() {
  await requireAdmin();
  const { cash, state } = await loadAdminCash();
  return (
    <>
      <PageHeader title="Yalls Cash" sub="Requests, payments and the books behind them." />
      {state === "missing" ? <NotOnYet what="Yalls Cash" /> : !cash ? <ErrorState title="Yalls Cash didn't load" body="Reload the page to try again." /> : (
        <>
          <Money cash={cash} />
          <Section id="stuck" title="Payments that need a look" sub="Sent but never answered, or turned down.">
            {cash.stuck.length === 0 ? <EmptyState icon="check" title="Nothing is stuck" /> : (
              <DataTable caption="Payments that need a look" head={["From", "To", "Amount", "When", "What happened", ""]}>
                {cash.stuck.map((t) => (
                  <tr key={t.id}>
                    <td className={td}>{t.from ?? "Closed account"}</td><td className={td}>{t.to ?? "Closed account"}</td>
                    <td className={`${td} tabular-nums`}>{usd(t.cents)}</td><td className={td}>{when(t.at)}</td>
                    <td className={`${td} long-text`}>{t.state === "pending" ? "No answer yet" : t.why ?? "Turned down"}</td>
                    <td className={td}>{t.state === "pending" && <RetryPaymentButton id={t.id} />}</td>
                  </tr>
                ))}
              </DataTable>
            )}
          </Section>
          <InviteSplit poolBps={cash.pool_bps} levelBps={cash.level_bps} />
          <Section id="books" title="Newest in the books" sub="The last 50. Undoing a sale here doesn't refund a card.">
            {cash.books.length === 0 ? <EmptyState icon="file" title="No sales yet" body="Sales show here once one is paid." /> : (
              <DataTable caption="Newest in the books" head={["What", "Who", "Amount", "When", ""]}>
                {cash.books.map((b) => (
                  <tr key={b.id}>
                    <td className={td}>{WHAT[b.what]}</td><td className={`${td} long-text`}>{b.who ?? "Not known"}</td>
                    <td className={`${td} tabular-nums`}>{usd(b.cents)}</td><td className={td}>{when(b.at)}</td>
                    <td className={td}>{b.undone ? "Undone" : b.what === "sale" || b.what === "other" ? <ReverseSale id={b.id} /> : null}</td>
                  </tr>
                ))}
              </DataTable>
            )}
          </Section>
        </>
      )}
    </>
  );
}
