import "server-only";
import Link from "next/link";
import { Badge, Card } from "@core/ui";
import { usd } from "@/components/results/format";
import { payoutReason } from "../domain/payout-reason";
import { getMyPayouts, type MyPayout } from "../services/get-my-payouts";
import { PayoutRetry } from "./payout-retry";

const CENTS = 100;
const STATE: Record<MyPayout["state"], { label: string; tone: "ok" | "warn" | "danger" | "neutral" }> = {
  started: { label: "On its way", tone: "neutral" },
  asked: { label: "Back in line", tone: "neutral" },
  held: { label: "Held", tone: "warn" },
  paid: { label: "Arrived", tone: "ok" },
  failed: { label: "Didn't arrive", tone: "danger" },
};
const day = (at: string) => new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

function FailedPayout({ payout, amount }: { payout: MyPayout; amount: string }) {
  const { why, next } = payoutReason(payout.reason_code);
  return (
    <>
      <p>{why} The money is still yours.</p>
      <p className="text-muted">{next}</p>
      <div className="flex flex-wrap items-start gap-3">
        {payout.tries_left > 0 ? <PayoutRetry id={payout.id} amount={amount} /> : <p className="self-center">You can send it again tomorrow.</p>}
        <Link href="/support" className="inline-flex min-h-12 items-center font-semibold">Write to support</Link>
      </div>
    </>
  );
}

/** The member's payouts. Nothing shows until there is one. */
export async function PayoutList() {
  const payouts = await getMyPayouts();
  if (!payouts) return <Card><p role="alert">Your payouts didn&apos;t load. Reload the page to try again.</p></Card>;
  if (!payouts.length) return null;
  return (
    <section aria-labelledby="payouts" className="grid gap-3">
      <h2 id="payouts">Your payouts</h2>
      <ul className="grid gap-3">
        {payouts.map((p) => {
          const amount = usd(p.amount_cents / CENTS);
          return (
            <li key={p.id}><Card><div className="grid gap-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-[20px] font-semibold num">{amount}</span>
                <Badge tone={STATE[p.state].tone}>{STATE[p.state].label}</Badge>
                <span className="text-[15px] text-muted">{day(p.happened_at)}</span>
              </div>
              {p.state === "asked" && <p role="status">Back in line to be sent. We&apos;ll tell you if it doesn&apos;t go through.</p>}
              {p.state === "failed" && <FailedPayout payout={p} amount={amount} />}
            </div></Card></li>
          );
        })}
      </ul>
    </section>
  );
}
