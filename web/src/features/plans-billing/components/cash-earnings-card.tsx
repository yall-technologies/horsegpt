import Link from "next/link";
import { ButtonLink, Card, Icon } from "@core/ui";
import { money } from "../domain/cash-money";
import type { CashOpen } from "../domain/cash-types";
import type { Gate2Row, Gate2Stage } from "../domain/lane4-gate2";
import { ReleasePayout } from "./release-payout";

const checks = (r: Gate2Row): [string, boolean][] => [
  ["Payout agreement signed", r.agreementSigned],
  ["Tax form on file", r.lockboxTax],
  ["ID checked", r.kycKyb],
  ["Payment safety check passed", r.ofacClear],
  ["Approved by our team", r.adminQualified && r.signatures >= r.dualKeyCount],
];

const STAGE: Record<Gate2Stage, string> = {
  pending: "Before your first payout", held: "Your payout is being checked", released: "Every check is done",
};

/** Money earned from invites and Learn. It is owed to the member, not in their balance, until it is paid out. */
export function CashEarningsCard({ cash, row, stage, payoutId }: { cash: CashOpen; row: Gate2Row | null; stage: Gate2Stage; /** Only when every check has passed. */ payoutId: string | null }) {
  const earned = cash.waiting_cents + cash.ready_cents > 0;
  return (
    <Card className="grid gap-4">
      {earned ? (
        <dl className="grid grid-cols-2 gap-3">
          <div><dt className="text-[14.5px] text-muted">Still in the waiting period</dt><dd className="text-[24px] font-bold tabular-nums">{money(cash.waiting_cents)}</dd></div>
          <div><dt className="text-[14.5px] text-muted">Past the waiting period</dt><dd className="text-[24px] font-bold tabular-nums">{money(cash.ready_cents)}</dd></div>
        </dl>
      ) : (
        <div className="grid justify-items-start gap-3">
          <p>Nothing earned yet. What you earn from invites and from lessons you sell shows here.</p>
          <ButtonLink href="/invite" size="sm" icon="invite">Invite someone</ButtonLink>
        </div>
      )}
      {payoutId ? <ReleasePayout payoutId={payoutId} /> : earned && row ? (
        <div className="grid gap-2 border-t border-line pt-4">
          <h3 className="text-[16px]">{STAGE[stage]}</h3>
          <ul className="grid gap-1.5">
            {checks(row).map(([label, done]) => (
              <li key={label} className="flex items-center gap-2">
                <Icon name={done ? "check" : "clock"} className={done ? "text-ok" : "text-muted"} />
                <span className="flex-1">{label}</span><span className="text-[14.5px] text-muted">{done ? "Done" : "Not done"}</span>
              </li>
            ))}
          </ul>
          <p className="text-[14.5px] text-muted">Payouts aren&rsquo;t open yet, so there&rsquo;s nothing you need to do now. What you earn is kept for you.</p>
        </div>
      ) : null}
      {earned && <p><Link href="/invite/earnings" className="inline-flex min-h-12 items-center font-semibold">See every invite sale</Link></p>}
    </Card>
  );
}
