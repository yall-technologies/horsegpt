import { Badge, Card, ErrorState } from "@core/ui";
import type { Loaded } from "@core/data/safe";
import { moneyOf, receiptHref, receiptWord, type Receipt } from "../domain/my-plan";

const day = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Every bill for the member's own plan. Shows nothing for someone who has never been billed. */
export function Receipts({ bills }: { bills: Loaded<Receipt> }) {
  if (bills.state === "error") return <ErrorState title="Your receipts didn't load" body="Reload the page to try again." />;
  if (bills.rows.length === 0) return null;
  return (
    <section aria-labelledby="receipts-h">
      <h2 id="receipts-h" className="mb-2.5 text-[19px]">Receipts</h2>
      <Card pad={false}>
        <ul className="divide-y divide-line">
          {bills.rows.map((b) => {
            const href = receiptHref(b.hosted_invoice_url);
            return (
              <li key={b.id} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 md:px-5">
                <span className="min-w-28">{day(b.paid_at ?? b.created_at)}</span>
                <span className="font-semibold tabular-nums">{moneyOf(b.gross_cents, b.currency)}</span>
                <Badge tone={b.status === "paid" ? "ok" : b.status === "failed" ? "danger" : "neutral"}>{receiptWord(b.status)}</Badge>
                {href && <a href={href} target="_blank" rel="noreferrer" className="ml-auto inline-flex min-h-12 items-center">Open receipt</a>}
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}
