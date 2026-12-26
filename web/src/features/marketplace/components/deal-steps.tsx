import { Icon } from "@core/ui";
import type { Deal, DealStep, StepRow } from "../domain/deal-state";
import { StepForm } from "./deal-forms";

const MINE: Record<DealStep, string> = {
  got_deposit: "I have the deposit", sent_money: "I sent the payment", got_money: "I have the payment",
  handed: "I handed it over", got_item: "I have it",
};

/** Each step with its date, or whose turn it is. A button only on a step this side can take now. */
export function DealStepList({ order, side, steps, when }: { order: string; side: Deal["side"]; steps: StepRow[]; when: (iso: string) => string }) {
  return (
    <ol className="grid gap-2" aria-label="Steps of this deal">
      {steps.map((s) => (
        <li key={s.step} className="grid gap-2 rounded-[14px] border border-line bg-card p-3">
          <p className="flex items-center gap-2 font-semibold"><Icon name={s.at ? "check" : "clock"} size={18} className={s.at ? "text-ok" : "text-muted"} />{s.label}</p>
          <p className="text-[15px] text-muted">
            {s.at ? <><span>Done on</span> <span>{when(s.at)}</span></> : !s.open ? "Not yet" : side === s.side ? "Your turn" : side === "buyer" || side === "seller" ? "Their turn" : "Not done yet"}
          </p>
          {s.open && side === s.side && <StepForm order={order} step={s.step} label={MINE[s.step]} />}
        </li>
      ))}
    </ol>
  );
}
