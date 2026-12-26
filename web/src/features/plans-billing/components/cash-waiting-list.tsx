import { Badge, Card } from "@core/ui";
import { when } from "@/lib/events-core";
import { money } from "../domain/cash-money";
import { stateWord } from "../domain/cash-words";
import type { CashWaiting } from "../domain/cash-types";
import { AskerActions, PayerActions } from "./request-actions";

function Request({ r, tz, canPay, now }: { r: CashWaiting; tz: string; canPay: boolean; now: number }) {
  const open = r.state === "open";
  return (
    <li className="grid gap-2 border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold long-text">{r.mine ? `You asked ${r.name}` : `${r.name} asked you`}</p>
          {r.note && <p className="long-text">{r.note}</p>}
          <p className="text-[14.5px] text-muted">{open ? `Open until ${when(r.ends_at, tz)}` : when(r.at, tz)}</p>
        </div>
        <div className="grid justify-items-end gap-1">
          <p className="text-[19px] font-bold tabular-nums">{money(r.cents)}</p>
          {!open && <Badge tone={r.state.startsWith("paid") ? "ok" : "neutral"}>{stateWord(r.state)}</Badge>}
        </div>
      </div>
      {open && (r.mine
        ? <AskerActions id={r.id} canRemind={Date.parse(r.remind_at) <= now} remindText={`You can remind them ${when(r.remind_at, tz)}`} />
        : <PayerActions id={r.id} amount={money(r.cents)} canPay={canPay} />)}
    </li>
  );
}

/** Requests nobody has answered yet. The people on one split stay together, with how much of it is in. */
export function CashWaitingList({ rows, tz, canPay, now }: { rows: CashWaiting[]; tz: string; canPay: boolean; now: number }) {
  const groups = Map.groupBy(rows, (r) => r.split_id ?? r.id);
  return (
    <ul className="grid gap-3">
      {[...groups].map(([key, list]) => {
        const total = list[0]?.split_total;
        const owed = list.filter((r) => r.state === "open" || r.state.startsWith("pa"));
        const paid = list.filter((r) => r.state.startsWith("paid"));
        const cents = (some: CashWaiting[]) => some.reduce((sum, r) => sum + r.cents, 0);
        return (
          <li key={key}>
            <Card>
              {total != null && (
                <p className="mb-3 border-b border-line pb-3 text-[15px]">
                  <strong>Split of {money(total)}</strong>
                  <span className="text-muted"> · {money(cents(paid))} of {money(cents(owed))} paid back</span>
                </p>
              )}
              <ul>{list.map((r) => <Request key={r.id} r={r} tz={tz} canPay={canPay} now={now} />)}</ul>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
