import { shortDate } from "@/lib/care-dates";
import { checkDone, type PlannedCheck } from "@/lib/breeding/dates";
import { Icon } from "@core/ui/icons";
import { Section } from "@/components/breeding/bits";

export function CheckPlan({ plan, doneDays, today }: { plan: PlannedCheck[]; doneDays: number[]; today: string }) {
  return (
    <Section id="plan-h" title="Check plan" sub="Common guidance from the last breeding date. Your vet's plan comes first.">
      <ol className="divide-y divide-line rounded-[16px] border border-line bg-card">
        {plan.map((c) => {
          const done = checkDone(c, doneDays);
          return (
            <li key={c.key} className="flex items-start gap-3 px-4 py-3 md:px-5">
              <span aria-hidden="true" className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border ${done ? "border-ok bg-ok text-white" : "border-line bg-side"}`}>{done ? <Icon name="check" size={14} /> : null}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{c.label}{done ? <span className="sr-only"> (done)</span> : null}</p>
                <p className="text-[15px] text-muted">{c.why}</p>
              </div>
              <span className="shrink-0 text-[15px] num">{shortDate(c.on, today)}</span>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
