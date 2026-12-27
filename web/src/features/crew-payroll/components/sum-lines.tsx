import type { ReactNode } from "react";
import { dollars } from "@core/forms/show";
import { hoursWords } from "./bits";

export type Sum = { hours: number; overtime: number; double: number; work_cents: number; extra_cents: number; add_cents: number; add_why: string | null; off_cents: number; off_why: string | null };
const Line = ({ words, amount, why }: { words: ReactNode; amount: string; why?: string | null }) => (
  <div className="flex items-baseline justify-between gap-3"><dt className="min-w-0">{words}{why && <span className="block text-[15px] text-muted long-text" data-no-translate>{why}</span>}</dt><dd className="shrink-0">{amount}</dd></div>
);
/** How one person's pay adds up. The one who pays and the one who is paid see the same lines. */
export function SumLines({ s }: { s: Sum }) {
  const late = [Number(s.overtime) > 0 && `${Number(s.overtime)} at the overtime rate`, Number(s.double) > 0 && `${Number(s.double)} at double pay`].filter(Boolean).join(", ");
  return (
    <dl className="grid gap-1">
      <Line words={Number(s.hours) > 0 ? hoursWords(s.hours) : "Work"} amount={dollars(s.work_cents)} />
      {s.extra_cents > 0 && <Line words="Extra for overtime" why={late} amount={dollars(s.extra_cents)} />}
      {s.add_cents > 0 && <Line words="Added" why={s.add_why} amount={dollars(s.add_cents)} />}
      {s.off_cents > 0 && <Line words="Taken off" why={s.off_why} amount={`-${dollars(s.off_cents)}`} />}
    </dl>
  );
}
