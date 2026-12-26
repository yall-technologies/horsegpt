"use client";
import { useId, useState } from "react";
import { ActionForm } from "@/components/community/action-form";
import { TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { countDosesAction } from "../actions/count-doses";
import type { PlanView } from "../domain/plan-view";
import { supplyWords } from "../domain/supply";

/** How many doses are left, a word when it's time for a refill, and a box to count again. */
export function SupplyLine({ plan }: { plan: PlanView }) {
  const id = useId();
  const [counting, setCounting] = useState(false);
  if (plan.finished) return null;
  return (
    <div className={`mt-2 grid gap-2 rounded-[10px] border p-3 text-[16px] ${plan.supply?.low ? "border-gold-line bg-gold-soft" : "border-line"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1"><span className="font-semibold">On hand: </span>{plan.supply ? supplyWords(plan.supply) : "Not counted."}</p>
        <Button size="sm" variant="ghost" aria-expanded={counting} onClick={() => setCounting((c) => !c)}>{plan.supply ? "Count again" : "Count doses"}<span className="sr-only"> of {plan.drug}</span></Button>
      </div>
      {counting && (
        <ActionForm action={countDosesAction} submit="Save the count" hidden={{ plan: plan.count.planId, horse: plan.horseId, given: String(plan.count.given) }}>
          <label htmlFor={id} className="font-semibold">Doses you have now</label><TextInput id={id} name="left" inputMode="numeric" autoComplete="off" required />
        </ActionForm>
      )}
    </div>
  );
}
