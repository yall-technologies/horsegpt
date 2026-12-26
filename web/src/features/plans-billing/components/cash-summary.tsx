import { ButtonLink, Card } from "@core/ui";
import { when } from "@/lib/events-core";
import { money } from "../domain/cash-money";
import type { CashOpen } from "../domain/cash-types";

/** The balance is the payment company's own number. Until one holds the money there is none, and the card says so. */
export function CashSummary({ cash, tz }: { cash: CashOpen; tz: string }) {
  return (
    <Card className="grid gap-4">
      <div>
        <h2 className="text-[15px] font-semibold text-muted">Your balance</h2>
        {cash.set_up ? (
          <>
            <p className="text-[38px] font-bold leading-tight tabular-nums">{money(cash.balance_cents)}</p>
            <p className="text-[14.5px] text-muted">Checked {when(cash.balance_at, tz)}</p>
          </>
        ) : (
          <>
            <p className="text-[24px] font-bold leading-tight">Not open yet</p>
            <p className="mt-1 max-w-prose text-muted">
              Holding and sending money isn&rsquo;t turned on yet. You can ask for money and split a bill now, and mark it paid when they settle up with you.
            </p>
          </>
        )}
      </div>
      <div className="grid auto-cols-fr grid-flow-col gap-2 sm:flex">
        {cash.money_on && <ButtonLink href="/wallet/send" variant={cash.set_up ? "primary" : "secondary"} className="px-3 sm:min-w-32">Send</ButtonLink>}
        <ButtonLink href="/wallet/request" variant={cash.set_up ? "secondary" : "primary"} className="px-3 sm:min-w-32">Request</ButtonLink>
        <ButtonLink href="/wallet/split" className="px-3 sm:min-w-32">Split</ButtonLink>
      </div>
      {cash.notice && <p className="text-[14.5px] text-muted">{cash.notice}</p>}
    </Card>
  );
}
