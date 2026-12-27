import type { ReactNode } from "react";
import type { Invoice } from "@/lib/data/invoices";
import { money } from "@/lib/invoices";
import { answerEstimateAction } from "../actions/answer-estimate";
import { ActButton } from "./act-button";

/** One estimate made out to the member: what it lists, and their yes or no. Never a pay button. */
export function EstimateCard({ estimate, from, children }: { estimate: Invoice; from: string; children: ReactNode }) {
  const about = `estimate from ${from}`;
  return (
    <li data-testid="estimate" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="long-text min-w-0 flex-1 text-[17px]">{from}<span className="ml-2 text-[15px] font-normal text-muted">{estimate.number ? `No. ${estimate.number}` : ""}</span></h3>
        <span className="num text-[22px] font-semibold">{money(estimate.totalCents)}</span>
      </div>
      {estimate.notes && <p className="long-text text-[15px] text-muted">{estimate.notes}</p>}
      {children}
      {estimate.answer ? <p className="font-semibold">{estimate.answer === "yes" ? "You said yes." : "You said no."}</p> : (
        <div className="flex flex-wrap items-start gap-2">
          <ActButton action={answerEstimateAction} fields={{ id: estimate.id, answer: "yes" }} label="Yes" about={about} sure="Tap again to say yes" variant="primary" />
          <ActButton action={answerEstimateAction} fields={{ id: estimate.id, answer: "no" }} label="No" about={about} sure="Tap again to say no" />
        </div>
      )}
    </li>
  );
}
